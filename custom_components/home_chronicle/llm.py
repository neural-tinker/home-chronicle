"""Single-flight `conversation.process` client, 4-layer governor, batching, and JSON quarantine."""

from __future__ import annotations

import asyncio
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
    GROUP_CHAT_MAX_MSG_CHARS,
    MAX_ACTIVE_LLM_QUESTS,
    MAX_CUSTOM_PERSONA_CHARS,
    MODE_FULL,
    PERSONA_CUSTOM,
    PERSONA_HOME_NARRATOR,
    PERSONA_LABELS,
    PERSONA_OFF,
    PERSONA_SYSTEM_VOICES,
    PRIMITIVE_DURATION_EXCEEDED,
    PRIORITY_RESERVE_RATIO,
    QUEST_XP_MAX,
    QUEST_XP_MIN,
    SUPPORTED_RULE_PRIMITIVES,
)
from .discovery import resolve_effective_cast_members
from .notifications import (
    get_non_roastable_person_tokens,
    get_roast_eligible_people,
)
from .storage import HomeChronicleStoreManager

_LOGGER = logging.getLogger(__name__)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE | re.MULTILINE)
_ENTITY_ID_RE = re.compile(r"\b([a-z][a-z0-9_]*\.[a-z0-9_]+)\b")
_ALLOWED_RARITIES = frozenset({"common", "uncommon", "rare", "epic", "legendary"})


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


def _collect_rule_entities(rule: dict[str, Any]) -> set[str]:
    """Collect any explicit `domain.object_id` entity IDs referenced inside a quest rule."""
    referenced: set[str] = set()
    for key in ("entity_id", "primary_entity", "secondary_entity"):
        val = rule.get(key)
        if isinstance(val, str) and val.strip():
            referenced.add(val.strip().lower())
    entities_list = rule.get("entities")
    if isinstance(entities_list, list):
        for item in entities_list:
            if isinstance(item, str) and item.strip():
                referenced.add(item.strip().lower())
    for val in rule.values():
        if isinstance(val, str):
            for match in _ENTITY_ID_RE.finditer(val.lower()):
                referenced.add(match.group(1))
    return referenced


def validate_and_quarantine_quests(
    raw_payload: Any,
    *,
    tracked_entities: dict[str, str],
    blocked_person_tokens: set[str],
    roast_eligible_ids: set[str] | None = None,
) -> list[dict[str, Any]]:
    """Validate LLM-generated quests, silently quarantining out-of-whitelist or unsafe items."""
    if isinstance(raw_payload, str):
        try:
            raw_payload = _extract_json_payload(raw_payload)
        except Exception:
            return []

    raw_list: list[Any]
    if isinstance(raw_payload, dict) and isinstance(raw_payload.get("quests"), list):
        raw_list = raw_payload["quests"]
    elif isinstance(raw_payload, list):
        raw_list = raw_payload
    else:
        return []

    whitelist = {str(eid).strip().lower() for eid in tracked_entities}
    allowed_people = {str(pid).strip().lower() for pid in (roast_eligible_ids or set())}
    valid_quests: list[dict[str, Any]] = []

    for item in raw_list:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        flavor = str(item.get("flavor") or item.get("description") or "").strip()
        how_to = str(item.get("how_to_complete") or item.get("objective") or "").strip()
        rule = item.get("rule")
        if not title or not isinstance(rule, dict):
            continue

        primitive = str(rule.get("primitive") or "").strip()
        if primitive not in SUPPORTED_RULE_PRIMITIVES:
            continue

        referenced_entities = _collect_rule_entities(rule)
        if not referenced_entities:
            has_domain = any(
                isinstance(rule.get(k), str) and rule.get(k)
                for k in ("domain", "primary_domain", "streak_id")
            )
            if not has_domain:
                continue

        quarantined = False
        for ent_id in referenced_entities:
            if ent_id.startswith("person."):
                if ent_id not in allowed_people:
                    quarantined = True
                    break
            elif ent_id not in whitelist:
                quarantined = True
                break
        if quarantined:
            continue

        combined_text = f"{title} {flavor} {how_to} {json.dumps(rule)}".lower()
        for token in blocked_person_tokens:
            if token and re.search(rf"(?<![a-z0-9_]){re.escape(token)}(?![a-z0-9_])", combined_text):
                quarantined = True
                break
        if quarantined:
            continue

        try:
            raw_xp = int(item.get("xp", 125))
        except (TypeError, ValueError):
            raw_xp = 125
        clamped_xp = max(QUEST_XP_MIN, min(QUEST_XP_MAX, raw_xp))

        rarity = str(item.get("rarity") or "uncommon").strip().lower()
        if rarity not in _ALLOWED_RARITIES:
            rarity = "uncommon"

        target = 1
        if primitive == PRIMITIVE_DURATION_EXCEEDED and rule.get("duration_sec") is not None:
            try:
                target = max(1, int(rule["duration_sec"]))
            except (TypeError, ValueError):
                target = 60
        else:
            for t_key in ("count", "target_days"):
                if rule.get(t_key) is not None:
                    try:
                        target = max(1, int(rule[t_key]))
                    except (TypeError, ValueError):
                        target = 1

        quest_entry: dict[str, Any] = {
            "id": str(item.get("id") or f"llm_{uuid.uuid4().hex[:8]}"),
            "source": "llm",
            "title": title[:80],
            "flavor": (flavor or title)[:220],
            "xp": clamped_xp,
            "rarity": rarity,
            "rule": dict(rule),
            "progress": {"current": 0, "target": target},
            "expires_at": item.get("expires_at"),
        }
        if how_to:
            quest_entry["how_to_complete"] = how_to[:220]
        valid_quests.append(quest_entry)
        if len(valid_quests) >= MAX_ACTIVE_LLM_QUESTS:
            break

    return valid_quests


