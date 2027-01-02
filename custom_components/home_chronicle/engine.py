"""Shadow Observer engine: filtered listener, 5s flap filter, power regimes, and multi-turn local banter."""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from contextlib import suppress
from datetime import date, datetime
import logging
import re
from typing import Any
import uuid

from homeassistant.core import (
    CALLBACK_TYPE,
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import (
    ARCHETYPE_BY_ROLE,
    BUS_EVENT_LORE_TRIGGERED,
    CONF_AUTO_CAST_APPLIANCES,
    CONF_CAST_MEMBERS,
    CONF_CHRONICLE_CHIME_IN,
    CONF_HOUSE_NAME,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_PERSON_PRIVACY,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_CHRONICLE_CHIME_IN,
    DEFAULT_HOUSE_NAME,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    EVENT_TYPE_BANTER_THREAD,
    EVENT_TYPE_HOUSE_REMARK,
    FLAP_DEBOUNCE_SEC,
    HOUSE_AVATAR_ICON,
    HUMAN_DEFAULT_AVATAR_ICON,
    HUMAN_SENDER_ROLE,
    LOCAL_QUIP_COOLDOWN_SEC,
    MAX_PROMPT_TOPIC_CHARS,
    MAX_TRIGGER_CONTEXT_CHARS,
    MODE_FULL,
    PERSONA_LABELS,
    PERSONA_OFF,
    POWER_ACTIVE_MIN_W,
    POWER_HIGH_LOAD_MIN_W,
    POWER_STANDBY_MAX_W,
    PRIVACY_GHOST,
    REPEAT_BURST_THRESHOLD,
    REPEAT_BURST_WINDOW_SEC,
)
from .discovery import (
    async_discover_persons,
    build_auto_cast_member,
    format_entity_live_status,
    infer_effective_device_class,
    is_disallowed_cast_entity,
    is_entity_currently_active,
    resolve_effective_cast_members,
    resolve_user_person_identity,
)
from .llm import HomeChronicleLlmGovernor
from .notifications import NotificationGatekeeper
from .storage import HomeChronicleStoreManager

_LOGGER = logging.getLogger(__name__)


def _parse_power_watts(state: State, eff_dc: str) -> float | None:
    """Return power draw in Watts if `state` is a power sensor, else `None`."""
    unit_raw = str(state.attributes.get("unit_of_measurement") or "").strip()
    unit_low = unit_raw.lower()
    if eff_dc != "power" and unit_low not in {"w", "kw", "mw"}:
        return None
    try:
        numeric = float(state.state)
    except (TypeError, ValueError):
        return None
    if unit_raw == "MW":
        return numeric * 1_000_000.0
    if unit_low == "kw":
        return numeric * 1000.0
    if unit_raw == "mW":
        return numeric / 1000.0
    return numeric


def _extract_climate_setpoint_label(state: State | None) -> str:
    """Extract target temperature setpoint label from a `climate.*` state (ignoring ambient `current_temperature`)."""
    if state is None or not state.attributes:
        return ""
    temp = state.attributes.get("temperature")
    if temp is not None:
        return f"{temp}°"
    lo = state.attributes.get("target_temp_low")
    hi = state.attributes.get("target_temp_high")
    if lo is not None and hi is not None:
        return f"{lo}°–{hi}°"
    if lo is not None:
        return f"{lo}°"
    if hi is not None:
        return f"{hi}°"
    return ""


def _state_transition_token(entity_id: str, state: State | None) -> str | None:
    """Build a comparable state+setpoint token for flap deduplication."""
    if state is None:
        return None
    raw_val = str(state.state or "").strip()
    if entity_id.startswith("climate."):
        return f"{raw_val}|sp={_extract_climate_setpoint_label(state)}"
    return raw_val


class HomeChronicleEngine:
    """Passive Shadow Observer turning appliance transitions into household group-chat banter."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: HomeChronicleStoreManager,
        llm: HomeChronicleLlmGovernor,
        gatekeeper: NotificationGatekeeper,
        *,
        flap_debounce_sec: float = FLAP_DEBOUNCE_SEC,
    ) -> None:
        """Initialize the passive group-chat observer engine."""
        self.hass = hass
        self.store = store
        self.llm = llm
        self.gatekeeper = gatekeeper
        self._flap_debounce_sec = max(0.0, float(flap_debounce_sec))
        self._config: dict[str, Any] = {}

        self._state_listener_unsub: CALLBACK_TYPE | None = None
        self._flap_timers: dict[str, CALLBACK_TYPE] = {}
        self._flap_baseline_state: dict[str, State | None] = {}
        self._power_regimes: dict[str, str] = {}
        self._numeric_last_reported: dict[str, float] = {}
        self._recent_bursts: dict[str, deque[float]] = {}
        self._inflight_tasks: set[asyncio.Task[Any]] = set()
        self._stopped = False
        self._lore_listeners: set[Callable[[str, dict[str, Any]], None]] = set()

        self.llm.set_fallback_handler(self._handle_llm_fallback_batch)
        self.llm.set_banter_posted_listener(self._handle_llm_banter_posted)

    @callback
    def _spawn_task(self, coro: Any) -> asyncio.Task[Any] | None:
        """Spawn a tracked background task so `async_stop()` cancels and awaits it."""
        if self._stopped:
            coro.close()
            return None
        task: asyncio.Task[Any] = self.hass.async_create_task(coro)
        self._inflight_tasks.add(task)
        task.add_done_callback(self._inflight_tasks.discard)
        return task

    @callback
    def async_subscribe_lore_events(
        self, listener: Callable[[str, dict[str, Any]], None]
    ) -> CALLBACK_TYPE:
        """Subscribe `event.home_chronicle_lore_triggered` entity to banter events."""
        self._lore_listeners.add(listener)

        @callback
        def _unsub() -> None:
            self._lore_listeners.discard(listener)

        return _unsub

    def _emit_lore_event(self, event_type: str, payload: dict[str, Any]) -> None:
        """Emit structured banter event to both HA EventEntity subscribers and event bus."""
        if self._stopped:
            return
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF:
            return
        for cb in list(self._lore_listeners):
            cb(event_type, payload)
        self.hass.bus.async_fire(
            BUS_EVENT_LORE_TRIGGERED,
            {"event_type": event_type, **payload},
        )

    def _maybe_dispatch_banter_notification(
        self,
        messages: list[dict[str, Any]],
        *,
        now: datetime | None = None,
    ) -> None:
        """Dispatch optional push/TTS notification via `NotificationGatekeeper` when configured."""
        if self._stopped or not messages:
            return
        lead = messages[0]
        lead_msg = str(lead.get("message") or "").strip()
        if not lead_msg:
            return
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        lead_sender = str(lead.get("sender_name") or house_name).strip()
        title = (
            house_name
            if lead.get("sender_type") == "chronicle" or lead_sender == house_name
            else f"{lead_sender} · {house_name}"
        )
        notifications_enabled = bool(
            self.store.data.get("global_settings", {}).get(
                "notifications_enabled", True
            )
        )
        self._spawn_task(
            self.gatekeeper.async_maybe_notify(
                self._config,
                notifications_enabled=notifications_enabled,
                title=title,
                message=lead_msg,
                allow_push=True,
                now=now,
            )
        )

    def _handle_llm_banter_posted(
        self, messages: list[dict[str, Any]], trigger_summary: str
    ) -> None:
        """Emit `banter_thread` event and optional push notification when LLM banter lands."""
        if not messages:
            return
        self._emit_lore_event(
            EVENT_TYPE_BANTER_THREAD,
            {
                "thread_id": messages[0].get("thread_id"),
                "message_count": len(messages),
                "lead_sender": messages[0].get("sender_name"),
                "lead_message": messages[0].get("message"),
                "trigger_context": trigger_summary,
            },
        )
        self._maybe_dispatch_banter_notification(messages)

    def _handle_llm_fallback_batch(
        self, batch: list[dict[str, Any]], cur_dt: datetime
    ) -> None:
        """Emit local banter when an Assist / LLM batch times out, hits cap, or fails JSON."""
        if self._stopped or not batch:
            return
        self.emit_local_banter_for_batch(batch, cur_dt=cur_dt, ignore_cooldown=False)
        self.store.schedule_debounced_save()
        self.store.notify_subscribers()

    def update_config(self, config: dict[str, Any]) -> None:
        """Apply merged Config Entry `data` + `options` and refresh state listener."""
        self._config = dict(config)
        self.store.set_runtime_config(self._config)
        self.llm.update_config(self._config)
        if not self._stopped:
            self._refresh_filtered_listener()

    def _tracked_map(self) -> dict[str, str]:
        raw = self._config.get(CONF_TRACKED_ENTITIES)
        if isinstance(raw, dict):
            return {
                str(k).strip(): str(v)
                for k, v in raw.items()
                if str(k).strip() and not is_disallowed_cast_entity(str(k))
            }
        return {}

    def _seed_initial_power_regimes(self) -> None:
        """Seed baseline power regimes at startup so idle standby wattage never triggers chatter."""
        for ent_id in self._tracked_map():
            st = self.hass.states.get(ent_id)
            if st is None:
                continue
            dc = infer_effective_device_class(ent_id, st)
            watts = _parse_power_watts(st, dc)
            if watts is None:
                continue
            if watts >= POWER_HIGH_LOAD_MIN_W:
                self._power_regimes[ent_id] = "high_load"
            elif watts >= POWER_ACTIVE_MIN_W:
                self._power_regimes[ent_id] = "active"
            else:
                self._power_regimes[ent_id] = "standby"

    def _refresh_filtered_listener(self) -> None:
        """Subscribe strictly to user-approved `tracked_entities` (never globally)."""
        if self._state_listener_unsub is not None:
            self._state_listener_unsub()
            self._state_listener_unsub = None

        if self._stopped:
            return

        tracked_ids = sorted(self._tracked_map().keys())
        if not tracked_ids:
            return

        self._state_listener_unsub = async_track_state_change_event(
            self.hass,
            tracked_ids,
            self._async_handle_raw_state_event,
        )

    async def async_start(self, *, now: datetime | None = None) -> None:
        """Seed initial power regimes, roll over daily budget if needed, and attach listeners."""
        self._stopped = False
        self._seed_initial_power_regimes()
        await self.async_check_midnight_rollover(now=now)
        self._refresh_filtered_listener()

    async def async_stop(self) -> None:
        """Cancel all filtered state listeners, flap timers, and in-flight tasks."""
        self._stopped = True
        if self._state_listener_unsub is not None:
            self._state_listener_unsub()
            self._state_listener_unsub = None

        for unsub in list(self._flap_timers.values()):
            unsub()
        self._flap_timers.clear()
        self._flap_baseline_state.clear()

        pending = [t for t in list(self._inflight_tasks) if not t.done()]
        for task in pending:
            task.cancel()
        for task in pending:
            with suppress(asyncio.CancelledError):
                await task
        self._inflight_tasks.clear()

    async def async_check_midnight_rollover(
        self, *, now: datetime | None = None
    ) -> str:
        """Reset daily LLM call counter on midnight date change."""
        cur_dt = now or dt_util.now()
        today: date = cur_dt.date()
        today_str = today.isoformat()

        raw_last = str(
            self.store.data["house"].get("last_midnight_rollover") or today_str
        )
        try:
            last_date = date.fromisoformat(raw_last[:10])
        except ValueError:
            last_date = today

        if (today - last_date).days <= 0:
            return "none"

        budget = self.store.data["budget"]
        budget["date"] = today_str
        budget["llm_calls_used"] = 0
        self.store.data["house"]["last_midnight_rollover"] = today_str
        self.store.bump_revision()
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return "rolled_over"

    @callback
    def _async_handle_raw_state_event(
        self, event: Event[EventStateChangedData]
    ) -> None:
        """Apply 5-second flap/debounce filter before processing an entity state transition."""
        if self._stopped:
            return
        entity_id = event.data.get("entity_id")
        old_state = event.data.get("old_state")
        new_state = event.data.get("new_state")
        if not entity_id or new_state is None or is_disallowed_cast_entity(entity_id):
            return

        new_val = str(new_state.state or "").strip()
        if new_val.lower() in {"", "unavailable", "unknown"}:
            return

        if entity_id not in self._flap_baseline_state:
            self._flap_baseline_state[entity_id] = old_state

        existing = self._flap_timers.pop(entity_id, None)
        if existing is not None:
            existing()

        if self._flap_debounce_sec <= 0:
            baseline_st = self._flap_baseline_state.pop(entity_id, None)
            if _state_transition_token(
                entity_id, baseline_st
            ) == _state_transition_token(entity_id, new_state):
                return
            baseline_val = str(baseline_st.state) if baseline_st is not None else None
            self._spawn_task(
                self.async_ingest_settled_state(
                    entity_id,
                    baseline_val,
                    new_state,
                    old_state=baseline_st,
                )
            )
            return

        @callback
        def _on_settled(_fired_at: datetime) -> None:
            self._flap_timers.pop(entity_id, None)
            baseline_st = self._flap_baseline_state.pop(entity_id, None)
            if self._stopped:
                return
            current = self.hass.states.get(entity_id) or new_state
            if current is None:
                return
            cur_val = str(current.state or "").strip()
            if cur_val.lower() in {
                "",
                "unavailable",
                "unknown",
            } or _state_transition_token(
                entity_id, baseline_st
            ) == _state_transition_token(entity_id, current):
                return
            baseline_val = str(baseline_st.state) if baseline_st is not None else None
            self._spawn_task(
                self.async_ingest_settled_state(
                    entity_id,
                    baseline_val,
                    current,
                    old_state=baseline_st,
                )
            )

        self._flap_timers[entity_id] = async_call_later(
            self.hass, self._flap_debounce_sec, _on_settled
        )

    def _classify_transition(
        self,
        *,
        entity_id: str,
        alias: str,
        domain: str,
        dc: str,
        old_state_val: str | None,
        new_state: State,
        old_state: State | None = None,
    ) -> dict[str, Any] | None:
        """Classify a settled state update, filtering out `< 15 W` power jitter and micro-deltas."""
        watts = _parse_power_watts(new_state, dc)
        if watts is not None:
            prev_regime = self._power_regimes.get(entity_id, "standby")
            if watts >= POWER_HIGH_LOAD_MIN_W:
                next_regime = "high_load"
            elif watts >= POWER_ACTIVE_MIN_W:
                next_regime = "active"
            elif watts <= POWER_STANDBY_MAX_W:
                next_regime = "standby"
            else:
                next_regime = prev_regime

            if next_regime == prev_regime:
                return None

            self._power_regimes[entity_id] = next_regime
            watts_int = round(watts)
            if prev_regime == "standby" and next_regime in {"active", "high_load"}:
                kind = "high_load" if next_regime == "high_load" else "cycle_started"
                return {
                    "event_kind": kind,
                    "watts": watts_int,
                    "setpoint": "",
                    "summary": f"{alias} → running ({watts_int} W)",
                }
            if prev_regime == "active" and next_regime == "high_load":
                return {
                    "event_kind": "high_load",
                    "watts": watts_int,
                    "setpoint": "",
                    "summary": f"{alias} → high draw ({watts_int} W)",
                }
            if prev_regime in {"active", "high_load"} and next_regime == "standby":
                return {
                    "event_kind": "cycle_finished",
                    "watts": watts_int,
                    "setpoint": "",
                    "summary": f"{alias} → cycle finished ({watts_int} W)",
                }
            return None

        if domain == "climate":
            new_sp = _extract_climate_setpoint_label(new_state)
            old_sp = _extract_climate_setpoint_label(old_state)
            if old_state_val == str(new_state.state):
                if new_sp and old_state is not None and new_sp != old_sp:
                    from_sp = f" from {old_sp}" if old_sp else ""
                    return {
                        "event_kind": "setpoint_change",
                        "watts": None,
                        "setpoint": new_sp,
                        "summary": f"{alias} → target {new_sp}{from_sp} ({new_state.state})",
                    }
                return None

        if domain == "sensor":
            try:
                num_val = float(new_state.state)
            except (TypeError, ValueError):
                num_val = None
            if num_val is not None:
                prev_num = self._numeric_last_reported.get(entity_id)
                self._numeric_last_reported[entity_id] = num_val
                if prev_num is not None and abs(num_val - prev_num) < 2.0:
                    return None

        unit = str(new_state.attributes.get("unit_of_measurement") or "").strip()
        val_display = f"{new_state.state} {unit}".strip() if unit else str(new_state.state)
        from_part = f" from {old_state_val}" if old_state_val else ""
        return {
            "event_kind": "state_change",
            "watts": None,
            "setpoint": _extract_climate_setpoint_label(new_state)
            if domain == "climate"
            else "",
            "summary": f"{alias} → {val_display}{from_part}",
        }

    def _record_burst_count(self, entity_id: str, cur_ts: float) -> int:
        """Return count of settled transitions for `entity_id` within 15 minutes."""
        win = self._recent_bursts.setdefault(entity_id, deque())
        cutoff = cur_ts - REPEAT_BURST_WINDOW_SEC
        while win and win[0] < cutoff:
            win.popleft()
        win.append(cur_ts)
        return len(win)

    async def async_ingest_settled_state(
        self,
        entity_id: str,
        old_state_val: str | None,
        new_state: State,
        *,
        old_state: State | None = None,
        now: datetime | None = None,
    ) -> None:
        """Process a settled state change into Assist/LLM batching or multi-turn local banter."""
        if self._stopped:
            return
        tracked = self._tracked_map()
        if entity_id not in tracked:
            return

        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF:
            return

        cur_dt = now or dt_util.now()
        cur_ts = cur_dt.timestamp()
        domain = entity_id.split(".", 1)[0].lower()
        dc = infer_effective_device_class(entity_id, new_state)
        alias = tracked.get(entity_id) or entity_id

        classified = self._classify_transition(
            entity_id=entity_id,
            alias=alias,
            domain=domain,
            dc=dc,
            old_state_val=old_state_val,
            new_state=new_state,
            old_state=old_state,
        )
        if classified is None:
            return

        burst_count = self._record_burst_count(entity_id, cur_ts)
        is_burst = burst_count == REPEAT_BURST_THRESHOLD

        event_record: dict[str, Any] = {
            "entity_id": entity_id,
            "alias": alias,
            "domain": domain,
            "device_class": dc,
            "from_state": old_state_val,
            "to_state": str(new_state.state),
            "event_kind": classified["event_kind"],
            "watts": classified["watts"],
            "setpoint": classified.get("setpoint") or "",
            "burst_count": burst_count,
            "summary": (
                f"{classified['summary']} ({burst_count}x in 15m)"
                if burst_count >= REPEAT_BURST_THRESHOLD
                else classified["summary"]
            ),
            "ts": cur_dt.isoformat(),
        }

        mode = str(self._config.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE)
        if mode == MODE_FULL and self.llm.is_full_mode_enabled():
            queued = self.llm.queue_notable_event(
                event_record,
                bypass_entity_cooldown=is_burst,
                now=cur_dt,
            )
            if not queued and is_burst:
                self.emit_local_banter_for_batch(
                    [event_record], cur_dt=cur_dt, ignore_cooldown=True
                )
        else:
            self.emit_local_banter_for_batch(
                [event_record],
                cur_dt=cur_dt,
                ignore_cooldown=is_burst,
            )

        self.store.schedule_debounced_save()
        self.store.notify_subscribers()

    def _resolve_cast(self) -> list[dict[str, str]]:
        tracked = self._tracked_map()
        manual_cast = (
            list(self._config.get(CONF_CAST_MEMBERS))
            if isinstance(self._config.get(CONF_CAST_MEMBERS), list)
            else []
        )
        auto_cast = bool(
            self._config.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
        )
        return resolve_effective_cast_members(
            tracked, manual_cast, auto_cast=auto_cast, hass=self.hass
        )

    def _compose_primary_local_line(
        self,
        member: dict[str, str],
        ev: dict[str, Any],
        house_name: str,
        cur_dt: datetime,
    ) -> str:
        """Build a characterful primary appliance message for `ev`."""
        role = str(member.get("role") or "")
        name = str(member.get("name") or ev.get("alias") or "Appliance")
        to_st = str(ev.get("to_state") or "").lower()
        kind = str(ev.get("event_kind") or "state_change")
        watts = ev.get("watts")
        burst = int(ev.get("burst_count") or 1)
        late_night = cur_dt.hour >= 22 or cur_dt.hour < 5

        if burst >= REPEAT_BURST_THRESHOLD:
            if role == "Frost Keeper":
                return (
                    f"That is {burst} door checks in 15 minutes. The snacks have not "
                    "magically multiplied since five minutes ago."
                )
            if role == "Hearth Keeper":
                return (
                    f"Adjusted {burst} times in 15 minutes! Pick a temperature and let "
                    "my compressor breathe."
                )
            return (
                f"Flip #{burst} in 15 minutes on my watch — somebody in {house_name} "
                "cannot make up their mind today."
            )

        if kind == "cycle_started":
            if role == "Brew Alchemist":
                return f"Boiler up to {watts} W! Stand back, liquid morale is brewing."
            if role in {"Suds Captain", "Dish Admiral"}:
                return f"Spinning up at {watts} W — nobody touch the hot water until I am done."
            if role == "Tumble Sage":
                return f"Pulling {watts} W to dry another mountain of laundry. My lint screen salutes you."
            return f"Kicked into active cycle ({watts} W) — officially on the clock."

        if kind == "high_load":
            return f"Full throttle at {watts} W! Hope the breaker panel ate its breakfast."

        if kind == "cycle_finished":
            if role == "Suds Captain":
                return "Wash cycle complete! Wet laundry is waiting — Dryer, tag, you are it."
            if role == "Tumble Sage":
                return "Tumble cycle finished. Fold them while they are warm or accept the wrinkles."
            if role == "Dish Admiral":
                return "Sanitize cycle complete. Everything sparkles — for about twenty minutes."
            if role == "Brew Alchemist":
                return "Brew complete and back to idle. Go enjoy that cup before it cools."
            return "Cycle wrapped and back to standby. Another clean shift in the books."

        if role == "Frost Keeper":
            if to_st in {"on", "open"}:
                return (
                    "Midnight snack inspection detected. Grab what you want and seal my gasket!"
                    if late_night
                    else "Door is open — cold air costs money, folks, make a decisive grab."
                )
            return "Door sealed tight. Returning shelves to peak crispness."

        if role == "Hearth Keeper":
            if kind == "setpoint_change":
                sp = str(ev.get("setpoint") or to_st)
                return f"Setpoint nudged to {sp} ({to_st}) — adjusting the dampers across {house_name}."
            return f"Switched to '{to_st}' — holding the comfort line across {house_name}."

        if role in {"Threshold Warden", "Bay Sentinel"}:
            if to_st in {"on", "open", "opening"}:
                return f"Swung open ({to_st}) — fresh air and footsteps crossing the perimeter."
            return "Latched shut again. Drafts stay outside where they belong."

        if role == "Keymaster":
            if to_st == "locked":
                return "Deadbolt thrown and locked. Perimeter is buttoned up tight."
            return f"Bolt shifted to '{to_st}' — keeping one eye on the porch."

        if role == "Floor Ranger":
            if to_st in {"cleaning", "mowing", "on"}:
                return "Rolling out on patrol. Pick up your charging cables or they belong to me."
            return f"Status '{to_st}' — heading back to the dock to judge your crumbs."

        if role == "Stage Director":
            if to_st == "playing":
                return (
                    "Late-night screening underway — dimming the vibe for " + house_name + "."
                    if late_night
                    else "Now playing! Everybody quiet down, my speakers have the floor."
                )
            return f"Switched to '{to_st}' — intermission in the lounge."

        if role == "Kitchen Furnace":
            if to_st not in {"off", "idle", "standby"}:
                return f"Firing up ({to_st}) — brace yourself, Thermostat, the kitchen is warming up."
            return "Burners off and cooling down. Dinner service is officially closed."

        if role == "Lumen Sprite":
            if to_st == "on":
                return f"Lights up on {name} — somebody finally walked in."
            return f"{name} clicked off. Saving watts and resting my filaments."

        return f"Shifted to '{to_st}' right on cue."

    def _compose_bystander_or_house_reply(
        self,
        *,
        lead_member: dict[str, str],
        ev: dict[str, Any],
        cast_list: list[dict[str, str]],
        house_name: str,
        persona_label: str,
        chime_in: bool,
        cur_dt: datetime,
    ) -> dict[str, Any] | None:
        """Pick a natural bystander rivalry comeback or first-person House remark."""
        lead_ent = str(lead_member.get("entity_id") or "")
        lead_role = str(lead_member.get("role") or "")
        to_st = str(ev.get("to_state") or "").lower()
        kind = str(ev.get("event_kind") or "state_change")
        watts = ev.get("watts")
        burst = int(ev.get("burst_count") or 1)
        late_night = cur_dt.hour >= 22 or cur_dt.hour < 5

        # Rivalry 1: Door / Window / Garage opens while Thermostat is actively conditioning
        if lead_role in {"Threshold Warden", "Bay Sentinel"} and to_st in {
            "on",
            "open",
            "opening",
        }:
            hvac = next(
                (
                    c
                    for c in cast_list
                    if c.get("entity_id") != lead_ent
                    and c.get("role") == "Hearth Keeper"
                    and is_entity_currently_active(
                        str(c.get("entity_id")),
                        self.hass.states.get(str(c.get("entity_id"))),
                    )
                ),
                None,
            )
            if hvac is not None:
                st = self.hass.states.get(str(hvac.get("entity_id")))
                status = format_entity_live_status(str(hvac.get("entity_id")), st)
                return {
                    "sender_type": "entity",
                    "sender_entity": hvac["entity_id"],
                    "sender_name": hvac["name"],
                    "sender_role": hvac["role"],
                    "avatar": hvac["avatar"],
                    "accent_color": hvac["accent_color"],
                    "message": (
                        f"Seriously?! I am running at {status} right now — close that "
                        "before my ductwork stages a walkout!"
                    ),
                }

        # Rivalry 2: Washer finishes/starts -> Dryer complains
        if lead_role == "Suds Captain" and (
            kind in {"cycle_finished", "cycle_started"}
            or to_st in {"complete", "finished", "off", "running", "on"}
        ):
            dryer = next(
                (
                    c
                    for c in cast_list
                    if c.get("entity_id") != lead_ent and c.get("role") == "Tumble Sage"
                ),
                None,
            )
            if dryer is not None:
                return {
                    "sender_type": "entity",
                    "sender_entity": dryer["entity_id"],
                    "sender_name": dryer["name"],
                    "sender_role": dryer["role"],
                    "avatar": dryer["avatar"],
                    "accent_color": dryer["accent_color"],
                    "message": (
                        "Oh joy, heavy wet towels headed my way again. Empty my lint "
                        "trap first, I am begging you."
                    ),
                }

        # Rivalry 3: High wattage surge or Oven -> Grid Accountant / Watt Watcher audits
        if kind == "high_load" or lead_role == "Kitchen Furnace":
            meter = next(
                (
                    c
                    for c in cast_list
                    if c.get("entity_id") != lead_ent
                    and c.get("role") in {"Grid Accountant", "Watt Watcher"}
                ),
                None,
            )
            if meter is not None:
                load_note = f" ({watts} W)" if watts else ""
                return {
                    "sender_type": "entity",
                    "sender_entity": meter["entity_id"],
                    "sender_name": meter["name"],
                    "sender_role": meter["role"],
                    "avatar": meter["avatar"],
                    "accent_color": meter["accent_color"],
                    "message": (
                        f"I felt that surge{load_note} all the way at the main meter. "
                        "Easy on the amps, chef."
                    ),
                }

        # Rivalry 4: Custom user-configured rivals comeback (when not a 3x repeat burst)
        custom_rivals_raw = str(lead_member.get("custom_rivals") or "").strip()
        if custom_rivals_raw and burst < REPEAT_BURST_THRESHOLD:
            rival_tokens = [
                tok.strip().lower()
                for tok in custom_rivals_raw.split(",")
                if tok.strip()
            ]
            if rival_tokens:
                matched_rivals = [
                    c
                    for c in cast_list
                    if c.get("entity_id") != lead_ent
                    and any(
                        tok in {
                            str(c.get("name") or "").strip().lower(),
                            str(c.get("entity_id") or "").strip().lower(),
                            str(c.get("role") or "").strip().lower(),
                        }
                        or tok in str(c.get("name") or "").strip().lower()
                        for tok in rival_tokens
                    )
                ]
                if matched_rivals:
                    matched_rivals.sort(
                        key=lambda item: (
                            0
                            if is_entity_currently_active(
                                str(item.get("entity_id")),
                                self.hass.states.get(str(item.get("entity_id"))),
                            )
                            else 1
                        )
                    )
                    chosen_rival = matched_rivals[0]
                    r_ent = str(chosen_rival.get("entity_id") or "")
                    r_status = format_entity_live_status(
                        r_ent, self.hass.states.get(r_ent)
                    )
                    return {
                        "sender_type": "entity",
                        "sender_entity": r_ent,
                        "sender_name": chosen_rival["name"],
                        "sender_role": chosen_rival["role"],
                        "avatar": chosen_rival["avatar"],
                        "accent_color": chosen_rival["accent_color"],
                        "message": (
                            f"Oh sure, {lead_member.get('name')} — meanwhile I am "
                            f"holding the line at '{r_status}' and taking notes."
                        ),
                    }

                if chime_in:
                    person_privacy = (
                        dict(self._config.get(CONF_PERSON_PRIVACY))
                        if isinstance(self._config.get(CONF_PERSON_PRIVACY), dict)
                        else {}
                    )
                    rival_token_set = set(rival_tokens)
                    for p_ent_id, p_friendly in async_discover_persons(self.hass):
                        if person_privacy.get(p_ent_id) == PRIVACY_GHOST:
                            continue
                        clean_human = str(p_friendly or "").strip()
                        if not clean_human:
                            continue
                        obj_id = p_ent_id.split(".", 1)[-1].lower()
                        if rival_token_set & {
                            p_ent_id.lower(),
                            obj_id,
                            clean_human.lower(),
                        }:
                            return {
                                "sender_type": "chronicle",
                                "sender_entity": None,
                                "sender_name": house_name,
                                "sender_role": persona_label,
                                "avatar": HOUSE_AVATAR_ICON,
                                "accent_color": "",
                                "message": (
                                    f"My walls have watched {lead_member.get('name')} keep "
                                    f"friendly score with {clean_human} all week — consider "
                                    "that another point on the board."
                                ),
                            }

        # First-person House Narrator moderator chime-in on bursts, late nights, or cycle milestones
        if chime_in and (
            burst >= REPEAT_BURST_THRESHOLD
            or late_night
            or kind in {"cycle_finished", "high_load"}
        ):
            if burst >= REPEAT_BURST_THRESHOLD:
                house_msg = (
                    f"My hinges and wiring can confirm that was {burst} flips in a row. "
                    "Deep breaths, everyone."
                )
            elif late_night:
                house_msg = (
                    "Half my rooms are asleep, so keep the late-night commentary "
                    "down to a polite hum."
                )
            elif kind == "cycle_finished":
                house_msg = (
                    f"My pipes and breakers appreciate {lead_member.get('name')} wrapping "
                    "up cleanly."
                )
            else:
                house_msg = (
                    f"My breaker panel definitely noticed {lead_member.get('name')} "
                    "kicking into high gear."
                )
            return {
                "sender_type": "chronicle",
                "sender_entity": None,
                "sender_name": house_name,
                "sender_role": persona_label,
                "avatar": HOUSE_AVATAR_ICON,
                "accent_color": "",
                "message": house_msg,
            }

        return None

    def emit_local_banter_for_batch(
        self,
        batch: list[dict[str, Any]],
        *,
        cur_dt: datetime | None = None,
        ignore_cooldown: bool = False,
    ) -> list[dict[str, Any]]:
        """Emit a 1-2 message local appliance & House banter exchange for `batch`."""
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF or not batch:
            return []

        dt_now = cur_dt or dt_util.now()
        cur_ts = dt_now.timestamp()
        cooldowns: dict[str, float] = self.store.data["budget"].setdefault(
            "local_quip_cooldowns", {}
        )

        lead_ev: dict[str, Any] | None = None
        for candidate in reversed(batch):
            ent_id = str(candidate.get("entity_id") or "")
            if not ent_id:
                continue
            is_burst = int(candidate.get("burst_count") or 0) >= REPEAT_BURST_THRESHOLD
            last_ts = float(cooldowns.get(ent_id) or 0.0)
            if (
                not ignore_cooldown
                and not is_burst
                and last_ts > 0
                and (cur_ts - last_ts) < LOCAL_QUIP_COOLDOWN_SEC
            ):
                continue
            lead_ev = candidate
            break

        if lead_ev is None:
            return []

        lead_ent = str(lead_ev["entity_id"])
        lead_alias = str(lead_ev.get("alias") or lead_ent)
        cast_list = self._resolve_cast()
        member = next(
            (m for m in cast_list if str(m.get("entity_id")).lower() == lead_ent.lower()),
            None,
        ) or build_auto_cast_member(lead_ent, lead_alias, self.hass.states.get(lead_ent))

        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona_label = PERSONA_LABELS.get(persona, "Observant Home")
        chime_in = bool(
            self._config.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
        )
        thread_id = f"thr_{uuid.uuid4().hex[:8]}"
        joined_summaries = ", ".join(
            str(ev.get("summary") or ev.get("alias") or ev.get("entity_id") or "")
            for ev in batch
            if ev.get("entity_id") or ev.get("summary")
        )
        trigger_summary = (
            joined_summaries or str(lead_ev.get("summary") or lead_alias)
        )[:MAX_TRIGGER_CONTEXT_CHARS]
        ts_iso = dt_now.isoformat()

        lead_text = self._compose_primary_local_line(member, lead_ev, house_name, dt_now)
        cooldowns[lead_ent] = cur_ts

        posted: list[dict[str, Any]] = []
        first_msg = self.store.append_chat_message(
            sender_type="entity",
            sender_entity=lead_ent,
            sender_name=str(member.get("name") or lead_alias),
            sender_role=str(member.get("role") or ""),
            avatar=str(member.get("avatar") or "mdi:robot-happy-outline"),
            accent_color=str(member.get("accent_color") or ""),
            thread_id=thread_id,
            message=lead_text,
            trigger_context=trigger_summary,
            trigger_events=batch,
            banter_source="lite",
            is_roast=False,
            ts_iso=ts_iso,
        )
        if first_msg is not None:
            posted.append(first_msg)

        reply = self._compose_bystander_or_house_reply(
            lead_member=member,
            ev=lead_ev,
            cast_list=cast_list,
            house_name=house_name,
            persona_label=persona_label,
            chime_in=chime_in,
            cur_dt=dt_now,
        )
        if reply is not None:
            second_msg = self.store.append_chat_message(
                sender_type=reply["sender_type"],
                sender_entity=reply["sender_entity"],
                sender_name=reply["sender_name"],
                sender_role=reply.get("sender_role", ""),
                avatar=reply["avatar"],
                accent_color=reply["accent_color"],
                thread_id=thread_id,
                message=reply["message"],
                trigger_context=trigger_summary,
                trigger_events=batch,
                banter_source="lite",
                is_roast=False,
                ts_iso=ts_iso,
            )
            if second_msg is not None:
                posted.append(second_msg)

        if posted:
            self._emit_lore_event(
                EVENT_TYPE_BANTER_THREAD,
                {
                    "thread_id": thread_id,
                    "message_count": len(posted),
                    "lead_sender": posted[0]["sender_name"],
                    "lead_message": posted[0]["message"],
                    "trigger_context": trigger_summary,
                },
            )
            self._maybe_dispatch_banter_notification(posted, now=dt_now)
        return posted

    def _select_prompt_speakers(
        self,
        cast_list: list[dict[str, str]],
        clean_topic: str,
        rev: int,
    ) -> list[dict[str, str]]:
        """Pick up to 2 cast speakers (topic-relevant + rival when `clean_topic` is set, else active-first rotation)."""
        if not cast_list:
            return []

        active_ids = {
            str(c.get("entity_id") or "")
            for c in cast_list
            if is_entity_currently_active(
                str(c.get("entity_id")),
                self.hass.states.get(str(c.get("entity_id"))),
            )
        }

        if not clean_topic:
            active_members = [
                c for c in cast_list if str(c.get("entity_id") or "") in active_ids
            ]
            ordered = active_members + [c for c in cast_list if c not in active_members]
            first = ordered[rev % len(ordered)]
            chosen = [first]
            if len(ordered) >= 2:
                second = ordered[(rev + 1) % len(ordered)]
                if second.get("entity_id") != first.get("entity_id"):
                    chosen.append(second)
            return chosen

        topic_low = clean_topic.lower()
        raw_tokens = [
            tok
            for tok in re.findall(r"[a-z0-9]+", topic_low)
            if len(tok) >= 2
            and tok
            not in {
                "the",
                "and",
                "why",
                "how",
                "who",
                "what",
                "when",
                "where",
                "are",
                "was",
                "were",
                "for",
                "with",
                "this",
                "that",
                "here",
                "now",
                "right",
                "from",
                "into",
                "sensor",
                "binary",
                "switch",
            }
        ]
        token_set = set(raw_tokens)

        semantic_role_hints: tuple[tuple[frozenset[str], tuple[str, ...]], ...] = (
            (
                frozenset(
                    {
                        "hot",
                        "warm",
                        "heat",
                        "heating",
                        "cold",
                        "cool",
                        "cooling",
                        "chill",
                        "chilly",
                        "freeze",
                        "freezing",
                        "temp",
                        "temperature",
                        "ac",
                        "hvac",
                        "thermostat",
                        "draft",
                        "stuffy",
                    }
                ),
                (
                    "Kitchen Furnace",
                    "Hearth Keeper",
                    "Frost Keeper",
                    "Breeze Weaver",
                    "Threshold Warden",
                ),
            ),
            (
                frozenset(
                    {
                        "kitchen",
                        "cook",
                        "cooking",
                        "dinner",
                        "bake",
                        "oven",
                        "stove",
                        "snack",
                        "food",
                        "fridge",
                        "dish",
                        "dishes",
                        "coffee",
                        "brew",
                    }
                ),
                ("Kitchen Furnace", "Frost Keeper", "Dish Admiral", "Brew Alchemist"),
            ),
            (
                frozenset(
                    {
                        "power",
                        "watt",
                        "watts",
                        "amp",
                        "amps",
                        "breaker",
                        "electric",
                        "bill",
                        "energy",
                        "grid",
                        "surge",
                        "solar",
                    }
                ),
                (
                    "Grid Accountant",
                    "Watt Watcher",
                    "Tumble Sage",
                    "Kitchen Furnace",
                    "Hearth Keeper",
                ),
            ),
            (
                frozenset(
                    {
                        "laundry",
                        "wash",
                        "washer",
                        "dry",
                        "dryer",
                        "towel",
                        "towels",
                        "clothes",
                        "spin",
                        "lint",
                    }
                ),
                ("Suds Captain", "Tumble Sage", "Boiler Titan"),
            ),
            (
                frozenset(
                    {
                        "door",
                        "window",
                        "open",
                        "garage",
                        "lock",
                        "locked",
                        "unlocked",
                        "porch",
                        "entry",
                        "patio",
                    }
                ),
                ("Threshold Warden", "Bay Sentinel", "Keymaster", "Hearth Keeper"),
            ),
            (
                frozenset(
                    {
                        "loud",
                        "noise",
                        "noisy",
                        "quiet",
                        "tv",
                        "music",
                        "movie",
                        "speaker",
                        "volume",
                    }
                ),
                ("Stage Director", "Floor Ranger", "Suds Captain"),
            ),
            (
                frozenset({"light", "lights", "bright", "dark", "lamp"}),
                ("Lumen Sprite", "Stage Director", "Grid Accountant"),
            ),
            (
                frozenset(
                    {"clean", "dirty", "crumb", "crumbs", "floor", "vacuum", "dust"}
                ),
                ("Floor Ranger", "Dish Admiral"),
            ),
            (
                frozenset({"water", "shower", "bath", "boiler"}),
                ("Boiler Titan", "Suds Captain", "Dish Admiral"),
            ),
            (
                frozenset({"rain", "storm", "wind", "weather", "outside"}),
                ("Sky Watcher", "Threshold Warden", "Bay Sentinel", "Hearth Keeper"),
            ),
        )

        role_bonus: dict[str, int] = {}
        for words, hinted_roles in semantic_role_hints:
            if token_set & words:
                for rank_idx, r_name in enumerate(hinted_roles):
                    bonus = max(2, 6 - rank_idx)
                    role_bonus[r_name] = role_bonus.get(r_name, 0) + bonus

        scored: list[tuple[int, int, dict[str, str]]] = []
        n_cast = len(cast_list)
        for idx, member in enumerate(cast_list):
            ent_id = str(member.get("entity_id") or "")
            obj_id = ent_id.split(".", 1)[-1].lower()
            name_low = str(member.get("name") or "").lower()
            role = str(member.get("role") or "")
            role_low = role.lower()
            arch_kw = tuple(
                str(k).lower()
                for k in (ARCHETYPE_BY_ROLE.get(role, {}).get("keywords") or ())
            )
            score = role_bonus.get(role, 0)
            for tok in token_set:
                if (
                    tok in name_low
                    or tok in obj_id
                    or tok in role_low
                    or any(tok in kw or kw in tok for kw in arch_kw)
                ):
                    score += 7
            if ent_id in active_ids:
                score += 2
            rot_tiebreak = -((idx - rev) % n_cast)
            scored.append((score, rot_tiebreak, member))

        scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
        first = scored[0][2]
        if len(scored) < 2:
            return [first]

        first_id = str(first.get("entity_id") or "")
        first_role = str(first.get("role") or "")
        rival_roles = set(ARCHETYPE_BY_ROLE.get(first_role, {}).get("rival_roles") or ())
        rival_tokens = [
            t.strip().lower()
            for t in str(first.get("rivals") or first.get("custom_rivals") or "").split(
                ","
            )
            if t.strip()
        ]

        best_second: tuple[int, int, dict[str, str]] | None = None
        for base_score, tie, cand in scored[1:]:
            cand_id = str(cand.get("entity_id") or "")
            if cand_id == first_id:
                continue
            cand_role = str(cand.get("role") or "")
            cand_name_low = str(cand.get("name") or "").strip().lower()
            rival_boost = 0
            if cand_role in rival_roles:
                rival_boost += 5
            if any(
                rt == cand_name_low
                or rt == cand_role.lower()
                or (cand_name_low and rt in cand_name_low)
                for rt in rival_tokens
            ):
                rival_boost += 6
            candidate_rank = (base_score + rival_boost, tie, cand)
            if best_second is None or candidate_rank[:2] > best_second[:2]:
                best_second = candidate_rank

        return [first, best_second[2]] if best_second is not None else [first]

    async def async_prompt_banter(
        self,
        *,
        topic: str = "",
        caller_user: Any = None,
        now: datetime | None = None,
    ) -> dict[str, Any]:
        """Nudge an immediate group-chat roll call or prompt exchange using Assist/LLM or multi-turn local banter."""
        cur_dt = now or dt_util.now()
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF:
            return {"posted_count": 0, "mode": "muted"}

        clean_topic = " ".join(str(topic or "").split())[:MAX_PROMPT_TOPIC_CHARS]
        thread_id = f"thr_{uuid.uuid4().hex[:8]}"
        ts_iso = cur_dt.isoformat()
        trigger = (
            f"Prompt: {clean_topic}"[:MAX_TRIGGER_CONTEXT_CHARS]
            if clean_topic
            else "Household roll call"
        )
        banter_source = "prompt" if clean_topic else "roll_call"
        synthetic_events = [
            {
                "event_kind": "user_prompt" if clean_topic else "roll_call",
                "summary": (
                    f"Household prompt asked to the group chat: {clean_topic}"
                    if clean_topic
                    else "Household roll call — appliances sound off on what is happening right now"
                ),
                "ts": ts_iso,
            }
        ]

        caller_info = resolve_user_person_identity(self.hass, caller_user)
        person_privacy = (
            dict(self._config.get(CONF_PERSON_PRIVACY))
            if isinstance(self._config.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        caller_person_id = caller_info.get("person_entity_id")
        caller_is_ghost = bool(
            caller_person_id and person_privacy.get(caller_person_id) == PRIVACY_GHOST
        )
        llm_caller_name = "" if caller_is_ghost else str(caller_info.get("name") or "")

        opening_person_msg: dict[str, Any] | None = None
        if clean_topic and caller_info.get("has_user"):
            opening_person_msg = self.store.append_chat_message(
                sender_type="person",
                sender_entity=None if caller_is_ghost else caller_person_id,
                sender_name=(
                    "Household Member"
                    if caller_is_ghost
                    else str(caller_info.get("name") or "Household Member")
                ),
                sender_role=HUMAN_SENDER_ROLE,
                avatar=(
                    HUMAN_DEFAULT_AVATAR_ICON
                    if caller_is_ghost
                    else str(caller_info.get("avatar") or HUMAN_DEFAULT_AVATAR_ICON)
                ),
                avatar_image=(
                    ""
                    if caller_is_ghost
                    else str(caller_info.get("avatar_image") or "")
                ),
                accent_color="",
                thread_id=thread_id,
                message=clean_topic,
                trigger_context=trigger,
                trigger_events=synthetic_events,
                banter_source=banter_source,
                is_roast=False,
                ts_iso=ts_iso,
            )

        if self.llm.is_full_mode_enabled() and self.llm.can_spend_budget(now=cur_dt):
            llm_msgs = await self.llm.async_prompt_roll_call(
                topic=clean_topic,
                thread_id=thread_id,
                caller_name=llm_caller_name,
                now=cur_dt,
            )
            if llm_msgs:
                total_posted = len(llm_msgs) + (1 if opening_person_msg else 0)
                await self.store.async_save_now()
                return {
                    "posted_count": total_posted,
                    "mode": "full",
                    "thread_id": llm_msgs[0]["thread_id"],
                }

        # Local roll-call or topic-prompt exchange: pick up to 2 cast members + The House
        cast_list = self._resolve_cast()
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona_label = PERSONA_LABELS.get(persona, "Observant Home")
        chime_in = bool(
            self._config.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
        )
        reply_msgs: list[dict[str, Any]] = []

        if cast_list:
            rev = int(self.store.data.get("revision") or 0)
            speakers = self._select_prompt_speakers(cast_list, clean_topic, rev)
            first = speakers[0]
            f_ent = str(first.get("entity_id") or "")
            f_st = self.hass.states.get(f_ent)
            f_status = format_entity_live_status(f_ent, f_st)
            f_active = is_entity_currently_active(f_ent, f_st)
            topic_excerpt = (
                clean_topic[:72].rstrip() + "…"
                if len(clean_topic) > 72
                else clean_topic
            )
            first_line = (
                (
                    f'Re "{topic_excerpt}" — yes I am at \'{f_status}\', and I am just '
                    "doing my job around here!"
                    if f_active
                    else f'Re "{topic_excerpt}" — do not pin that on me, I am sitting at \'{f_status}\'!'
                )
                if clean_topic
                else (
                    f"Checking in: currently sitting at '{f_status}' and "
                    "doing all the real work around here."
                )
            )
            m1 = self.store.append_chat_message(
                sender_type="entity",
                sender_entity=f_ent,
                sender_name=str(first.get("name") or f_ent),
                sender_role=str(first.get("role") or ""),
                avatar=str(first.get("avatar") or "mdi:robot-happy-outline"),
                accent_color=str(first.get("accent_color") or ""),
                thread_id=thread_id,
                message=first_line,
                trigger_context=trigger,
                trigger_events=synthetic_events,
                banter_source=banter_source,
                is_roast=False,
                ts_iso=ts_iso,
            )
            if m1 is not None:
                reply_msgs.append(m1)

            if len(speakers) >= 2:
                second = speakers[1]
                s_ent = str(second.get("entity_id") or "")
                s_st = self.hass.states.get(s_ent)
                s_status = format_entity_live_status(s_ent, s_st)
                second_line = (
                    f"Oh sure, {first.get('name')}! Meanwhile I am dealing with the "
                    f"fallout at '{s_status}' — check your own corner first."
                    if clean_topic
                    else (
                        f"Please, {first.get('name')} — I am holding steady at "
                        f"'{s_status}' without bragging about it."
                    )
                )
                m2 = self.store.append_chat_message(
                    sender_type="entity",
                    sender_entity=s_ent,
                    sender_name=str(second.get("name") or s_ent),
                    sender_role=str(second.get("role") or ""),
                    avatar=str(second.get("avatar") or "mdi:robot-happy-outline"),
                    accent_color=str(second.get("accent_color") or ""),
                    thread_id=thread_id,
                    message=second_line,
                    trigger_context=trigger,
                    trigger_events=synthetic_events,
                    banter_source=banter_source,
                    is_roast=False,
                    ts_iso=ts_iso,
                )
                if m2 is not None:
                    reply_msgs.append(m2)

        if chime_in or not reply_msgs:
            active_total = sum(
                1
                for c in cast_list
                if is_entity_currently_active(
                    str(c.get("entity_id")),
                    self.hass.states.get(str(c.get("entity_id"))),
                )
            )
            if not cast_list:
                house_line = (
                    "My group chat is ready — open Cast & AI Setup to pick 10 to 20 "
                    "household appliances so they can start bantering."
                )
            elif clean_topic:
                topic_short = (
                    clean_topic[:64].rstrip() + "…"
                    if len(clean_topic) > 64
                    else clean_topic
                )
                house_line = (
                    f'One question ("{topic_short}") and my appliances are already '
                    f"pointing fingers — {active_total} of {len(cast_list)} active under my roof."
                )
            else:
                house_line = (
                    f"Roll call under my roof: {len(cast_list)} personalities on the roster "
                    f"({active_total} active right now), and everyone still has an opinion."
                )
            mh = self.store.append_chat_message(
                sender_type="chronicle",
                sender_entity=None,
                sender_name=house_name,
                sender_role=persona_label,
                avatar=HOUSE_AVATAR_ICON,
                accent_color="",
                thread_id=thread_id,
                message=house_line,
                trigger_context=trigger,
                trigger_events=synthetic_events,
                banter_source=banter_source,
                is_roast=False,
                ts_iso=ts_iso,
            )
            if mh is not None:
                reply_msgs.append(mh)

        total_posted = len(reply_msgs) + (1 if opening_person_msg else 0)
        if reply_msgs:
            self._emit_lore_event(
                EVENT_TYPE_HOUSE_REMARK,
                {
                    "thread_id": thread_id,
                    "message_count": total_posted,
                    "lead_sender": reply_msgs[0]["sender_name"],
                    "lead_message": reply_msgs[0]["message"],
                    "trigger_context": trigger,
                },
            )
            self._maybe_dispatch_banter_notification(reply_msgs, now=cur_dt)
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return {
            "posted_count": total_posted,
            "mode": "lite",
            "thread_id": thread_id,
        }
