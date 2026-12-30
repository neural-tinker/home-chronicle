"""Shadow Observer engine: filtered listener, 5s flap filter, streaks, local quips, and Spark Pulse."""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from contextlib import suppress
from datetime import date, datetime
import logging
from typing import Any

from jinja2.sandbox import SandboxedEnvironment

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
    BUS_EVENT_LORE_TRIGGERED,
    CONF_AUTO_CAST_APPLIANCES,
    CONF_CAST_MEMBERS,
    CONF_HOUSE_NAME,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_TRACKED_ENTITIES,
    CORE_STREAK_DEFINITIONS,
    DAILY_SPARK_PULSE_BONUS_XP,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_HOUSE_NAME,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    EVENT_TYPE_ACHIEVEMENT_UNLOCKED,
    EVENT_TYPE_ON_THIS_DAY,
    FLAP_DEBOUNCE_SEC,
    LOCAL_QUIP_COOLDOWN_SEC,
    MODE_FULL,
    PERSONA_LABELS,
    PERSONA_OFF,
    PRIMITIVE_COUNT_IN_WINDOW,
    PRIMITIVE_DURATION_EXCEEDED,
    PRIMITIVE_STATE_CORRELATION,
    PRIMITIVE_STREAK_DAYS,
    PRIMITIVE_TIME_WINDOW_EVENT,
    STREAK_FREEZE_HOURS,
)
from .discovery import (
    build_auto_cast_member,
    infer_effective_device_class,
    resolve_effective_cast_members,
    rule_matches_entity,
    streak_matches_entity,
)
from .llm import HomeChronicleLlmGovernor
from .notifications import NotificationGatekeeper, parse_hhmm
from .storage import HomeChronicleStoreManager

_LOGGER = logging.getLogger(__name__)

_JINJA_ENV = SandboxedEnvironment(autoescape=False)

_LOCAL_UNLOCK_TEMPLATE = _JINJA_ENV.from_string(
    "{{ narrator }} inscribes '{{ quest_title }}' into the annals of {{ house_name }}: "
    "{{ flavor }} (+{{ xp }} XP · Lv. {{ level }} {{ house_title }})."
)

_LOCAL_ON_THIS_DAY_TEMPLATE = _JINJA_ENV.from_string(
    "On this day in {{ year }}, {{ house_name }} logged {{ summary }}."
)

_LOCAL_WEEKLY_RECAP_TEMPLATE = _JINJA_ENV.from_string(
    "{{ house_name }} stands at Level {{ level }} ({{ house_title }}, {{ xp }} XP) with "
    "{{ active_streaks }} active streak(s) and {{ unlocked_count }} chronicle achievement(s) unlocked."
)

_LOCAL_QUIP_TEMPLATES: dict[str, Any] = {
    "Frost Keeper": _JINJA_ENV.from_string(
        "{{ alias }} reports a quick door check ({{ to_state }}) — keeping snacks frosty for {{ house_name }}."
    ),
    "Brew Alchemist": _JINJA_ENV.from_string(
        "{{ alias }} clocked {{ to_state }}{{ unit_suffix }} — alchemy is officially underway."
    ),
    "Suds Captain": _JINJA_ENV.from_string(
        "{{ alias }} shifted to {{ to_state }}{{ unit_suffix }} on laundry & dish duty."
    ),
    "Keymaster": _JINJA_ENV.from_string(
        "{% if to_state == 'locked' %}Deadbolt engaged on {{ alias }} — the perimeter stands secure."
        "{% else %}{{ alias }} switched to {{ to_state }} — standing by at the threshold.{% endif %}"
    ),
    "Hearth Keeper": _JINJA_ENV.from_string(
        "{{ alias }} adjusted to {{ to_state }} — keeping {{ house_name }} right in the comfort zone."
    ),
    "Threshold Warden": _JINJA_ENV.from_string(
        "{% if to_state in ['on', 'open'] %}{{ alias }} swung open — fresh footsteps in the chronicle!"
        "{% else %}{{ alias }} settled shut — all quiet along the entryway.{% endif %}"
    ),
    "Stage Director": _JINJA_ENV.from_string(
        "{{ alias }} is now {{ to_state }} — cueing the household atmosphere."
    ),
    "Lumen Sprite": _JINJA_ENV.from_string(
        "{% if to_state == 'on' %}{{ alias }} sparked bright — setting the scene!"
        "{% else %}{{ alias }} dimmed off — saving sparks for later.{% endif %}"
    ),
    "Watt Watcher": _JINJA_ENV.from_string(
        "{{ alias }} registered {{ to_state }}{{ unit_suffix }} across the home grid."
    ),
    "default": _JINJA_ENV.from_string(
        "{{ alias }} checked in at '{{ to_state }}'{{ unit_suffix }} for the {{ house_name }} ledger."
    ),
}


def _is_time_in_window(current_dt: datetime, start_str: str, end_str: str) -> bool:
    """Return True when `current_dt` local time lies within `[start_str, end_str]`."""
    cur_t = current_dt.time()
    start_t = parse_hhmm(start_str, "00:00")
    end_t = parse_hhmm(end_str, "23:59")
    if start_t <= end_t:
        return start_t <= cur_t <= end_t
    return cur_t >= start_t or cur_t <= end_t


def _state_device_class(state: State | None) -> str:
    if state is None or not state.attributes:
        return ""
    dc = state.attributes.get("device_class")
    return str(dc).strip().lower() if dc else ""