def validate_and_quarantine_banter(
    raw_payload: Any,
    *,
    tracked_entities: dict[str, str],
    cast_members: list[dict[str, Any]],
    chronicle_chime_in: bool,
    ghost_person_tokens: set[str],
    non_roastable_tokens: set[str],
    has_roast_eligible_people: bool,
    narrator_label: str = "Home Narrator",
) -> list[dict[str, Any]]:
    """Validate batched Group Chat banter messages and drop hallucinated/unsafe entries."""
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

    thread_id = f"thr_{uuid.uuid4().hex[:8]}"
    accepted: list[dict[str, Any]] = []

    for entry in raw_list[:6]:
        if not isinstance(entry, dict):
            continue
        msg_text = str(entry.get("message") or "").strip()
        if not msg_text:
            continue

        lower_msg = msg_text.lower()
        if any(
            tok and re.search(rf"(?<![a-z0-9_]){re.escape(tok)}(?![a-z0-9_])", lower_msg)
            for tok in ghost_person_tokens
        ):
            continue

        is_roast = bool(entry.get("is_roast", False))
        if is_roast and not has_roast_eligible_people:
            continue
        if any(
            tok and re.search(rf"(?<![a-z0-9_]){re.escape(tok)}(?![a-z0-9_])", lower_msg)
            for tok in non_roastable_tokens
        ):
            if is_roast:
                continue

        sender_type = str(entry.get("sender_type") or "entity").strip().lower()
        raw_sender_ent = entry.get("sender_entity")
        sender_ent = (
            str(raw_sender_ent).strip().lower()
            if isinstance(raw_sender_ent, str) and raw_sender_ent.strip()
            else ""
        )

        if sender_type == "chronicle" or sender_ent in {"", "chronicle", "house"}:
            if not chronicle_chime_in:
                continue
            accepted.append(
                {
                    "thread_id": thread_id,
                    "sender_type": "chronicle",
                    "sender_entity": None,
                    "sender_name": narrator_label,
                    "avatar": "mdi:book-open-page-variant-outline",
                    "accent_color": "",
                    "message": msg_text[:GROUP_CHAT_MAX_MSG_CHARS],
                    "is_roast": is_roast,
                }
            )
            continue

        if sender_ent not in allowed_entities:
            continue

        cast_info = cast_by_entity.get(sender_ent, {})
        sender_name = str(
            cast_info.get("name")
            or entry.get("sender_name")
            or tracked_lookup.get(sender_ent)
            or sender_ent
        )[:60]
        avatar = str(cast_info.get("avatar") or "mdi:robot-happy-outline")[:60]
        accent_color = str(cast_info.get("accent_color") or "")[:24]

        accepted.append(
            {
                "thread_id": thread_id,
                "sender_type": "entity",
                "sender_entity": sender_ent,
                "sender_name": sender_name,
                "avatar": avatar,
                "accent_color": accent_color,
                "message": msg_text[:GROUP_CHAT_MAX_MSG_CHARS],
                "is_roast": is_roast,
            }
        )

    return accepted


