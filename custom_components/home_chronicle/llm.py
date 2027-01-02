"""Single-flight `conversation.process` client, banter batching, and privacy quarantine."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime
import json
import logging
import re
from typing import Any
import uuid

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .const import (
    CONF_AUTO_CAST_APPLIANCES,
    CONF_BATCH_WINDOW_SEC,
    CONF_CAST_MEMBERS,
    CONF_CHRONICLE_CHIME_IN,
    CONF_CONVERSATION_AGENT_ID,
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_DAILY_LLM_CAP,
    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
    CONF_HOUSE_NAME,
    CONF_LLM_TIMEOUT_SEC,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_PER_ENTITY_COOLDOWN_MIN,
    CONF_PERSON_PRIVACY,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_BATCH_WINDOW_SEC,
    DEFAULT_CHRONICLE_CHIME_IN,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
    DEFAULT_HOUSE_NAME,
    DEFAULT_LLM_TIMEOUT_SEC,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
    HOUSE_AVATAR_ICON,
    MAX_CUSTOM_PERSONA_CHARS,
    MAX_PROMPT_TOPIC_CHARS,
    MAX_TRIGGER_CONTEXT_CHARS,
    MODE_FULL,
    PERSONA_CUSTOM,
    PERSONA_LABELS,
    PERSONA_OBSERVANT_HOME,
    PERSONA_OFF,
    PERSONA_SYSTEM_VOICES,
    PRIVACY_GHOST,
    RECENT_CHAT_CONTEXT_LIMIT,
)
from .discovery import (
    async_discover_persons,
    format_entity_live_status,
    is_entity_currently_active,
    resolve_effective_cast_members,
)
from .notifications import (
    get_non_roastable_person_tokens,
    get_roast_eligible_people,
)
from .storage import HomeChronicleStoreManager, smart_truncate_chat_message

_LOGGER = logging.getLogger(__name__)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE | re.MULTILINE)


def _extract_json_payload(raw_text: str) -> Any:
    """Parse JSON from an Assist / LLM response, stripping optional markdown fences."""
    cleaned = _CODE_FENCE_RE.sub("", str(raw_text or "").strip()).strip()
    if not cleaned:
        raise ValueError("Empty LLM response")
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        obj_start = cleaned.find("{")
        arr_start = cleaned.find("[")
        candidates: list[tuple[int, str, str]] = []
        if obj_start != -1:
            candidates.append((obj_start, "{", "}"))
        if arr_start != -1:
            candidates.append((arr_start, "[", "]"))
        candidates.sort(key=lambda item: item[0])
        for start_idx, _, close_ch in candidates:
            end_idx = cleaned.rfind(close_ch)
            if end_idx > start_idx:
                return json.loads(cleaned[start_idx : end_idx + 1])
        raise


def _extract_speech_from_conversation_result(resp: Any) -> str:
    """Extract plain text speech from `conversation.process` service response."""
    if isinstance(resp, str):
        return resp
    if not isinstance(resp, dict):
        return ""
    inner = resp.get("response", resp)
    if isinstance(inner, dict):
        speech = inner.get("speech")
        if isinstance(speech, dict):
            plain = speech.get("plain")
            if isinstance(plain, dict) and isinstance(plain.get("speech"), str):
                return plain["speech"]
        if isinstance(inner.get("text"), str):
            return inner["text"]
    return ""


def _describe_time_of_day(cur_dt: datetime) -> str:
    hour = cur_dt.hour
    clock = cur_dt.strftime("%H:%M")
    if 5 <= hour < 10:
        period = "morning rush"
    elif 10 <= hour < 17:
        period = "daytime"
    elif 17 <= hour < 22:
        period = "evening"
    else:
        period = "late night"
    return f"{clock} ({period})"


def _extract_manual_human_rivals(
    hass: HomeAssistant,
    cast_members: list[dict[str, Any]],
    person_privacy: dict[str, str],
) -> list[str]:
    """Return non-`ghost` household person names explicitly configured in cast `custom_rivals`."""
    rival_tokens: set[str] = set()
    for member in cast_members:
        if not isinstance(member, dict):
            continue
        raw_custom = member.get("custom_rivals")
        if raw_custom is None and not member.get("auto_rivals"):
            raw_custom = member.get("rivals")
        for tok in str(raw_custom or "").split(","):
            cleaned = tok.strip().lower()
            if cleaned:
                rival_tokens.add(cleaned)

    if not rival_tokens:
        return []

    matched_names: list[str] = []
    for ent_id, friendly in async_discover_persons(hass):
        if person_privacy.get(ent_id) == PRIVACY_GHOST:
            continue
        clean_name = str(friendly or "").strip()
        if not clean_name:
            continue
        obj_id = ent_id.split(".", 1)[-1].lower()
        candidates = {ent_id.lower(), obj_id, clean_name.lower()}
        if rival_tokens & candidates and clean_name not in matched_names:
            matched_names.append(clean_name)
    return matched_names


def validate_and_quarantine_banter(
    raw_payload: Any,
    *,
    tracked_entities: dict[str, str],
    cast_members: list[dict[str, Any]],
    chronicle_chime_in: bool,
    ghost_person_tokens: set[str],
    non_roastable_tokens: set[str],
    has_roast_eligible_people: bool,
    house_name: str = DEFAULT_HOUSE_NAME,
    narrator_label: str = "Observant Home",
    thread_id: str | None = None,
) -> list[dict[str, Any]]:
    """Validate Group Chat banter messages and drop hallucinated or privacy-violating entries."""
    if isinstance(raw_payload, str):
        try:
            raw_payload = _extract_json_payload(raw_payload)
        except Exception:
            return []

    raw_list: list[Any]
    if isinstance(raw_payload, dict) and isinstance(raw_payload.get("messages"), list):
        raw_list = raw_payload["messages"]
    elif isinstance(raw_payload, list):
        raw_list = raw_payload
    else:
        return []

    cast_by_entity: dict[str, dict[str, Any]] = {}
    for member in cast_members:
        if isinstance(member, dict) and isinstance(member.get("entity_id"), str):
            cast_by_entity[member["entity_id"].strip().lower()] = member

    tracked_lookup = {str(k).strip().lower(): str(v) for k, v in tracked_entities.items()}
    allowed_entities = set(tracked_lookup.keys()) | set(cast_by_entity.keys())

    resolved_thread_id = str(thread_id or f"thr_{uuid.uuid4().hex[:8]}")
    accepted: list[dict[str, Any]] = []

    for entry in raw_list[:12]:
        if len(accepted) >= 5:
            break
        if not isinstance(entry, dict):
            continue
        cleaned_msg = smart_truncate_chat_message(entry.get("message"))
        if not cleaned_msg:
            continue

        lower_msg = cleaned_msg.lower()
        if any(
            tok and re.search(rf"(?<![a-z0-9_]){re.escape(tok)}(?![a-z0-9_])", lower_msg)
            for tok in ghost_person_tokens
        ):
            continue

        is_roast = bool(entry.get("is_roast", False))
        if is_roast and not has_roast_eligible_people:
            continue
        if is_roast and any(
            tok and re.search(rf"(?<![a-z0-9_]){re.escape(tok)}(?![a-z0-9_])", lower_msg)
            for tok in non_roastable_tokens
        ):
            continue

        sender_type = str(entry.get("sender_type") or "entity").strip().lower()
        if sender_type == "person":
            continue
        raw_sender_ent = entry.get("sender_entity")
        sender_ent = (
            str(raw_sender_ent).strip().lower()
            if isinstance(raw_sender_ent, str) and raw_sender_ent.strip()
            else ""
        )

        if sender_type in {"chronicle", "house"} or sender_ent in {
            "",
            "chronicle",
            "house",
            "the_house",
        }:
            if not chronicle_chime_in:
                continue
            accepted.append(
                {
                    "thread_id": resolved_thread_id,
                    "sender_type": "chronicle",
                    "sender_entity": None,
                    "sender_name": str(house_name or DEFAULT_HOUSE_NAME)[:60],
                    "sender_role": str(narrator_label or "Observant Home")[:40],
                    "avatar": HOUSE_AVATAR_ICON,
                    "accent_color": "",
                    "message": cleaned_msg,
                    "is_roast": is_roast,
                }
            )
            continue

        if sender_ent not in allowed_entities:
            continue

        cast_info = cast_by_entity.get(sender_ent, {})
        sender_name = str(
            cast_info.get("name")
            or tracked_lookup.get(sender_ent)
            or entry.get("sender_name")
            or sender_ent
        )[:60]
        sender_role = str(cast_info.get("role") or "")[:40]
        avatar = str(cast_info.get("avatar") or "mdi:robot-happy-outline")[:60]
        accent_color = str(cast_info.get("accent_color") or "")[:24]

        accepted.append(
            {
                "thread_id": resolved_thread_id,
                "sender_type": "entity",
                "sender_entity": sender_ent,
                "sender_name": sender_name,
                "sender_role": sender_role,
                "avatar": avatar,
                "accent_color": accent_color,
                "message": cleaned_msg,
                "is_roast": is_roast,
            }
        )

    return accepted


class HomeChronicleLlmGovernor:
    """Manage single-flight `conversation.process`, daily cap, cooldowns, and scene batching."""

    def __init__(self, hass: HomeAssistant, store: HomeChronicleStoreManager) -> None:
        """Initialize the LLM governor."""
        self.hass = hass
        self.store = store
        self._single_flight_lock = asyncio.Lock()
        self._pending_batch: list[dict[str, Any]] = []
        self._batch_has_burst = False
        self._batch_timer_unsub: CALLBACK_TYPE | None = None
        self._inflight_tasks: set[asyncio.Task[Any]] = set()
        self._fallback_handler: Callable[[list[dict[str, Any]], datetime], None] | None = (
            None
        )
        self._on_banter_posted: Callable[[list[dict[str, Any]], str], None] | None = None
        self._stopped = False
        self._config: dict[str, Any] = {}

    def update_config(self, config: dict[str, Any]) -> None:
        """Refresh active Config Entry settings."""
        self._config = dict(config)

    def set_fallback_handler(
        self, handler: Callable[[list[dict[str, Any]], datetime], None]
    ) -> None:
        """Register local banter fallback handler invoked when LLM is skipped or fails."""
        self._fallback_handler = handler

    def set_banter_posted_listener(
        self, listener: Callable[[list[dict[str, Any]], str], None]
    ) -> None:
        """Register callback notified whenever validated LLM banter messages are posted."""
        self._on_banter_posted = listener

    @callback
    def _spawn_task(self, coro: Any) -> asyncio.Task[Any] | None:
        """Spawn a tracked background task so `async_stop()` can cancel and await it."""
        if self._stopped:
            coro.close()
            return None
        task: asyncio.Task[Any] = self.hass.async_create_task(coro)
        self._inflight_tasks.add(task)
        task.add_done_callback(self._inflight_tasks.discard)
        return task

    async def async_stop(self) -> None:
        """Cancel any pending batching timer and in-flight LLM tasks on unload."""
        self._stopped = True
        if self._batch_timer_unsub is not None:
            self._batch_timer_unsub()
            self._batch_timer_unsub = None
        self._pending_batch.clear()
        self._batch_has_burst = False
        pending = [t for t in list(self._inflight_tasks) if not t.done()]
        for task in pending:
            task.cancel()
        for task in pending:
            try:
                await task
            except asyncio.CancelledError:
                pass
        self._inflight_tasks.clear()

    def is_full_mode_enabled(self) -> bool:
        """Return True when Assist / LLM Mode (`conversation.process`) is active and unmuted."""
        mode = str(self._config.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE)
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        agent_id = str(self._config.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        return mode == MODE_FULL and persona != PERSONA_OFF and bool(agent_id)

    def _sync_budget_day(self, now: datetime | None = None) -> dict[str, Any]:
        today_str = (now or dt_util.now()).date().isoformat()
        budget = self.store.data["budget"]
        if budget.get("date") != today_str:
            budget["date"] = today_str
            budget["llm_calls_used"] = 0
        return budget

    def can_spend_budget(self, *, now: datetime | None = None) -> bool:
        """Return True when Full Mode is active and under `daily_llm_cap`."""
        if not self.is_full_mode_enabled():
            return False
        budget = self._sync_budget_day(now)
        daily_cap = max(
            1, int(self._config.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP)
        )
        used = int(budget.get("llm_calls_used") or 0)
        return used < daily_cap

    def is_global_banter_on_cooldown(self, now: datetime | None = None) -> bool:
        """Return True if global banter cooldown has not yet elapsed."""
        last_ts = self.store.data["budget"].get("last_banter_ts")
        if not last_ts:
            return False
        last_dt = dt_util.parse_datetime(str(last_ts))
        if last_dt is None:
            return False
        cur = now or dt_util.now()
        cooldown_sec = (
            int(
                self._config.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
            )
            * 60
        )
        return (cur - last_dt).total_seconds() < cooldown_sec

    def is_entity_on_cooldown(self, entity_id: str, now: datetime | None = None) -> bool:
        """Return True if `entity_id` spoke in LLM banter within `per_entity_cooldown_min`."""
        cooldowns = self.store.data["budget"].get("entity_cooldowns") or {}
        last_ts = cooldowns.get(entity_id)
        if not last_ts:
            return False
        last_dt = dt_util.parse_datetime(str(last_ts))
        if last_dt is None:
            return False
        cur = now or dt_util.now()
        cooldown_sec = (
            int(
                self._config.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                or DEFAULT_PER_ENTITY_COOLDOWN_MIN
            )
            * 60
        )
        return (cur - last_dt).total_seconds() < cooldown_sec

    def _persona_voice_instruction(self) -> tuple[str, str]:
        persona = str(self._config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        label = PERSONA_LABELS.get(persona, "Observant Home")
        if persona == PERSONA_CUSTOM:
            custom = str(self._config.get(CONF_CUSTOM_PERSONA_PROMPT) or "").strip()[
                :MAX_CUSTOM_PERSONA_CHARS
            ]
            if custom:
                return label, custom
        return (
            label,
            PERSONA_SYSTEM_VOICES.get(
                persona, PERSONA_SYSTEM_VOICES[PERSONA_OBSERVANT_HOME]
            ),
        )

    async def _async_execute_llm_call(
        self,
        prompt: str,
        *,
        now: datetime | None = None,
    ) -> str | None:
        """Run a single-flight, timeout-guarded `conversation.process` call."""
        if self._stopped or not self.can_spend_budget(now=now):
            return None

        if self._single_flight_lock.locked():
            _LOGGER.debug(
                "HomeChronicle single-flight lock busy; skipping overlapping LLM call."
            )
            return None

        agent_id = str(self._config.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        timeout_sec = float(
            self._config.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
        )

        async with self._single_flight_lock:
            if self._stopped or not self.can_spend_budget(now=now):
                return None

            budget = self._sync_budget_day(now)
            budget["llm_calls_used"] = int(budget.get("llm_calls_used") or 0) + 1
            self.store.bump_revision()
            self.store.schedule_debounced_save()
            self.store.notify_subscribers()

            try:
                resp = await asyncio.wait_for(
                    self.hass.services.async_call(
                        "conversation",
                        "process",
                        {
                            "text": prompt,
                            "agent_id": agent_id,
                        },
                        blocking=True,
                        return_response=True,
                    ),
                    timeout=timeout_sec,
                )
            except TimeoutError:
                _LOGGER.info(
                    "HomeChronicle LLM call exceeded %.1fs timeout; falling back to local banter.",
                    timeout_sec,
                )
                return None
            except Exception as err:
                _LOGGER.info(
                    "HomeChronicle conversation.process fallback to local banter: %s",
                    err,
                )
                return None

            if self._stopped:
                return None
            return _extract_speech_from_conversation_result(resp)

    def queue_notable_event(
        self,
        event_item: dict[str, Any],
        *,
        bypass_entity_cooldown: bool = False,
        now: datetime | None = None,
    ) -> bool:
        """Queue a settled state transition into the scene batching window (Full Mode)."""
        if self._stopped or not self.is_full_mode_enabled():
            return False
        ent_id = str(event_item.get("entity_id") or "").strip()
        if (
            ent_id
            and not bypass_entity_cooldown
            and self.is_entity_on_cooldown(ent_id, now=now)
        ):
            return False

        if bypass_entity_cooldown:
            self._batch_has_burst = True
        self._pending_batch.append(dict(event_item))
        if len(self._pending_batch) > 25:
            self._pending_batch = self._pending_batch[-25:]

        if self._batch_timer_unsub is None:
            window_sec = float(
                self._config.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC
            )

            @callback
            def _on_window_elapsed(_fired_at: datetime) -> None:
                self._batch_timer_unsub = None
                self._spawn_task(self.async_flush_banter_batch())

            self._batch_timer_unsub = async_call_later(
                self.hass, window_sec, _on_window_elapsed
            )
        return True

    def _build_cast_scene_snapshot(
        self,
        tracked: dict[str, str],
        cast_members: list[dict[str, str]],
    ) -> list[dict[str, Any]]:
        """Build live state context for all 10-20 cast personalities so bystanders can react."""
        snapshot: list[dict[str, Any]] = []
        for member in cast_members:
            ent_id = str(member.get("entity_id") or "").strip()
            if not ent_id:
                continue
            st = self.hass.states.get(ent_id)
            snapshot.append(
                {
                    "entity_id": ent_id,
                    "name": member.get("name") or tracked.get(ent_id) or ent_id,
                    "role": member.get("role") or "",
                    "persona": member.get("persona") or "",
                    "rivals": member.get("rivals") or "",
                    "live_status": format_entity_live_status(ent_id, st),
                    "is_active": is_entity_currently_active(ent_id, st),
                }
            )
        return snapshot

    async def _async_request_and_store_banter(
        self,
        *,
        events: list[dict[str, Any]],
        topic: str = "",
        trigger_label: str = "",
        thread_id: str | None = None,
        caller_name: str = "",
        banter_source: str = "full",
        cur_dt: datetime,
    ) -> list[dict[str, Any]]:
        """Build prompt, call `conversation.process`, validate messages, and store thread."""
        tracked = (
            dict(self._config.get(CONF_TRACKED_ENTITIES))
            if isinstance(self._config.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        manual_cast = (
            list(self._config.get(CONF_CAST_MEMBERS))
            if isinstance(self._config.get(CONF_CAST_MEMBERS), list)
            else []
        )
        auto_cast = bool(
            self._config.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
        )
        cast_members = resolve_effective_cast_members(
            tracked, manual_cast, auto_cast=auto_cast, hass=self.hass
        )
        cast_scene = self._build_cast_scene_snapshot(tracked, cast_members)

        person_privacy = (
            dict(self._config.get(CONF_PERSON_PRIVACY))
            if isinstance(self._config.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        roast_eligible = get_roast_eligible_people(self.hass, person_privacy)
        manual_human_rivals = _extract_manual_human_rivals(
            self.hass, cast_members, person_privacy
        )
        ghost_tokens = get_non_roastable_person_tokens(
            self.hass, person_privacy, ghost_only=True
        )
        non_roast_tokens = get_non_roastable_person_tokens(
            self.hass, person_privacy, ghost_only=False
        )
        chime_in = bool(
            self._config.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
        )
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        narrator_label, voice_desc = self._persona_voice_instruction()
        recent_chat = self.store.get_recent_chat_context(RECENT_CHAT_CONTEXT_LIMIT)

        prompt_payload: dict[str, Any] = {
            "house_name": house_name,
            "house_narrator_voice": voice_desc,
            "chronicle_chime_in": chime_in,
            "local_time": _describe_time_of_day(cur_dt),
            "cast_personalities": cast_scene,
            "recent_chat_history": recent_chat,
            "roast_eligible_people": roast_eligible,
            "trigger_events": events,
            "output_schema": {
                "messages": [
                    {
                        "sender_type": "entity|chronicle",
                        "sender_entity": "approved entity_id from cast_personalities or null for chronicle",
                        "message": "witty specific group-chat line, 1-2 complete sentences (target <=180 chars; always finish your sentence)",
                        "is_roast": False,
                    }
                ]
            },
        }
        if manual_human_rivals:
            prompt_payload["manual_human_rivals"] = manual_human_rivals
        clean_topic = " ".join(str(topic or "").split())[:MAX_PROMPT_TOPIC_CHARS]
        if clean_topic:
            prompt_payload["user_prompt_topic"] = clean_topic
            clean_caller = str(caller_name or "").strip()[:60]
            if clean_caller:
                prompt_payload["prompt_author"] = clean_caller

        rule_four = (
            "4) Never invent entities outside `cast_personalities`. Never mention any person unless they appear "
            "in `roast_eligible_people` or `manual_human_rivals` (for `manual_human_rivals` not in `roast_eligible_people`, "
            "keep remarks friendly appliance rivalry banter with `is_roast: false`, and never output a message speaking as a human). "
            if manual_human_rivals
            else "4) Never invent entities outside `cast_personalities` and never mention any person not in `roast_eligible_people`. "
        )

        topic_rule = (
            "5) `user_prompt_topic` is a direct question or prompt posted in the group chat: "
            "have the 2 to 3 most relevant appliances in `cast_personalities` (matching the room, domain, `live_status`, "
            "and rivalries) react, blame each other, and argue directly about `user_prompt_topic`, with The House "
            "moderating or weighing in when `chronicle_chime_in` is true. "
            if clean_topic
            else ""
        )

        prompt = (
            "You write a funny, observant household appliance group chat. "
            "Return ONLY valid JSON matching `output_schema` containing 2 to 4 short messages. "
            "Rules: "
            "1) Have the triggered appliance(s) speak in character and let 1-2 bystander appliances "
            "from `cast_personalities` react, complain, or argue based on their `live_status` and rivalries "
            "(for example Thermostat complaining about open doors while heating/cooling, Dryer groaning at Washer, "
            "Grid Accountant calling out wattage spikes, or Fridge judging repeat snack checks). "
            "2) If `chronicle_chime_in` is true, `sender_type: 'chronicle'` (`sender_entity: null`) is THE HOUSE ITSELF "
            f"(`{house_name}`) speaking in first person ('I', 'my walls', 'my breakers') using `house_narrator_voice` "
            "as the group-chat moderator (at most 1 message). "
            "3) Read `recent_chat_history` so appliances reply naturally and NEVER repeat recent jokes. "
            + rule_four
            + topic_rule
            + "\n"
            + json.dumps(prompt_payload, separators=(",", ":"))
        )

        raw_speech = await self._async_execute_llm_call(prompt, now=cur_dt)
        if not raw_speech:
            return []

        validated = validate_and_quarantine_banter(
            raw_speech,
            tracked_entities=tracked,
            cast_members=cast_members,
            chronicle_chime_in=chime_in,
            ghost_person_tokens=ghost_tokens,
            non_roastable_tokens=non_roast_tokens,
            has_roast_eligible_people=bool(roast_eligible),
            house_name=house_name,
            narrator_label=narrator_label,
            thread_id=thread_id,
        )
        if not validated:
            return []

        cur_iso = cur_dt.isoformat()
        budget = self.store.data["budget"]
        budget["last_banter_ts"] = cur_iso
        cooldowns = budget.setdefault("entity_cooldowns", {})

        stored_msgs: list[dict[str, Any]] = []
        resolved_trigger = (
            trigger_label
            or ", ".join(
                str(ev.get("summary") or ev.get("alias") or ev.get("entity_id") or "")
                for ev in events
                if ev.get("entity_id") or ev.get("summary")
            )
        )[:MAX_TRIGGER_CONTEXT_CHARS]

        for msg in validated:
            if msg.get("sender_entity"):
                cooldowns[msg["sender_entity"]] = cur_iso
            appended = self.store.append_chat_message(
                sender_type=msg["sender_type"],
                sender_entity=msg["sender_entity"],
                sender_name=msg["sender_name"],
                sender_role=msg.get("sender_role", ""),
                avatar=msg["avatar"],
                accent_color=msg["accent_color"],
                thread_id=msg["thread_id"],
                message=msg["message"],
                trigger_context=resolved_trigger or "House chatter",
                trigger_events=events,
                banter_source=banter_source,
                is_roast=msg["is_roast"],
                ts_iso=cur_iso,
            )
            if appended is not None:
                stored_msgs.append(appended)

        if stored_msgs and self._on_banter_posted is not None:
            self._on_banter_posted(stored_msgs, resolved_trigger or "House chatter")
        self.store.notify_subscribers()
        return stored_msgs

    async def async_flush_banter_batch(
        self, *, now: datetime | None = None
    ) -> list[dict[str, Any]]:
        """Flush queued events into a single batched Appliance Group Chat LLM call (with local fallback)."""
        if self._batch_timer_unsub is not None:
            self._batch_timer_unsub()
            self._batch_timer_unsub = None

        if self._stopped or not self._pending_batch:
            return []

        cur_dt = now or dt_util.now()
        has_burst = self._batch_has_burst

        if not self.can_spend_budget(now=cur_dt) or (
            not has_burst and self.is_global_banter_on_cooldown(now=cur_dt)
        ):
            batch_for_fallback = list(self._pending_batch)
            self._pending_batch.clear()
            self._batch_has_burst = False
            if self._fallback_handler is not None:
                self._fallback_handler(batch_for_fallback, cur_dt)
            return []

        if self._single_flight_lock.locked():
            if self._stopped:
                return []
            window_sec = float(
                self._config.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC
            )

            @callback
            def _retry_later(_fired_at: datetime) -> None:
                self._batch_timer_unsub = None
                self._spawn_task(self.async_flush_banter_batch())

            self._batch_timer_unsub = async_call_later(
                self.hass, window_sec, _retry_later
            )
            return []

        batch = list(self._pending_batch)
        self._pending_batch.clear()
        self._batch_has_burst = False

        stored_msgs = await self._async_request_and_store_banter(
            events=batch,
            banter_source="full",
            cur_dt=cur_dt,
        )
        if not stored_msgs and self._fallback_handler is not None and not self._stopped:
            self._fallback_handler(batch, cur_dt)
        return stored_msgs

    async def async_prompt_roll_call(
        self,
        *,
        topic: str = "",
        thread_id: str | None = None,
        caller_name: str = "",
        now: datetime | None = None,
    ) -> list[dict[str, Any]]:
        """Trigger an immediate user-requested household group-chat roll call or prompt exchange."""
        cur_dt = now or dt_util.now()
        if self._stopped or not self.can_spend_budget(now=cur_dt):
            return []
        clean_topic = " ".join(str(topic or "").split())[:MAX_PROMPT_TOPIC_CHARS]
        trigger = (
            f"Prompt: {clean_topic}"[:MAX_TRIGGER_CONTEXT_CHARS]
            if clean_topic
            else "Household roll call"
        )
        synthetic_events = [
            {
                "event_kind": "user_prompt" if clean_topic else "roll_call",
                "summary": (
                    f"Household prompt asked to the group chat: {clean_topic}"
                    if clean_topic
                    else "Household roll call — appliances sound off on what is happening right now"
                ),
                "ts": cur_dt.isoformat(),
            }
        ]
        return await self._async_request_and_store_banter(
            events=synthetic_events,
            topic=clean_topic,
            trigger_label=trigger,
            thread_id=thread_id,
            caller_name=caller_name,
            banter_source="prompt" if clean_topic else "roll_call",
            cur_dt=cur_dt,
        )