class HomeChronicleEngine:
    """Passive Shadow Observer evaluating streaks, midnight rollovers, quests, and local quips."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: HomeChronicleStoreManager,
        llm: HomeChronicleLlmGovernor,
        gatekeeper: NotificationGatekeeper,
        *,
        flap_debounce_sec: float = FLAP_DEBOUNCE_SEC,
    ) -> None:
        """Initialize the passive rule and streak engine."""
        self.hass = hass
        self.store = store
        self.llm = llm
        self.gatekeeper = gatekeeper
        self._flap_debounce_sec = max(0.0, float(flap_debounce_sec))
        self._config: dict[str, Any] = {}

        self._state_listener_unsub: CALLBACK_TYPE | None = None
        self._flap_timers: dict[str, CALLBACK_TYPE] = {}
        self._flap_baseline_state: dict[str, str | None] = {}
        self._duration_timers: dict[str, CALLBACK_TYPE] = {}
        self._avoidance_timers: dict[str, CALLBACK_TYPE] = {}
        self._count_windows: dict[str, deque[float]] = {}
        self._last_event_ts_by_entity: dict[str, tuple[str, float]] = {}
        self._daily_climate_changes = 0
        self._inflight_tasks: set[asyncio.Task[Any]] = set()
        self._stopped = False
        self._lore_listeners: set[Callable[[str, dict[str, Any]], None]] = set()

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
        """Subscribe `event.home_chronicle_lore_triggered` entity to structured lore events."""
        self._lore_listeners.add(listener)

        @callback
        def _unsub() -> None:
            self._lore_listeners.discard(listener)

        return _unsub

    def _emit_lore_event(self, event_type: str, payload: dict[str, Any]) -> None:
        """Emit structured lore event to both HA EventEntity subscribers and event bus."""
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

    def update_config(self, config: dict[str, Any]) -> None:
        """Apply merged Config Entry `data` + `options`, sync quests, and refresh listener."""
        self._config = dict(config)
        self.store.set_runtime_config(self._config)
        self.llm.update_config(self._config)
        self.store.sync_active_core_quests_for_tracked(self._tracked_map())
        if not self._stopped:
            self._refresh_filtered_listener()

    def _tracked_map(self) -> dict[str, str]:
        raw = self._config.get(CONF_TRACKED_ENTITIES)
        if isinstance(raw, dict):
            return {str(k).strip(): str(v) for k, v in raw.items() if str(k).strip()}
        return {}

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
        """Run startup midnight catch-up/freeze check and recover in-flight durations."""
        self._stopped = False
        self._daily_climate_changes = int(
            (self.store.data.get("daily_aggregates") or {}).get("climate_changes") or 0
        )
        self.store.sync_active_core_quests_for_tracked(self._tracked_map())
        await self.async_check_midnight_rollover(now=now)
        self._daily_climate_changes = int(
            (self.store.data.get("daily_aggregates") or {}).get("climate_changes") or 0
        )
        await self.async_recover_inflight_durations(now=now)
        self._refresh_filtered_listener()

    async def async_stop(self) -> None:
        """Cancel all filtered state listeners, timers, and in-flight tasks."""
        self._stopped = True
        if self._state_listener_unsub is not None:
            self._state_listener_unsub()
            self._state_listener_unsub = None

        for unsub in list(self._flap_timers.values()):
            unsub()
        self._flap_timers.clear()
        self._flap_baseline_state.clear()

        for unsub in list(self._duration_timers.values()):
            unsub()
        self._duration_timers.clear()

        for unsub in list(self._avoidance_timers.values()):
            unsub()
        self._avoidance_timers.clear()

        pending = [t for t in list(self._inflight_tasks) if not t.done()]
        for task in pending:
            task.cancel()
        for task in pending:
            with suppress(asyncio.CancelledError):
                await task
        self._inflight_tasks.clear()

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
        if not entity_id or new_state is None:
            return

        new_val = str(new_state.state or "").strip()
        if new_val.lower() in {"", "unavailable", "unknown"}:
            return

        if entity_id not in self._flap_baseline_state:
            self._flap_baseline_state[entity_id] = (
                str(old_state.state) if old_state is not None else None
            )

        existing = self._flap_timers.pop(entity_id, None)
        if existing is not None:
            existing()

        if self._flap_debounce_sec <= 0:
            baseline = self._flap_baseline_state.pop(entity_id, None)
            if baseline == new_val:
                return
            self._spawn_task(
                self.async_ingest_settled_state(entity_id, baseline, new_state)
            )
            return

        @callback
        def _on_settled(_fired_at: datetime) -> None:
            self._flap_timers.pop(entity_id, None)
            baseline = self._flap_baseline_state.pop(entity_id, None)
            if self._stopped:
                return
            current = self.hass.states.get(entity_id) or new_state
            if current is None:
                return
            cur_val = str(current.state or "").strip()
            if cur_val.lower() in {"", "unavailable", "unknown"} or cur_val == baseline:
                return
            self._spawn_task(
                self.async_ingest_settled_state(entity_id, baseline, current)
            )

        self._flap_timers[entity_id] = async_call_later(
            self.hass, self._flap_debounce_sec, _on_settled
        )

    async def async_ingest_settled_state(
        self,
        entity_id: str,
        old_state_val: str | None,
        new_state: State,
        *,
        now: datetime | None = None,
    ) -> None:
        """Process a settled state change across daily aggregates, streaks, quests, and chat."""
        if self._stopped:
            return
        tracked = self._tracked_map()
        if entity_id not in tracked:
            return

        cur_dt = now or dt_util.now()
        cur_ts = cur_dt.timestamp()
        new_val = str(new_state.state)
        domain = entity_id.split(".", 1)[0].lower()
        dc = infer_effective_device_class(entity_id, new_state)
        alias = tracked.get(entity_id) or entity_id

        self._last_event_ts_by_entity[entity_id] = (new_val.lower(), cur_ts)
        self._update_daily_aggregates(entity_id, alias, domain, dc, old_state_val, new_state)
        self._evaluate_streaks_on_event(
            entity_id, alias, domain, dc, old_state_val, new_state, cur_dt
        )
        await self._async_evaluate_active_quests_on_event(
            entity_id, domain, dc, old_state_val, new_state, cur_dt
        )

        mode = str(self._config.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE)
        if mode == MODE_FULL:
            self.llm.queue_notable_event(
                {
                    "entity_id": entity_id,
                    "alias": alias,
                    "domain": domain,
                    "device_class": dc,
                    "from_state": old_state_val,
                    "to_state": new_val,
                    "ts": cur_dt.isoformat(),
                },
                now=cur_dt,
            )
        else:
            self._maybe_emit_local_appliance_quip(
                entity_id=entity_id,
                alias=alias,
                new_state=new_state,
                cur_dt=cur_dt,
            )

        self.store.schedule_debounced_save()
        self.store.notify_subscribers()

    def _maybe_emit_local_appliance_quip(
        self,
        *,
        entity_id: str,
        alias: str,
        new_state: State,
        cur_dt: datetime,
    ) -> None:
        """Emit a cooldown-guarded local Jinja2 appliance quip so Local Mode feels alive."""
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF:
            return
        auto_cast = bool(
            self._config.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
        )
        manual_cast = (
            list(self._config.get(CONF_CAST_MEMBERS))
            if isinstance(self._config.get(CONF_CAST_MEMBERS), list)
            else []
        )
        if not auto_cast and not manual_cast:
            return

        cooldowns: dict[str, float] = self.store.data["budget"].setdefault(
            "local_quip_cooldowns", {}
        )
        cur_ts = cur_dt.timestamp()
        last_ts = float(cooldowns.get(entity_id) or 0.0)
        if last_ts > 0 and (cur_ts - last_ts) < LOCAL_QUIP_COOLDOWN_SEC:
            return

        tracked = self._tracked_map()
        cast_list = resolve_effective_cast_members(
            tracked, manual_cast, auto_cast=auto_cast
        )
        member = next(
            (m for m in cast_list if str(m.get("entity_id")).lower() == entity_id.lower()),
            None,
        ) or build_auto_cast_member(entity_id, alias)

        role = str(member.get("role") or "default")
        tmpl = _LOCAL_QUIP_TEMPLATES.get(role, _LOCAL_QUIP_TEMPLATES["default"])
        unit = str(new_state.attributes.get("unit_of_measurement") or "").strip()
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)

        text = tmpl.render(
            alias=member.get("name") or alias,
            to_state=str(new_state.state).lower(),
            unit_suffix=f" {unit}" if unit else "",
            house_name=house_name,
        )
        cooldowns[entity_id] = cur_ts
        self.store.append_chat_message(
            sender_type="entity",
            sender_entity=entity_id,
            sender_name=f"{member.get('name') or alias} · {role}"
            if role and role != "default"
            else str(member.get("name") or alias),
            avatar=str(member.get("avatar") or "mdi:robot-happy-outline"),
            accent_color=str(member.get("accent_color") or ""),
            message=text,
            trigger_context=entity_id,
            is_roast=False,
            ts_iso=cur_dt.isoformat(),
        )

    async def async_trigger_spark_pulse(
        self, *, now: datetime | None = None
    ) -> dict[str, Any]:
        """Execute an instant Spark Pulse check-in, completing starter quest or logging a live pulse."""
        cur_dt = now or dt_util.now()
        today_str = cur_dt.date().isoformat()
        tracked = self._tracked_map()
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        narrator_label = PERSONA_LABELS.get(persona, "Home Narrator")

        # 1. Complete `core_first_spark` immediately if still active
        starter = next(
            (
                q
                for q in self.store.data["quests"]["active"]
                if isinstance(q, dict)
                and (
                    str(q.get("id")) == "core_first_spark"
                    or bool((q.get("rule") or {}).get("allow_spark_pulse"))
                )
            ),
            None,
        )
        if starter is not None:
            starter["progress"] = {"current": 1, "target": 1}
            unlocked = await self._async_unlock_quest(
                starter, cur_dt, trigger_entity="spark_pulse"
            )
            return {
                "outcome": "quest_unlocked",
                "xp_awarded": int((unlocked or {}).get("xp") or 75),
                "title": str((unlocked or {}).get("title") or "First Spark Check-In"),
            }

        # 2. Daily check-in pulse (+15 XP once per day) + live appliance cast status quip
        xp_awarded = 0
        if str(self.store.data["house"].get("last_spark_pulse_date") or "") != today_str:
            self.store.data["house"]["last_spark_pulse_date"] = today_str
            self.store.add_xp(DAILY_SPARK_PULSE_BONUS_XP)
            xp_awarded = DAILY_SPARK_PULSE_BONUS_XP

        manual_cast = (
            list(self._config.get(CONF_CAST_MEMBERS))
            if isinstance(self._config.get(CONF_CAST_MEMBERS), list)
            else []
        )
        auto_cast = bool(
            self._config.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
        )
        cast_list = resolve_effective_cast_members(
            tracked, manual_cast, auto_cast=auto_cast
        )

        bonus_note = f" (+{xp_awarded} XP daily pulse)" if xp_awarded > 0 else ""
        if cast_list:
            idx = int(self.store.data.get("revision") or 0) % len(cast_list)
            featured = cast_list[idx]
            f_ent = str(featured.get("entity_id") or "")
            f_st = self.hass.states.get(f_ent)
            st_val = str(f_st.state) if f_st is not None else "ready"
            role = str(featured.get("role") or "House Sprite")
            msg_text = (
                f"Spark Pulse check-in! {featured.get('name')} stands '{st_val}' across "
                f"{len(tracked)} watched device(s) in {house_name}{bonus_note}."
            )
            if persona != PERSONA_OFF:
                self.store.append_chat_message(
                    sender_type="entity",
                    sender_entity=f_ent,
                    sender_name=f"{featured.get('name')} · {role}",
                    avatar=str(featured.get("avatar") or "mdi:auto-fix"),
                    accent_color=str(featured.get("accent_color") or ""),
                    message=msg_text,
                    trigger_context="spark_pulse",
                    is_roast=False,
                    ts_iso=cur_dt.isoformat(),
                )
        else:
            msg_text = (
                f"Spark Pulse recorded for {house_name}{bonus_note}! Open AI & Household Setup "
                "to pick rooms and appliances for tailored quests."
            )
            if persona != PERSONA_OFF:
                self.store.append_chat_message(
                    sender_type="chronicle",
                    sender_name=narrator_label,
                    avatar="mdi:auto-fix",
                    message=msg_text,
                    trigger_context="spark_pulse",
                    is_roast=False,
                    ts_iso=cur_dt.isoformat(),
                )

        self.store.bump_revision()
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return {
            "outcome": "pulse_logged",
            "xp_awarded": xp_awarded,
            "tracked_count": len(tracked),
        }

    async def async_shuffle_local_quests(
        self, *, now: datetime | None = None
    ) -> list[dict[str, Any]]:
        """Rotate in fresh device-matched Spark Quests in Local Mode (or as LLM fallback)."""
        cur_dt = now or dt_util.now()
        shuffled = self.store.shuffle_core_quests(self._tracked_map())
        await self.async_recover_inflight_durations(now=cur_dt)
        await self._async_evaluate_streak_quests(cur_dt)
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return shuffled

    def _update_daily_aggregates(
        self,
        entity_id: str,
        alias: str,
        domain: str,
        dc: str,
        old_state_val: str | None,
        new_state: State,
    ) -> None:
        """Update in-memory daily counters for the midnight `home_chronicle.almanac` snapshot."""
        agg = self.store.data.setdefault("daily_aggregates", {})
        val_lower = str(new_state.state).lower()
        name_lower = f"{entity_id} {alias}".lower()

        if domain in {"binary_sensor", "cover"} and val_lower in {"on", "open"}:
            if "fridge" in name_lower or "freezer" in name_lower:
                agg["fridge_opens"] = int(agg.get("fridge_opens") or 0) + 1
            elif dc in {"door", "garage", "gate", "window"}:
                agg["door_opens"] = int(agg.get("door_opens") or 0) + 1

        if domain == "climate" and old_state_val is not None and old_state_val != new_state.state:
            agg["climate_changes"] = int(agg.get("climate_changes") or 0) + 1

        if domain == "sensor":
            unit = str(new_state.attributes.get("unit_of_measurement") or "").strip().lower()
            if dc == "power" or unit in {"w", "kw"}:
                try:
                    watts = float(new_state.state) * (1000.0 if unit == "kw" else 1.0)
                    if watts > float(agg.get("peak_power_w") or 0.0):
                        agg["peak_power_w"] = round(watts, 1)
                except (TypeError, ValueError):
                    pass

        if domain == "weather":
            temp = new_state.attributes.get("temperature")
            if temp is not None:
                try:
                    t_val = float(temp)
                    cur_min = agg.get("outdoor_temp_min_f")
                    cur_max = agg.get("outdoor_temp_max_f")
                    agg["outdoor_temp_min_f"] = (
                        t_val if cur_min is None else min(float(cur_min), t_val)
                    )
                    agg["outdoor_temp_max_f"] = (
                        t_val if cur_max is None else max(float(cur_max), t_val)
                    )
                except (TypeError, ValueError):
                    pass

    def _evaluate_streaks_on_event(
        self,
        entity_id: str,
        alias: str,
        domain: str,
        dc: str,
        old_state_val: str | None,
        new_state: State,
        cur_dt: datetime,
    ) -> None:
        """Update deterministic `avoidance` and `habit` streak state machines."""
        del domain, dc
        streaks = self.store.data["streaks"]
        val_lower = str(new_state.state).lower()
        now_iso = cur_dt.isoformat()

        for spec in CORE_STREAK_DEFINITIONS:
            sid = str(spec["id"])
            s_entry = streaks.get(sid)
            if not isinstance(s_entry, dict):
                continue
            if not streak_matches_entity(spec, entity_id, new_state):
                continue

            if spec["type"] == "avoidance":
                max_open_sec = spec.get("violation_max_open_sec")
                if max_open_sec:
                    timer_key = f"{sid}:{entity_id}"
                    if val_lower in {"on", "open"}:
                        if timer_key not in self._avoidance_timers:

                            @callback
                            def _violate_open(
                                _at: datetime,
                                _sid: str = sid,
                                _key: str = timer_key,
                                _alias: str = alias,
                            ) -> None:
                                self._avoidance_timers.pop(_key, None)
                                if self._stopped:
                                    return
                                self.mark_avoidance_violated(
                                    _sid,
                                    reason=f"{_alias} stayed open past threshold",
                                )

                            self._avoidance_timers[timer_key] = async_call_later(
                                self.hass, float(max_open_sec), _violate_open
                            )
                    else:
                        unsub = self._avoidance_timers.pop(timer_key, None)
                        if unsub is not None:
                            unsub()

                max_changes = spec.get("max_daily_changes")
                if (
                    max_changes
                    and old_state_val is not None
                    and old_state_val != str(new_state.state)
                ):
                    self._daily_climate_changes = int(
                        (self.store.data.get("daily_aggregates") or {}).get(
                            "climate_changes"
                        )
                        or 0
                    )
                    if self._daily_climate_changes > int(max_changes):
                        self.mark_avoidance_violated(
                            sid,
                            reason=f"{alias} exceeded {max_changes} daily adjustments",
                            now=cur_dt,
                        )

            elif spec["type"] == "habit":
                win_start = str(spec.get("window_start") or "00:00")
                win_end = str(spec.get("window_end") or "23:59")
                if not _is_time_in_window(cur_dt, win_start, win_end):
                    continue
                target_states = spec.get("target_states")
                if target_states and val_lower not in [s.lower() for s in target_states]:
                    continue
                if not s_entry.get("completed_today"):
                    s_entry["completed_today"] = True
                    s_entry["current"] = int(s_entry.get("current") or 0) + 1
                    s_entry["best"] = max(
                        int(s_entry.get("best") or 0), int(s_entry["current"])
                    )
                    s_entry["last_updated"] = now_iso
                    self.store.bump_revision()

    def mark_avoidance_violated(
        self,
        streak_id: str,
        *,
        reason: str,
        now: datetime | None = None,
    ) -> None:
        """Mark an `avoidance` streak as violated today and reset `current` to `0`."""
        s_entry = self.store.data["streaks"].get(streak_id)
        if not isinstance(s_entry, dict):
            return
        now_iso = (now or dt_util.now()).isoformat()
        s_entry["violated_today"] = True
        s_entry["current"] = 0
        s_entry["last_updated"] = now_iso
        s_entry["last_broken_reason"] = reason[:140]
        self.store.bump_revision()
        self.store.schedule_debounced_save()
        self.store.notify_subscribers()

    async def async_check_midnight_rollover(
        self,
        *,
        now: datetime | None = None,
        offline_hours: float | None = None,
    ) -> str:
        """Evaluate midnight rollover: 1-day catch-up vs. >48h downtime streak freeze.

        Returns `"none"`, `"rolled_over"`, or `"frozen"`.
        """
        cur_dt = now or dt_util.now()
        today: date = cur_dt.date()
        today_str = today.isoformat()
        now_iso = cur_dt.isoformat()

        raw_last = str(
            self.store.data["house"].get("last_midnight_rollover") or today_str
        )
        try:
            last_date = date.fromisoformat(raw_last[:10])
        except ValueError:
            last_date = today

        days_elapsed = (today - last_date).days
        if days_elapsed <= 0 and (offline_hours is None or offline_hours < 24.0):
            return "none"

        self._daily_climate_changes = 0
        budget = self.store.data["budget"]
        budget["date"] = today_str
        budget["llm_calls_used"] = 0

        is_freeze = (
            offline_hours is not None and offline_hours > STREAK_FREEZE_HOURS
        ) or days_elapsed > 2
        if is_freeze:
            for s_entry in self.store.data["streaks"].values():
                if isinstance(s_entry, dict):
                    s_entry["violated_today"] = False
                    s_entry["completed_today"] = False
                    s_entry["last_updated"] = now_iso
            self.store.reset_daily_aggregates()
            self.store.data["house"]["last_midnight_rollover"] = today_str
            self.store.bump_revision()
            await self.store.async_save_now()
            self.store.notify_subscribers()
            return "frozen"

        for s_entry in self.store.data["streaks"].values():
            if not isinstance(s_entry, dict):
                continue
            stype = str(s_entry.get("type") or "habit")
            if stype == "avoidance":
                if not s_entry.get("violated_today", False):
                    s_entry["current"] = int(s_entry.get("current") or 0) + 1
                    s_entry["best"] = max(
                        int(s_entry.get("best") or 0), int(s_entry["current"])
                    )
                s_entry["violated_today"] = False
                s_entry["last_updated"] = now_iso
            else:
                if not s_entry.get("completed_today", False):
                    if int(s_entry.get("current") or 0) > 0:
                        s_entry["last_broken_reason"] = (
                            "Uncompleted before midnight rollover"
                        )
                    s_entry["current"] = 0
                s_entry["completed_today"] = False
                s_entry["last_updated"] = now_iso

        # Archive the completed day's aggregates under `last_date` (never tomorrow's MM-DD)
        self.store.record_almanac_snapshot(last_date)
        await self.store.async_save_almanac()

        self.store.data["house"]["last_midnight_rollover"] = today_str
        await self._async_evaluate_streak_quests(cur_dt)
        self._emit_on_this_day_if_available(cur_dt)

        self.store.bump_revision()
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return "rolled_over"

    def _emit_on_this_day_if_available(self, cur_dt: datetime) -> None:
        """Emit an `on_this_day` echo if `home_chronicle.almanac` has a prior-year entry."""
        echoes = [
            e
            for e in self.store.get_on_this_day_echoes(cur_dt)
            if int(e.get("year") or 0) < cur_dt.year
        ]
        if not echoes:
            return
        prior = echoes[0]
        hl = prior.get("highlights") or {}
        parts: list[str] = []
        if hl.get("fridge_opens"):
            parts.append(f"{hl['fridge_opens']} fridge visits")
        if hl.get("door_opens"):
            parts.append(f"{hl['door_opens']} doorway crossings")
        if hl.get("climate_changes"):
            parts.append(f"{hl['climate_changes']} thermostat tweaks")
        if hl.get("peak_power_w"):
            parts.append(f"{hl['peak_power_w']} W peak draw")
        if not parts:
            parts.append("a peaceful chapter in the household ledger")
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        text = _LOCAL_ON_THIS_DAY_TEMPLATE.render(
            year=prior.get("year"),
            house_name=house_name,
            summary=", ".join(parts),
        )
        self._emit_lore_event(
            EVENT_TYPE_ON_THIS_DAY,
            {"year": prior.get("year"), "message": text, "highlights": hl},
        )

    async def async_recover_inflight_durations(
        self, *, now: datetime | None = None
    ) -> None:
        """Recover in-flight `duration_exceeded` rules after HA restart using `state.last_changed`."""
        cur_dt = now or dt_util.now()
        tracked = self._tracked_map()
        if not tracked:
            return

        for quest in list(self.store.data["quests"]["active"]):
            rule = quest.get("rule")
            if not isinstance(rule, dict):
                continue
            if rule.get("primitive") != PRIMITIVE_DURATION_EXCEEDED:
                continue
            target_state = str(rule.get("target_state") or "").strip().lower()
            duration_sec = max(1.0, float(rule.get("duration_sec") or 60.0))

            for ent_id in tracked:
                st = self.hass.states.get(ent_id)
                if st is None:
                    continue
                if not rule_matches_entity(rule, ent_id, st):
                    continue
                if str(st.state).strip().lower() != target_state:
                    continue
                last_changed = st.last_changed or cur_dt
                elapsed = max(0.0, (cur_dt - last_changed).total_seconds())
                quest["progress"] = {
                    "current": min(int(duration_sec), int(elapsed)),
                    "target": int(duration_sec),
                }
                if elapsed >= duration_sec:
                    await self._async_unlock_quest(quest, cur_dt, trigger_entity=ent_id)
                    break
                remaining = duration_sec - elapsed
                self._arm_duration_timer(quest["id"], ent_id, target_state, remaining)

    def _arm_duration_timer(
        self,
        quest_id: str,
        entity_id: str,
        target_state: str,
        delay_sec: float,
    ) -> None:
        key = f"{quest_id}:{entity_id}"
        old = self._duration_timers.pop(key, None)
        if old is not None:
            old()

        @callback
        def _on_duration_met(_at: datetime) -> None:
            self._duration_timers.pop(key, None)
            if self._stopped:
                return
            st = self.hass.states.get(entity_id)
            if st is None or str(st.state).strip().lower() != target_state:
                return
            quest = next(
                (
                    q
                    for q in self.store.data["quests"]["active"]
                    if str(q.get("id")) == quest_id
                ),
                None,
            )
            if quest is not None:
                self._spawn_task(
                    self._async_unlock_quest(quest, dt_util.now(), trigger_entity=entity_id)
                )

        self._duration_timers[key] = async_call_later(
            self.hass, max(0.05, delay_sec), _on_duration_met
        )

    def _rule_matches_entity(
        self,
        rule: dict[str, Any],
        entity_id: str,
        state: State | None = None,
        *,
        prefix: str = "",
    ) -> bool:
        """Delegate to shared `rule_matches_entity` selector helper."""
        return rule_matches_entity(
            rule,
            entity_id,
            state if state is not None else self.hass.states.get(entity_id),
            prefix=prefix,
        )

    async def _async_evaluate_active_quests_on_event(
        self,
        entity_id: str,
        domain: str,
        dc: str,
        old_state_val: str | None,
        new_state: State,
        cur_dt: datetime,
    ) -> None:
        """Evaluate all 5 deterministic quest primitives against an incoming transition."""
        del domain, dc, old_state_val
        new_val_lower = str(new_state.state).strip().lower()
        cur_ts = cur_dt.timestamp()
        tracked = self._tracked_map()

        for quest in list(self.store.data["quests"]["active"]):
            qid = str(quest.get("id") or "")
            rule = quest.get("rule")
            if not qid or not isinstance(rule, dict):
                continue
            primitive = str(rule.get("primitive") or "")

            if primitive == PRIMITIVE_COUNT_IN_WINDOW:
                if not rule_matches_entity(rule, entity_id, new_state):
                    continue
                to_states = rule.get("to_states")
                if isinstance(to_states, list) and to_states:
                    if new_val_lower not in {str(s).lower() for s in to_states}:
                        continue
                elif isinstance(rule.get("target_state"), str):
                    if new_val_lower != rule["target_state"].strip().lower():
                        continue
                count_target = max(1, int(rule.get("count") or 3))
                window_sec = max(1.0, float(rule.get("window_sec") or 3600.0))
                win_q = self._count_windows.setdefault(qid, deque())
                cutoff = cur_ts - window_sec
                while win_q and win_q[0] < cutoff:
                    win_q.popleft()
                win_q.append(cur_ts)
                quest["progress"] = {
                    "current": min(count_target, len(win_q)),
                    "target": count_target,
                }
                if len(win_q) >= count_target:
                    self._count_windows.pop(qid, None)
                    await self._async_unlock_quest(quest, cur_dt, trigger_entity=entity_id)

            elif primitive == PRIMITIVE_DURATION_EXCEEDED:
                if not rule_matches_entity(rule, entity_id, new_state):
                    continue
                target_state = str(rule.get("target_state") or "on").strip().lower()
                duration_sec = max(1.0, float(rule.get("duration_sec") or 60.0))
                timer_key = f"{qid}:{entity_id}"
                if new_val_lower == target_state:
                    last_changed = new_state.last_changed or cur_dt
                    elapsed = max(0.0, (cur_dt - last_changed).total_seconds())
                    quest["progress"] = {
                        "current": min(int(duration_sec), int(elapsed)),
                        "target": int(duration_sec),
                    }
                    if elapsed >= duration_sec:
                        old_t = self._duration_timers.pop(timer_key, None)
                        if old_t is not None:
                            old_t()
                        await self._async_unlock_quest(
                            quest, cur_dt, trigger_entity=entity_id
                        )
                    else:
                        self._arm_duration_timer(
                            qid, entity_id, target_state, duration_sec - elapsed
                        )
                else:
                    old_t = self._duration_timers.pop(timer_key, None)
                    if old_t is not None:
                        old_t()
                    quest["progress"] = {"current": 0, "target": int(duration_sec)}

            elif primitive == PRIMITIVE_TIME_WINDOW_EVENT:
                if not rule_matches_entity(rule, entity_id, new_state):
                    continue
                to_states = rule.get("to_states")
                if isinstance(to_states, list) and to_states:
                    if new_val_lower not in {str(s).lower() for s in to_states}:
                        continue
                start_str = str(rule.get("start_time") or "05:30")
                end_str = str(rule.get("end_time") or "10:30")
                if _is_time_in_window(cur_dt, start_str, end_str):
                    await self._async_unlock_quest(quest, cur_dt, trigger_entity=entity_id)

            elif primitive == PRIMITIVE_STATE_CORRELATION:
                if not rule_matches_entity(
                    rule, entity_id, new_state, prefix="primary_"
                ):
                    continue
                primary_state = rule.get("primary_state")
                if isinstance(primary_state, str) and primary_state.strip():
                    if new_val_lower != primary_state.strip().lower():
                        continue
                not_states = rule.get("primary_not_states")
                if isinstance(not_states, list) and new_val_lower in {
                    str(x).lower() for x in not_states
                }:
                    continue

                sec_target = str(rule.get("secondary_state") or "off").strip().lower()
                within_sec = (
                    float(rule["within_sec"])
                    if rule.get("within_sec") is not None
                    else None
                )
                matched_secondary = False
                for cand_id in tracked:
                    if cand_id == entity_id:
                        continue
                    cand_st = self.hass.states.get(cand_id)
                    if cand_st is None:
                        continue
                    if not rule_matches_entity(
                        rule, cand_id, cand_st, prefix="secondary_"
                    ):
                        continue
                    if str(cand_st.state).strip().lower() != sec_target:
                        continue
                    if within_sec is not None:
                        rec = self._last_event_ts_by_entity.get(cand_id)
                        if rec is None or (cur_ts - rec[1]) > within_sec:
                            continue
                    matched_secondary = True
                    break

                if matched_secondary:
                    await self._async_unlock_quest(quest, cur_dt, trigger_entity=entity_id)

        await self._async_evaluate_streak_quests(cur_dt)

    async def _async_evaluate_streak_quests(self, cur_dt: datetime) -> None:
        """Evaluate `streak_days` quests against current deterministic streak values."""
        streaks = self.store.data.get("streaks", {})
        max_any = max(
            (int(s.get("current") or 0) for s in streaks.values() if isinstance(s, dict)),
            default=0,
        )
        for quest in list(self.store.data["quests"]["active"]):
            rule = quest.get("rule")
            if not isinstance(rule, dict):
                continue
            if rule.get("primitive") != PRIMITIVE_STREAK_DAYS:
                continue
            target_days = max(1, int(rule.get("target_days") or 3))
            sid = str(rule.get("streak_id") or "any")
            cur_val = (
                max_any
                if sid == "any"
                else int((streaks.get(sid) or {}).get("current") or 0)
            )
            quest["progress"] = {
                "current": min(target_days, cur_val),
                "target": target_days,
            }
            if cur_val >= target_days:
                await self._async_unlock_quest(quest, cur_dt)

    async def _async_unlock_quest(
        self,
        quest: dict[str, Any],
        cur_dt: datetime,
        *,
        trigger_entity: str | None = None,
    ) -> dict[str, Any] | None:
        """Award XP, render Path A Jinja2 (or Path B LLM) lore, save state, and gate notifications."""
        if self._stopped:
            return None
        qid = str(quest.get("id") or "")
        active = self.store.data["quests"]["active"]
        if not any(str(q.get("id")) == qid for q in active):
            return None

        self.store.data["quests"]["active"] = [
            q for q in active if str(q.get("id")) != qid
        ]
        for t_key in [k for k in self._duration_timers if k.startswith(f"{qid}:")]:
            unsub = self._duration_timers.pop(t_key, None)
            if unsub is not None:
                unsub()

        xp = int(quest.get("xp") or 100)
        level, _, house_title = self.store.add_xp(xp)
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        narrator_label = PERSONA_LABELS.get(persona, "Home Narrator")

        flavor_text = _LOCAL_UNLOCK_TEMPLATE.render(
            narrator=narrator_label,
            quest_title=quest.get("title") or qid,
            house_name=house_name,
            flavor=quest.get("flavor") or "",
            xp=xp,
            level=level,
            house_title=house_title,
        )

        llm_flavor = await self.llm.async_generate_flavor_or_none(
            context_summary=(
                f"Achievement unlocked: {quest.get('title')} ({quest.get('flavor')}), "
                f"+{xp} XP, House Level {level} ({house_title})."
            ),
            now=cur_dt,
        )
        if self._stopped:
            return None
        if llm_flavor:
            flavor_text = llm_flavor

        unlocked_entry = {
            "id": qid,
            "title": str(quest.get("title") or qid),
            "description": str(quest.get("how_to_complete") or quest.get("flavor") or ""),
            "rarity": str(quest.get("rarity") or "common"),
            "xp": xp,
            "unlocked_at": cur_dt.isoformat(),
            "flavor_text": flavor_text,
        }
        self.store.data["quests"]["unlocked"].append(unlocked_entry)

        # Backfill a completable core quest if the active board runs low
        self.store.sync_active_core_quests_for_tracked(self._tracked_map())

        agg = self.store.data.setdefault("daily_aggregates", {})
        agg["achievements_unlocked"] = int(agg.get("achievements_unlocked") or 0) + 1
        agg["notable_event"] = unlocked_entry["title"]

        if persona != PERSONA_OFF:
            self.store.append_chat_message(
                sender_type="chronicle",
                sender_name=narrator_label,
                avatar="mdi:trophy-award",
                message=flavor_text,
                trigger_context=trigger_entity or qid,
                is_roast=False,
                ts_iso=cur_dt.isoformat(),
            )

        self.store.bump_revision()
        await self.store.async_save_now()
        if self._stopped:
            return unlocked_entry
        self._emit_lore_event(EVENT_TYPE_ACHIEVEMENT_UNLOCKED, unlocked_entry)

        notifications_on = bool(
            self.store.data["global_settings"].get("notifications_enabled", True)
        )
        is_rare = unlocked_entry["rarity"] in {"rare", "epic", "legendary", "uncommon"}
        await self.gatekeeper.async_maybe_notify(
            self._config,
            notifications_enabled=notifications_on,
            title=f"{house_name}: {unlocked_entry['title']} (+{xp} XP)",
            message=flavor_text,
            is_rare_unlock=is_rare,
            now=cur_dt,
        )

        self.store.notify_subscribers()
        return unlocked_entry

    async def async_generate_weekly_recap(
        self, *, now: datetime | None = None
    ) -> dict[str, Any]:
        """Generate structured Household Recap summary (Path A Jinja2 + optional Path B enrichment)."""
        cur_dt = now or dt_util.now()
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        xp = int(self.store.data["house"].get("xp") or 0)
        level = int(self.store.data["house"].get("level") or 1)
        house_title = str(self.store.data["house"].get("title") or "Humble Hearth")
        streaks = self.store.data.get("streaks", {})
        active_streaks = [
            {"id": sid, "title": s.get("title"), "current": int(s.get("current") or 0)}
            for sid, s in streaks.items()
            if isinstance(s, dict) and int(s.get("current") or 0) > 0
        ]
        unlocked = self.store.data["quests"].get("unlocked", [])

        summary_text = _LOCAL_WEEKLY_RECAP_TEMPLATE.render(
            house_name=house_name,
            level=level,
            house_title=house_title,
            xp=xp,
            active_streaks=len(active_streaks),
            unlocked_count=len(unlocked),
        )

        llm_summary = await self.llm.async_generate_flavor_or_none(
            context_summary=(
                f"Weekly household recap: Level {level} {house_title}, {xp} XP, "
                f"{len(active_streaks)} active streaks, {len(unlocked)} unlocked achievements."
            ),
            now=cur_dt,
        )
        if llm_summary:
            summary_text = llm_summary

        recap = {
            "generated_at": cur_dt.isoformat(),
            "house_name": house_name,
            "level": level,
            "house_title": house_title,
            "xp": xp,
            "active_streaks": active_streaks,
            "unlocked_total": len(unlocked),
            "latest_unlock": unlocked[-1]["title"] if unlocked else None,
            "summary": summary_text,
        }
        self.store.data["weekly_recap"] = recap
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona != PERSONA_OFF:
            self.store.append_chat_message(
                sender_type="chronicle",
                sender_name=PERSONA_LABELS.get(persona, "Home Narrator"),
                avatar="mdi:script-text-outline",
                message=summary_text,
                trigger_context="weekly_recap",
                is_roast=False,
                ts_iso=cur_dt.isoformat(),
            )
        self.store.bump_revision()
        await self.store.async_save_now()
        self.store.notify_subscribers()
        return recap