class HomeChronicleLlmGovernor:
    """Manage single-flight `conversation.process`, 4-layer quotas, and 90s batching."""

    def __init__(self, hass: HomeAssistant, store: HomeChronicleStoreManager) -> None:
        """Initialize the LLM governor."""
        self.hass = hass
        self.store = store
        self._single_flight_lock = asyncio.Lock()
        self._pending_batch: list[dict[str, Any]] = []
        self._batch_timer_unsub: CALLBACK_TYPE | None = None
        self._inflight_tasks: set[asyncio.Task[Any]] = set()
        self._stopped = False
        self._config: dict[str, Any] = {}

    def update_config(self, config: dict[str, Any]) -> None:
        """Refresh active Config Entry settings."""
        self._config = dict(config)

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
        """Return True when Full Mode (`conversation.process`) is active and unmuted."""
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

    def can_spend_budget(self, *, priority: bool, now: datetime | None = None) -> bool:
        """Check daily cap and 80/20 priority reserve rules."""
        if not self.is_full_mode_enabled():
            return False
        budget = self._sync_budget_day(now)
        daily_cap = max(
            1, int(self._config.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP)
        )
        used = int(budget.get("llm_calls_used") or 0)
        if used >= daily_cap:
            return False
        reserve_threshold = int(daily_cap * PRIORITY_RESERVE_RATIO)
        if not priority and used >= reserve_threshold:
            return False
        return True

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
        """Return True if `entity_id` participated in banter within `per_entity_cooldown_min`."""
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
        label = PERSONA_LABELS.get(persona, "Home Narrator")
        if persona == PERSONA_CUSTOM:
            custom = str(self._config.get(CONF_CUSTOM_PERSONA_PROMPT) or "").strip()[
                :MAX_CUSTOM_PERSONA_CHARS
            ]
            if custom:
                return label, custom
        return (
            label,
            PERSONA_SYSTEM_VOICES.get(
                persona, PERSONA_SYSTEM_VOICES[PERSONA_HOME_NARRATOR]
            ),
        )

    async def _async_execute_llm_call(
        self,
        prompt: str,
        *,
        priority: bool,
        now: datetime | None = None,
    ) -> str | None:
        """Run a single-flight, timeout-guarded `conversation.process` call."""
        if self._stopped or not self.can_spend_budget(priority=priority, now=now):
            _LOGGER.debug(
                "HomeChronicle LLM call skipped (budget/reserve or Lite Mode, priority=%s).",
                priority,
            )
            return None

        if self._single_flight_lock.locked():
            _LOGGER.debug("HomeChronicle single-flight lock busy; skipping overlapping LLM call.")
            return None

        agent_id = str(self._config.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        timeout_sec = float(
            self._config.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
        )

        async with self._single_flight_lock:
            if self._stopped or not self.can_spend_budget(priority=priority, now=now):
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
                    "HomeChronicle LLM call exceeded %.1fs timeout; falling back to Path A.",
                    timeout_sec,
                )
                return None
            except Exception as err:
                _LOGGER.info(
                    "HomeChronicle conversation.process fallback to Path A: %s",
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
        now: datetime | None = None,
    ) -> bool:
        """Queue a notable state event into the 90-second batching window (Full Mode only)."""
        if self._stopped or not self.is_full_mode_enabled():
            return False
        ent_id = str(event_item.get("entity_id") or "").strip()
        if ent_id and self.is_entity_on_cooldown(ent_id, now=now):
            return False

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

    async def async_flush_banter_batch(
        self, *, now: datetime | None = None
    ) -> list[dict[str, Any]]:
        """Flush queued events into a single batched Appliance Group Chat LLM call."""
        if self._batch_timer_unsub is not None:
            self._batch_timer_unsub()
            self._batch_timer_unsub = None

        if self._stopped or not self._pending_batch:
            return []

        if not self.can_spend_budget(priority=False, now=now) or self.is_global_banter_on_cooldown(
            now=now
        ):
            self._pending_batch.clear()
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
            tracked, manual_cast, auto_cast=auto_cast
        )
        person_privacy = (
            dict(self._config.get(CONF_PERSON_PRIVACY))
            if isinstance(self._config.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        roast_eligible = get_roast_eligible_people(self.hass, person_privacy)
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

        prompt_payload = {
            "house_name": house_name,
            "narrator_voice": voice_desc,
            "chronicle_chime_in": chime_in,
            "tracked_entities": tracked,
            "cast_members": cast_members,
            "roast_eligible_people": roast_eligible,
            "batched_events": batch,
            "output_schema": {
                "messages": [
                    {
                        "sender_type": "entity|chronicle",
                        "sender_entity": "approved entity_id or null",
                        "message": "witty short message <=160 chars",
                        "is_roast": False,
                    }
                ]
            },
        }
        prompt = (
            "Return ONLY valid JSON matching `output_schema` for an Appliance Group Chat thread. "
            "Never reference entities outside `tracked_entities`/`cast_members` and never mention "
            "any person not listed in `roast_eligible_people`.\n"
            + json.dumps(prompt_payload, separators=(",", ":"))
        )

        raw_speech = await self._async_execute_llm_call(prompt, priority=False, now=now)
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
            narrator_label=narrator_label,
        )
        if not validated:
            return []

        cur_iso = (now or dt_util.now()).isoformat()
        budget = self.store.data["budget"]
        budget["last_banter_ts"] = cur_iso
        cooldowns = budget.setdefault("entity_cooldowns", {})

        stored_msgs: list[dict[str, Any]] = []
        trigger_summary = ", ".join(
            sorted({str(ev.get("entity_id") or "") for ev in batch if ev.get("entity_id")})
        )[:100]
        for msg in validated:
            if msg.get("sender_entity"):
                cooldowns[msg["sender_entity"]] = cur_iso
            appended = self.store.append_chat_message(
                sender_type=msg["sender_type"],
                sender_entity=msg["sender_entity"],
                sender_name=msg["sender_name"],
                avatar=msg["avatar"],
                accent_color=msg["accent_color"],
                thread_id=msg["thread_id"],
                message=msg["message"],
                trigger_context=trigger_summary or "batched_events",
                is_roast=msg["is_roast"],
                ts_iso=cur_iso,
            )
            if appended is not None:
                stored_msgs.append(appended)

        self.store.notify_subscribers()
        return stored_msgs

    async def async_generate_quests(
        self, *, now: datetime | None = None
    ) -> list[dict[str, Any]]:
        """Generate and quarantine bespoke LLM quests (consumes 1 priority LLM credit)."""
        if not self.is_full_mode_enabled():
            return []

        tracked = (
            dict(self._config.get(CONF_TRACKED_ENTITIES))
            if isinstance(self._config.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        if not tracked:
            return []

        person_privacy = (
            dict(self._config.get(CONF_PERSON_PRIVACY))
            if isinstance(self._config.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        roast_eligible = get_roast_eligible_people(self.hass, person_privacy)
        roast_ids = {item["entity_id"].lower() for item in roast_eligible}
        blocked_tokens = get_non_roastable_person_tokens(
            self.hass, person_privacy, ghost_only=False
        )
        _, voice_desc = self._persona_voice_instruction()

        prompt = (
            "Design up to 3 playful household RPG quests as strict JSON "
            '`{"quests": [{"title": "...", "flavor": "...", "how_to_complete": "clear 1-sentence instruction naming the device and action", "xp": 150, "rarity": "uncommon", "rule": {...}}]}` '
            f"using voice `{voice_desc}`, ONLY referencing entity IDs in "
            f"{json.dumps(tracked)} and ONLY rule primitives in "
            f"{json.dumps(sorted(SUPPORTED_RULE_PRIMITIVES))}. "
            f"roast_eligible_people={json.dumps(roast_eligible)}."
        )

        raw_speech = await self._async_execute_llm_call(prompt, priority=True, now=now)
        if not raw_speech:
            return []

        validated = validate_and_quarantine_quests(
            raw_speech,
            tracked_entities=tracked,
            blocked_person_tokens=blocked_tokens,
            roast_eligible_ids=roast_ids,
        )
        if validated:
            self.store.replace_or_merge_llm_quests(validated)
            self.store.notify_subscribers()
        return validated

    async def async_generate_flavor_or_none(
        self,
        *,
        context_summary: str,
        now: datetime | None = None,
    ) -> str | None:
        """Optionally enrich an achievement unlock or recap in Full Mode (priority reserve)."""
        if not self.is_full_mode_enabled():
            return None
        _, voice_desc = self._persona_voice_instruction()
        house_name = str(self._config.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        prompt = (
            f"Write ONE concise sentence (<=160 chars) in voice `{voice_desc}` for `{house_name}`: "
            f"{context_summary}"
        )
        raw = await self._async_execute_llm_call(prompt, priority=True, now=now)
        if not raw:
            return None
        text = raw.strip().strip('"')
        return text[:GROUP_CHAT_MAX_MSG_CHARS] if text else None
