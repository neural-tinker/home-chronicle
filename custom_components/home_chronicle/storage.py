"""Persistent `.storage/home_chronicle` manager for Household Group Chat state."""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from contextlib import nullcontext, suppress
import copy
from datetime import datetime
from pathlib import Path
import re
import shutil
import time
from typing import Any
import uuid

from homeassistant.auth.models import User
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import STORAGE_DIR, Store
from homeassistant.util import dt as dt_util

from .const import (
    ACCESS_ADMINS_ONLY,
    ACCESS_EVERYONE,
    ACCESS_OFF,
    ACCESS_POLICIES,
    ACCESS_POLICY_KEYS,
    CARD_SLUG,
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
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_BATCH_WINDOW_SEC,
    DEFAULT_CHRONICLE_CHIME_IN,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
    DEFAULT_GLOBAL_SETTINGS,
    DEFAULT_HOUSE_NAME,
    DEFAULT_LLM_TIMEOUT_SEC,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    GROUP_CHAT_MAX_MSG_CHARS,
    GROUP_CHAT_RING_CAP,
    GROUP_CHAT_SOFT_MSG_CHARS,
    HOUSE_AVATAR_ICON,
    MAX_CARD_SETTINGS_ENTRIES,
    MAX_TRIGGER_CONTEXT_CHARS,
    MAX_TRIGGER_EVENTS_STORED,
    MEDIA_STORAGE_SUBDIR,
    PERSONA_LABELS,
    PRIVACY_GHOST,
    RECOMMENDED_MAX_CAST,
    RECOMMENDED_MIN_CAST,
    STATE_SAVE_DEBOUNCE_SEC,
    STORAGE_KEY,
    STORAGE_VERSION,
)
from .discovery import (
    async_discover_conversation_agents,
    async_discover_tracked_entities,
    async_list_person_profiles,
    async_list_selectable_entities,
    format_entity_live_status,
    is_disallowed_cast_entity,
    is_entity_currently_active,
    resolve_effective_cast_members,
    resolve_entity_icon,
    resolve_user_person_identity,
    sanitize_person_avatar_image,
)
from .notifications import is_quiet_hours_active

SAFE_ID_RE = re.compile(r"[^a-zA-Z0-9_:-]+")
_SENTENCE_END_RE = re.compile(r'([.!?…]+)(["\'”’)\]]*)(?=\s|$)')
_ABBREV_PREFIXES: frozenset[str] = frozenset(
    {
        "mr",
        "mrs",
        "ms",
        "dr",
        "prof",
        "sr",
        "jr",
        "st",
        "vs",
        "etc",
        "e.g",
        "i.e",
        "a.m",
        "p.m",
        "approx",
        "est",
        "min",
        "max",
        "no",
    }
)


def smart_truncate_chat_message(
    raw_text: Any,
    *,
    soft_limit: int = GROUP_CHAT_SOFT_MSG_CHARS,
    hard_limit: int = GROUP_CHAT_MAX_MSG_CHARS,
) -> str:
    """Preserve complete sentences up to `hard_limit`, truncating overflow at the last full sentence or word boundary."""
    cleaned = " ".join(str(raw_text or "").split())
    if not cleaned or len(cleaned) <= hard_limit:
        return cleaned

    min_sentence_len = min(60, max(24, soft_limit // 2))
    window = cleaned[: hard_limit + 1]
    best_end = 0

    for match in _SENTENCE_END_RE.finditer(window):
        punct = match.group(1)
        end_pos = match.end()
        if end_pos > hard_limit or end_pos < min_sentence_len:
            continue
        if punct == ".":
            prefix = window[: match.start()].rstrip()
            last_token = re.split(r"[\s(\[{]+", prefix)[-1] if prefix else ""
            token_clean = last_token.strip("\"'“”‘’").lower()
            if token_clean in _ABBREV_PREFIXES:
                continue
            if len(last_token) == 1 and last_token.isalpha() and last_token.isupper():
                continue
        best_end = end_pos

    if best_end >= min_sentence_len:
        return window[:best_end].strip()

    budget = max(16, hard_limit - 1)
    prefix_slice = cleaned[:budget]
    for sep in ("; ", " — ", ", "):
        sep_idx = prefix_slice.rfind(sep)
        if sep_idx >= min(100, budget // 2):
            return prefix_slice[:sep_idx].rstrip(" ,;:-") + "…"

    space_idx = prefix_slice.rfind(" ")
    if space_idx >= min(40, budget // 2):
        return prefix_slice[:space_idx].rstrip(" ,;:-") + "…"

    return prefix_slice.rstrip(" ,;:-") + "…"


def sanitize_trigger_events(raw_events: Any) -> list[dict[str, Any]]:
    """Normalize bounded structured `trigger_events` records for the Trigger Event Details modal."""
    if not isinstance(raw_events, list):
        return []
    out: list[dict[str, Any]] = []
    for raw in raw_events[:MAX_TRIGGER_EVENTS_STORED]:
        if not isinstance(raw, dict):
            continue
        entity_id = str(raw.get("entity_id") or "").strip()[:120]
        summary = " ".join(str(raw.get("summary") or "").split())[:200]
        alias = str(raw.get("alias") or "").strip()[:80]
        if not (entity_id or summary or alias):
            continue
        watts_val = raw.get("watts")
        watts_clean = (
            int(round(float(watts_val)))
            if isinstance(watts_val, (int, float)) and not isinstance(watts_val, bool)
            else None
        )
        burst_val = raw.get("burst_count")
        burst_clean = (
            max(1, int(burst_val))
            if isinstance(burst_val, (int, float)) and not isinstance(burst_val, bool)
            else 1
        )
        from_raw = raw.get("from_state")
        to_raw = raw.get("to_state")
        out.append(
            {
                "entity_id": entity_id,
                "alias": alias,
                "domain": str(raw.get("domain") or "").strip()[:32],
                "device_class": str(raw.get("device_class") or "").strip()[:32],
                "from_state": (
                    str(from_raw).strip()[:64] if from_raw is not None else ""
                ),
                "to_state": str(to_raw).strip()[:64] if to_raw is not None else "",
                "event_kind": str(raw.get("event_kind") or "").strip()[:32],
                "watts": watts_clean,
                "setpoint": str(raw.get("setpoint") or "").strip()[:24],
                "burst_count": burst_clean,
                "summary": summary,
                "ts": str(raw.get("ts") or "").strip()[:40],
            }
        )
    return out


def _now_ms() -> int:
    return int(time.time() * 1000)


def _sanitize_slot_id(raw: Any, fallback: str = "default") -> str:
    cleaned = SAFE_ID_RE.sub("_", str(raw or "").strip())[:80]
    return cleaned if cleaned else fallback


def _normalize_access_policy(raw: Any, default: str) -> str:
    val = str(raw or "").strip().lower()
    return val if val in ACCESS_POLICIES else default


def _is_policy_allowed(
    policy: str, *, is_admin: bool, admin_control_only: bool = False
) -> bool:
    """Return True if the caller satisfies the active `"off" | "admins_only" | "everyone"` policy."""
    if policy == ACCESS_OFF:
        return False
    if policy == ACCESS_ADMINS_ONLY:
        return bool(is_admin)
    if policy == ACCESS_EVERYONE:
        return True if is_admin else not admin_control_only
    return False


def _normalize_card_settings_map(raw_map: Any) -> dict[str, dict[str, Any]]:
    """Normalize bounded `card_settings` entries keyed by `<card_type>:<card_id>`."""
    if not isinstance(raw_map, dict):
        return {}
    normalized: dict[str, dict[str, Any]] = {}
    for raw_key, entry in raw_map.items():
        if not isinstance(entry, dict):
            continue
        card_type = _sanitize_slot_id(entry.get("card_type") or CARD_SLUG, CARD_SLUG)
        card_id = _sanitize_slot_id(
            entry.get("card_id")
            or (str(raw_key).split(":", 1)[1] if ":" in str(raw_key) else raw_key)
        )
        slot_key = f"{card_type}:{card_id}"
        settings = entry.get("settings")
        base_cfg = entry.get("base_config")
        normalized[slot_key] = {
            "card_type": card_type,
            "card_id": card_id,
            "updated_at": int(entry.get("updated_at") or _now_ms()),
            "settings": dict(settings) if isinstance(settings, dict) else {},
            "base_config": dict(base_cfg) if isinstance(base_cfg, dict) else {},
        }
    if len(normalized) > MAX_CARD_SETTINGS_ENTRIES:
        keep = set(
            sorted(
                normalized.keys(),
                key=lambda k: int(normalized[k].get("updated_at") or 0),
                reverse=True,
            )[:MAX_CARD_SETTINGS_ENTRIES]
        )
        normalized = {k: v for k, v in normalized.items() if k in keep}
    return normalized


def _build_initial_welcome_chat(
    now_iso: str,
    house_name: str = DEFAULT_HOUSE_NAME,
    persona_label: str = "Observant Home",
) -> list[dict[str, Any]]:
    return [
        {
            "id": "welcome_chronicle",
            "thread_id": "thread_boot",
            "ts": now_iso,
            "sender_type": "chronicle",
            "sender_entity": None,
            "sender_name": house_name,
            "sender_role": persona_label,
            "avatar": HOUSE_AVATAR_ICON,
            "accent_color": "",
            "message": (
                "My group chat is open. As appliances cycle on, doors open, and thermostats "
                "push back, their banter will stream right here — or tap the chat-plus icon "
                "anytime for a live roll call."
            ),
            "trigger_context": "House online",
            "is_roast": False,
            "dismissed": False,
        }
    ]


def _remove_storage_paths_sync(paths: list[Path], media_dir: Path) -> None:
    """Remove all integration `.storage/home_chronicle*` files and media dir synchronously."""
    for path in paths:
        path.unlink(missing_ok=True)
    if media_dir.exists():
        shutil.rmtree(media_dir, ignore_errors=True)


async def async_remove_all_storage(hass: HomeAssistant) -> None:
    """Completely remove `.storage/home_chronicle*` and `.storage/home_chronicle_media/`."""
    store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
    with suppress(Exception):
        await store.async_remove()

    json_paths = [
        Path(hass.config.path(STORAGE_DIR, STORAGE_KEY)),
        Path(hass.config.path(STORAGE_DIR, f"{STORAGE_KEY}.state")),
    ]
    media_dir = Path(hass.config.path(STORAGE_DIR, MEDIA_STORAGE_SUBDIR))
    await hass.async_add_executor_job(_remove_storage_paths_sync, json_paths, media_dir)


class HomeChronicleStoreManager:
    """Manage `.storage/home_chronicle` for real-time household group chat and card settings."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialize store, locks, debounced writer, and pub/sub listeners."""
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._lock = asyncio.Lock()
        self._mutate_lock = asyncio.Lock()
        self._loaded = False
        self._unloaded = False
        self._dirty = False
        self._debounce_unsub: CALLBACK_TYPE | None = None
        self._save_tasks: set[asyncio.Task[Any]] = set()
        self._listeners: set[Callable[[], None]] = set()
        self._processed_ops: deque[str] = deque(maxlen=256)
        self._inflight_op_locks: dict[str, asyncio.Lock] = {}
        self._inflight_op_waiters: dict[str, int] = {}
        self._runtime_config: dict[str, Any] = {}
        self._action_handlers: dict[str, Callable[..., Any]] = {}
        self._setup_discovery_cache_key: tuple[Any, ...] | None = None
        self._setup_discovery_cache_val: (
            tuple[list[dict[str, Any]], dict[str, str], list[dict[str, Any]]] | None
        ) = None

        now_local = dt_util.now()
        today_str = now_local.date().isoformat()
        now_iso = now_local.isoformat()

        self._data: dict[str, Any] = {
            "schema_version": STORAGE_VERSION,
            "revision": 1,
            "global_settings": dict(DEFAULT_GLOBAL_SETTINGS),
            "card_settings": {},
            "house": {
                "last_midnight_rollover": today_str,
            },
            "budget": {
                "date": today_str,
                "llm_calls_used": 0,
                "last_banter_ts": None,
                "entity_cooldowns": {},
                "local_quip_cooldowns": {},
            },
            "group_chat": _build_initial_welcome_chat(now_iso),
            "last_cleared_chat": [],
            "processed_ops": [],
        }

    def set_runtime_config(self, cfg: dict[str, Any]) -> None:
        """Update active Config Entry merged data + options view."""
        self._runtime_config = dict(cfg)
        self._setup_discovery_cache_key = None
        self._setup_discovery_cache_val = None

    def register_action_handler(self, name: str, handler: Callable[..., Any]) -> None:
        """Register an async runtime handler for WS mutations."""
        self._action_handlers[name] = handler

    @property
    def data(self) -> dict[str, Any]:
        """Return internal mutable state dictionary."""
        return self._data

    async def async_load(self) -> None:
        """Load group-chat state once from `.storage/home_chronicle`."""
        if self._loaded:
            return
        async with self._lock:
            if self._loaded:
                return
            now_local = dt_util.now()
            today_str = now_local.date().isoformat()
            now_iso = now_local.isoformat()

            stored = await self._store.async_load()
            if isinstance(stored, dict):
                g_settings = dict(DEFAULT_GLOBAL_SETTINGS)
                if isinstance(stored.get("global_settings"), dict):
                    g_settings.update(stored["global_settings"])
                for p_key in ACCESS_POLICY_KEYS:
                    g_settings[p_key] = _normalize_access_policy(
                        g_settings.get(p_key),
                        DEFAULT_GLOBAL_SETTINGS[p_key],
                    )
                g_settings["access_policies_configured"] = bool(
                    g_settings.get("access_policies_configured", False)
                )

                house_raw = (
                    stored.get("house") if isinstance(stored.get("house"), dict) else {}
                )
                house = {
                    "last_midnight_rollover": str(
                        house_raw.get("last_midnight_rollover") or today_str
                    ),
                }

                budget_raw = (
                    stored.get("budget") if isinstance(stored.get("budget"), dict) else {}
                )
                ent_cd = budget_raw.get("entity_cooldowns")
                local_cd = budget_raw.get("local_quip_cooldowns")
                budget = {
                    "date": str(budget_raw.get("date") or today_str),
                    "llm_calls_used": max(0, int(budget_raw.get("llm_calls_used") or 0)),
                    "last_banter_ts": budget_raw.get("last_banter_ts"),
                    "entity_cooldowns": (
                        {str(k): str(v) for k, v in ent_cd.items()}
                        if isinstance(ent_cd, dict)
                        else {}
                    ),
                    "local_quip_cooldowns": (
                        {
                            str(k): float(v)
                            for k, v in local_cd.items()
                            if isinstance(v, (int, float))
                        }
                        if isinstance(local_cd, dict)
                        else {}
                    ),
                }

                chat_raw = [
                    dict(m)
                    for m in (stored.get("group_chat") or [])
                    if isinstance(m, dict) and m.get("id")
                ][-GROUP_CHAT_RING_CAP:]
                if not chat_raw:
                    chat_raw = _build_initial_welcome_chat(now_iso)

                last_cleared_raw = [
                    dict(m)
                    for m in (stored.get("last_cleared_chat") or [])
                    if isinstance(m, dict) and m.get("id")
                ][-GROUP_CHAT_RING_CAP:]

                ops = [
                    str(op)
                    for op in (stored.get("processed_ops") or [])
                    if isinstance(op, str)
                ][-256:]
                self._processed_ops = deque(ops, maxlen=256)

                self._data = {
                    "schema_version": STORAGE_VERSION,
                    "revision": int(stored.get("revision") or 1),
                    "global_settings": g_settings,
                    "card_settings": _normalize_card_settings_map(
                        stored.get("card_settings")
                    ),
                    "house": house,
                    "budget": budget,
                    "group_chat": chat_raw,
                    "last_cleared_chat": last_cleared_raw,
                    "processed_ops": list(self._processed_ops),
                }

            self._loaded = True

    def schedule_debounced_save(self) -> None:
        """Schedule a ~5-minute debounced disk write of `home_chronicle` state."""
        if self._unloaded:
            return
        self._dirty = True
        if self._debounce_unsub is not None:
            return

        @callback
        def _flush_callback(_now: datetime) -> None:
            self._debounce_unsub = None
            if self._unloaded:
                return
            task: asyncio.Task[Any] = self.hass.async_create_task(self.async_save_now())
            self._save_tasks.add(task)
            task.add_done_callback(self._save_tasks.discard)

        self._debounce_unsub = async_call_later(
            self.hass, STATE_SAVE_DEBOUNCE_SEC, _flush_callback
        )

    async def async_save_now(self) -> None:
        """Persist `home_chronicle` state immediately under `self._lock`."""
        if self._unloaded:
            return
        if self._debounce_unsub is not None:
            self._debounce_unsub()
            self._debounce_unsub = None
        async with self._lock:
            if self._unloaded:
                return
            self._data["processed_ops"] = list(self._processed_ops)
            await self._store.async_save(self._data)
            self._dirty = False

    async def async_unload(self) -> None:
        """Cancel debounced save timer, flush pending dirty state, and freeze post-unload writes."""
        if self._debounce_unsub is not None:
            self._debounce_unsub()
            self._debounce_unsub = None
        pending = [t for t in list(self._save_tasks) if not t.done()]
        for task in pending:
            task.cancel()
        for task in pending:
            with suppress(asyncio.CancelledError):
                await task
        self._save_tasks.clear()
        if self._dirty and self._loaded and not self._unloaded:
            await self.async_save_now()
        self._unloaded = True
        self._listeners.clear()

    @callback
    def async_subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Subscribe a WebSocket or entity listener and return an unsubscribe callback."""
        self._listeners.add(listener)

        @callback
        def _unsub() -> None:
            self._listeners.discard(listener)

        return _unsub

    @callback
    def notify_subscribers(self) -> None:
        """Broadcast state updates to all subscribed entities and WebSocket clients."""
        if self._unloaded:
            return
        for listener in list(self._listeners):
            listener()

    def bump_revision(self) -> int:
        """Increment state revision counter."""
        self._data["revision"] = int(self._data.get("revision") or 1) + 1
        return int(self._data["revision"])

    def append_chat_message(
        self,
        *,
        sender_type: str,
        message: str,
        sender_name: str,
        sender_role: str = "",
        sender_entity: str | None = None,
        avatar: str = HOUSE_AVATAR_ICON,
        avatar_image: str = "",
        accent_color: str = "",
        thread_id: str | None = None,
        trigger_context: str = "",
        trigger_events: list[dict[str, Any]] | None = None,
        banter_source: str = "",
        is_roast: bool = False,
        ts_iso: str | None = None,
    ) -> dict[str, Any] | None:
        """Append a message to the `group_chat` ring buffer."""
        cleaned_msg = smart_truncate_chat_message(message)
        if not cleaned_msg:
            return None

        normalized_type = (
            sender_type
            if sender_type in {"entity", "chronicle", "person"}
            else "chronicle"
        )
        entry = {
            "id": f"msg_{uuid.uuid4().hex[:10]}",
            "thread_id": str(thread_id or f"thr_{uuid.uuid4().hex[:8]}"),
            "ts": ts_iso or dt_util.now().isoformat(),
            "sender_type": normalized_type,
            "sender_entity": sender_entity,
            "sender_name": str(sender_name or DEFAULT_HOUSE_NAME)[:60],
            "sender_role": str(sender_role or "")[:40],
            "avatar": str(avatar or "mdi:message-text-outline")[:60],
            "avatar_image": sanitize_person_avatar_image(avatar_image),
            "accent_color": str(accent_color or "")[:24],
            "message": cleaned_msg,
            "trigger_context": str(trigger_context or "")[:MAX_TRIGGER_CONTEXT_CHARS],
            "trigger_events": sanitize_trigger_events(trigger_events),
            "banter_source": str(banter_source or "").strip()[:24],
            "is_roast": bool(is_roast),
            "dismissed": False,
        }
        ring: list[dict[str, Any]] = self._data.setdefault("group_chat", [])
        ring.append(entry)
        if len(ring) > GROUP_CHAT_RING_CAP:
            del ring[: len(ring) - GROUP_CHAT_RING_CAP]
        self.bump_revision()
        self.schedule_debounced_save()
        return entry

    def dismiss_chat_message(self, message_id: str, *, persist: bool = True) -> bool:
        """Mark a Group Chat message as `dismissed: True`."""
        target = str(message_id or "").strip()
        if not target:
            return False
        for msg in self._data.get("group_chat", []):
            if str(msg.get("id")) == target:
                msg["dismissed"] = True
                if persist:
                    self.bump_revision()
                    self.schedule_debounced_save()
                return True
        return False

    def restore_chat_message(self, message_id: str, *, persist: bool = True) -> bool:
        """Mark a hidden Group Chat message as `dismissed: False`."""
        target = str(message_id or "").strip()
        if not target:
            return False
        for msg in self._data.get("group_chat", []):
            if str(msg.get("id")) == target and msg.get("dismissed", False):
                msg["dismissed"] = False
                if persist:
                    self.bump_revision()
                    self.schedule_debounced_save()
                return True
        return False

    def restore_all_chat_messages(self, *, persist: bool = True) -> int:
        """Unhide every hidden Group Chat message in the ring buffer."""
        restored = 0
        for msg in self._data.get("group_chat", []):
            if msg.get("dismissed", False):
                msg["dismissed"] = False
                restored += 1
        if restored > 0 and persist:
            self.bump_revision()
            self.schedule_debounced_save()
        return restored

    def clear_chat_messages(self, *, persist: bool = True) -> int:
        """Snapshot existing messages for Undo, clear the feed, and post a fresh opening line."""
        existing = [
            copy.deepcopy(m)
            for m in self._data.get("group_chat", [])
            if isinstance(m, dict) and m.get("id")
        ]
        cleared_count = len(existing)
        self._data["last_cleared_chat"] = existing[-GROUP_CHAT_RING_CAP:]
        cfg = self._runtime_config
        house_name = str(cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona = str(cfg.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        persona_lbl = PERSONA_LABELS.get(persona, "Observant Home")
        self._data["group_chat"] = _build_initial_welcome_chat(
            dt_util.now().isoformat(),
            house_name=house_name,
            persona_label=persona_lbl,
        )
        if persist:
            self.bump_revision()
            self.schedule_debounced_save()
        return cleared_count

    def undo_clear_chat_messages(self, *, persist: bool = True) -> int:
        """Restore the most recently cleared `group_chat` snapshot while preserving newer post-clear messages."""
        snapshot = [
            copy.deepcopy(m)
            for m in (self._data.get("last_cleared_chat") or [])
            if isinstance(m, dict) and m.get("id")
        ]
        if not snapshot:
            return 0
        snapshot_ids = {str(m.get("id")) for m in snapshot}
        post_clear_msgs = [
            copy.deepcopy(m)
            for m in self._data.get("group_chat", [])
            if isinstance(m, dict)
            and m.get("id")
            and str(m.get("id")) != "welcome_chronicle"
            and str(m.get("id")) not in snapshot_ids
        ]
        self._data["group_chat"] = (snapshot + post_clear_msgs)[-GROUP_CHAT_RING_CAP:]
        self._data["last_cleared_chat"] = []
        if persist:
            self.bump_revision()
            self.schedule_debounced_save()
        return len(snapshot)

    def get_recent_chat_context(self, limit: int = 8) -> list[dict[str, str]]:
        """Return the most recent non-dismissed messages for LLM conversation continuity (anonymizing `ghost` residents)."""
        raw_privacy = (
            self._runtime_config.get(CONF_PERSON_PRIVACY)
            if isinstance(self._runtime_config.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        ghost_ids: set[str] = {
            str(pid).strip().lower()
            for pid, tier in raw_privacy.items()
            if tier == PRIVACY_GHOST and str(pid).strip()
        }
        ghost_names: set[str] = set()
        for gid in ghost_ids:
            st = self.hass.states.get(gid)
            if st is not None:
                fn = str(st.attributes.get("friendly_name") or "").strip().lower()
                if fn:
                    ghost_names.add(fn)
            if "." in gid:
                obj_name = gid.split(".", 1)[-1].replace("_", " ").strip().lower()
                if obj_name:
                    ghost_names.add(obj_name)

        msgs = [
            m
            for m in self._data.get("group_chat", [])
            if isinstance(m, dict) and not m.get("dismissed", False) and m.get("message")
        ]
        recent = msgs[-max(1, int(limit)) :]
        context_out: list[dict[str, str]] = []
        for m in recent:
            s_type = str(m.get("sender_type") or "entity")
            s_ent = str(m.get("sender_entity") or "")
            s_name = str(m.get("sender_name") or DEFAULT_HOUSE_NAME)
            if s_type == "person" and (
                (s_ent and s_ent.strip().lower() in ghost_ids)
                or (s_name and s_name.strip().lower() in ghost_names)
            ):
                s_ent = ""
                s_name = "Household Member"
            context_out.append(
                {
                    "sender_type": s_type,
                    "sender_entity": s_ent,
                    "sender_name": s_name,
                    "message": str(m.get("message") or ""),
                }
            )
        return context_out

    def _enrich_cast_members_live(
        self, cast_list: list[dict[str, str]]
    ) -> list[dict[str, Any]]:
        """Attach live Home Assistant state, active flag, and assigned entity MDI icon to each cast member."""
        enriched: list[dict[str, Any]] = []
        for member in cast_list:
            ent_id = str(member.get("entity_id") or "").strip()
            st = self.hass.states.get(ent_id) if ent_id else None
            live_status = format_entity_live_status(ent_id, st)
            active = is_entity_currently_active(ent_id, st)
            assigned_icon = resolve_entity_icon(ent_id, st)
            custom_avatar = str(member.get("custom_avatar") or "").strip()
            avatar = (
                custom_avatar
                if custom_avatar.startswith("mdi:")
                else str(member.get("avatar") or "").strip()
            )
            if not custom_avatar.startswith("mdi:") and st is not None:
                avatar = assigned_icon
            elif not avatar.startswith("mdi:"):
                avatar = assigned_icon
            enriched.append(
                {
                    **member,
                    "avatar": avatar,
                    "assigned_icon": assigned_icon,
                    "state": str(st.state) if st is not None else "unknown",
                    "live_status": live_status,
                    "is_active": active,
                }
            )
        return enriched

    def get_state_for_user(
        self,
        user_id: str | None = None,
        *,
        is_admin: bool = False,
        caller_user: User | None = None,
        include_roasts: bool = True,
        quiet_hours_active: bool | None = None,
    ) -> dict[str, Any]:
        """Return a complete UI-ready snapshot of HomeChronicle Group Chat state."""
        cfg = self._runtime_config
        caller_identity = resolve_user_person_identity(
            self.hass, caller_user, fallback_user_id=user_id
        )
        raw_person_privacy = (
            cfg.get(CONF_PERSON_PRIVACY)
            if isinstance(cfg.get(CONF_PERSON_PRIVACY), dict)
            else None
        )
        all_persons = async_list_person_profiles(
            self.hass,
            raw_person_privacy,
            caller_person_id=caller_identity["person_entity_id"],
        )
        person_privacy_entries = (
            [copy.deepcopy(p) for p in all_persons]
            if is_admin
            else [copy.deepcopy(p) for p in all_persons if p.get("is_self")]
        )
        household_persons = (
            [
                copy.deepcopy(p)
                for p in all_persons
                if p.get("tier") != PRIVACY_GHOST
            ]
            if is_admin
            else []
        )

        now_dt = dt_util.now()
        resolved_quiet = (
            quiet_hours_active
            if quiet_hours_active is not None
            else is_quiet_hours_active(
                str(cfg.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START),
                str(cfg.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END),
                now=now_dt,
            )
        )
        daily_cap = int(cfg.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP)
        today_str = now_dt.date().isoformat()
        budget_date = str(self._data["budget"].get("date") or today_str)
        calls_used = (
            int(self._data["budget"].get("llm_calls_used") or 0)
            if budget_date == today_str
            else 0
        )
        remaining = max(0, daily_cap - calls_used)

        tracked_map = (
            {
                str(k).strip(): str(v)
                for k, v in cfg.get(CONF_TRACKED_ENTITIES, {}).items()
                if str(k).strip() and not is_disallowed_cast_entity(str(k))
            }
            if isinstance(cfg.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        manual_cast = (
            list(cfg.get(CONF_CAST_MEMBERS))
            if isinstance(cfg.get(CONF_CAST_MEMBERS), list)
            else []
        )
        auto_cast = bool(
            cfg.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
        )
        effective_cast = resolve_effective_cast_members(
            tracked_map, manual_cast, auto_cast=auto_cast, hass=self.hass
        )
        enriched_cast = self._enrich_cast_members_live(effective_cast)
        active_cast_count = sum(1 for item in enriched_cast if item.get("is_active"))

        configured_agent = str(cfg.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        entity_count_fn = getattr(
            self.hass.states, "async_entity_ids_count", None
        )
        state_count = (
            int(entity_count_fn())
            if callable(entity_count_fn)
            else len(self.hass.states.async_entity_ids())
        )
        cache_key = (
            tuple(tracked_map.items()),
            configured_agent,
            state_count,
            int(time.monotonic() // 30),
        )
        if (
            self._setup_discovery_cache_key == cache_key
            and self._setup_discovery_cache_val is not None
        ):
            available_agents, auto_discovered_map, selectable_list = (
                self._setup_discovery_cache_val
            )
        else:
            available_agents = async_discover_conversation_agents(
                self.hass, configured_agent_id=configured_agent or None
            )
            auto_discovered_map = async_discover_tracked_entities(self.hass)
            selectable_map = async_list_selectable_entities(
                self.hass,
                include_existing=tracked_map,
                precomputed_discovered=auto_discovered_map,
            )
            selected_items = [
                {
                    "entity_id": eid,
                    "label": selectable_map.get(eid, alias or eid),
                    "selected": True,
                    "recommended": eid in auto_discovered_map,
                }
                for eid, alias in tracked_map.items()
            ]
            unselected_items = [
                {
                    "entity_id": eid,
                    "label": lbl,
                    "selected": False,
                    "recommended": eid in auto_discovered_map,
                }
                for eid, lbl in selectable_map.items()
                if eid not in tracked_map
            ]
            selectable_cap = max(80, len(selected_items))
            selectable_list = (selected_items + unselected_items)[:selectable_cap]
            self._setup_discovery_cache_key = cache_key
            self._setup_discovery_cache_val = (
                available_agents,
                auto_discovered_map,
                selectable_list,
            )

        custom_cast_filtered = [
            copy.deepcopy(c)
            for c in manual_cast
            if isinstance(c, dict)
            and str(c.get("entity_id") or "").strip() in tracked_map
        ]

        indexed_ring = [
            (idx, msg)
            for idx, msg in enumerate(self._data.get("group_chat", []))
            if isinstance(msg, dict)
            and (include_roasts or not msg.get("is_roast", False))
        ]
        chat_messages = [
            {**copy.deepcopy(msg), "seq": idx}
            for idx, msg in indexed_ring
            if not msg.get("dismissed", False)
        ]

        g_settings = self._data["global_settings"]
        admin_ctrl_only = bool(g_settings.get("admin_control_only"))
        unhide_policy = _normalize_access_policy(
            g_settings.get("unhide_messages_access"),
            DEFAULT_GLOBAL_SETTINGS["unhide_messages_access"],
        )
        sweep_policy = _normalize_access_policy(
            g_settings.get("clean_sweep_access"),
            DEFAULT_GLOBAL_SETTINGS["clean_sweep_access"],
        )
        can_view_hidden = _is_policy_allowed(
            unhide_policy,
            is_admin=is_admin,
            admin_control_only=admin_ctrl_only,
        )
        can_clean_sweep = _is_policy_allowed(
            sweep_policy,
            is_admin=is_admin,
            admin_control_only=admin_ctrl_only,
        )
        dismissed_messages = (
            [
                {**copy.deepcopy(msg), "seq": idx}
                for idx, msg in indexed_ring
                if msg.get("dismissed", False)
            ]
            if can_view_hidden
            else []
        )
        can_undo_clear = bool(
            can_clean_sweep and self._data.get("last_cleared_chat")
        )

        house_name = str(cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME)
        persona = str(cfg.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)

        return {
            "revision": self._data["revision"],
            "global_settings": copy.deepcopy(self._data["global_settings"]),
            "card_settings": copy.deepcopy(self._data.get("card_settings", {})),
            "caller_person": copy.deepcopy(caller_identity),
            "person_privacy_entries": person_privacy_entries,
            "house": {
                "name": house_name,
                "operating_mode": str(
                    cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE
                ),
                "conversation_agent_id": configured_agent or None,
                "narrator_persona": persona,
                "narrator_label": PERSONA_LABELS.get(persona, "Observant Home"),
                "chronicle_chime_in": bool(
                    cfg.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
                ),
                "tracked_count": len(tracked_map),
                "cast_count": len(enriched_cast),
                "active_cast_count": active_cast_count,
                "recommended_min_cast": RECOMMENDED_MIN_CAST,
                "recommended_max_cast": RECOMMENDED_MAX_CAST,
                "last_midnight_rollover": self._data["house"].get(
                    "last_midnight_rollover"
                ),
            },
            "setup": {
                "operating_mode": str(
                    cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE
                ),
                "conversation_agent_id": configured_agent,
                "available_agents": copy.deepcopy(available_agents),
                "narrator_persona": persona,
                "custom_persona_prompt": str(
                    cfg.get(CONF_CUSTOM_PERSONA_PROMPT) or ""
                ),
                "chronicle_chime_in": bool(
                    cfg.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
                ),
                "auto_cast_appliances": auto_cast,
                "daily_llm_cap": daily_cap,
                "global_banter_cooldown_min": int(
                    cfg.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                    or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
                ),
                "per_entity_cooldown_min": int(
                    cfg.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                    or DEFAULT_PER_ENTITY_COOLDOWN_MIN
                ),
                "batch_window_sec": int(
                    cfg.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC
                ),
                "llm_timeout_sec": int(
                    cfg.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
                ),
                "recommended_entity_ids": list(auto_discovered_map.keys()),
                "selectable_entities": copy.deepcopy(selectable_list),
                "tracked_entities": dict(tracked_map),
                "custom_cast_members": custom_cast_filtered,
                "cast_members": enriched_cast,
                "household_persons": household_persons,
                "setup_banner_dismissed": bool(
                    self._data["global_settings"].get("setup_banner_dismissed", False)
                ),
            },
            "budget": {
                "date": today_str,
                "daily_cap": daily_cap,
                "llm_calls_used": calls_used,
                "remaining": remaining,
                "quiet_hours_active": resolved_quiet,
                "last_banter_ts": self._data["budget"].get("last_banter_ts"),
            },
            "group_chat": chat_messages,
            "dismissed_chat": dismissed_messages,
            "dismissed_count": len(dismissed_messages),
            "can_undo_clear": can_undo_clear,
        }

    def get_chat_feed_for_user(
        self, *, include_roasts: bool = True
    ) -> dict[str, Any]:
        """Return lightweight `revision` + filtered `group_chat` without building `setup`."""
        chat_messages = [
            copy.deepcopy(msg)
            for msg in self._data.get("group_chat", [])
            if not msg.get("dismissed", False)
            and (include_roasts or not msg.get("is_roast", False))
        ]
        return {
            "revision": self._data["revision"],
            "group_chat": chat_messages,
        }

    async def async_mutate(
        self,
        *,
        user: User | None,
        action: str,
        payload: dict[str, Any],
        op_id: str | None = None,
        enforce_acl: bool = True,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        """Execute an atomic, `op_id`-deduplicated state mutation for authorized household users."""
        await self.async_load()
        user_id = user.id if user else None
        is_admin = bool(user and user.is_admin)

        # Execute external/read-only action handlers outside `_mutate_lock` so slow
        # `conversation.process` calls (up to 30s) never block concurrent household UI actions.
        if action in self._action_handlers:
            op_key = str(op_id).strip() if op_id else ""
            op_ctx: Any = nullcontext()
            if op_key:
                op_lock = self._inflight_op_locks.setdefault(op_key, asyncio.Lock())
                self._inflight_op_waiters[op_key] = (
                    self._inflight_op_waiters.get(op_key, 0) + 1
                )
                op_ctx = op_lock

            try:
                async with op_ctx:
                    async with self._lock:
                        if op_key and op_key in self._processed_ops:
                            return (
                                self.get_state_for_user(
                                    user_id, is_admin=is_admin, caller_user=user
                                ),
                                {"deduplicated": True, "op_id": op_key},
                            )
                        admin_control_only = bool(
                            self._data["global_settings"].get("admin_control_only")
                        )
                        if (
                            enforce_acl
                            and admin_control_only
                            and not is_admin
                            and action != "update_person_privacy"
                        ):
                            raise Unauthorized

                    meta = await self._action_handlers[action](
                        payload=payload, user=user, is_admin=is_admin or not enforce_acl
                    )

                    if op_key:
                        async with self._lock:
                            if op_key not in self._processed_ops:
                                self._processed_ops.append(op_key)
                                self._data["processed_ops"] = list(self._processed_ops)
                                self.schedule_debounced_save()

                    return self.get_state_for_user(
                        user_id, is_admin=is_admin, caller_user=user
                    ), (meta if isinstance(meta, dict) else {})
            finally:
                if op_key:
                    rem = self._inflight_op_waiters.get(op_key, 1) - 1
                    if rem <= 0:
                        self._inflight_op_waiters.pop(op_key, None)
                        self._inflight_op_locks.pop(op_key, None)
                    else:
                        self._inflight_op_waiters[op_key] = rem

        async with self._mutate_lock:
            if op_id and op_id in self._processed_ops:
                return (
                    self.get_state_for_user(
                        user_id, is_admin=is_admin, caller_user=user
                    ),
                    {"deduplicated": True, "op_id": op_id},
                )

            save_immediately = False
            meta_extra: dict[str, Any] = {}

            async with self._lock:
                if op_id and op_id in self._processed_ops:
                    return (
                        self.get_state_for_user(
                            user_id, is_admin=is_admin, caller_user=user
                        ),
                        {"deduplicated": True, "op_id": op_id},
                    )

                admin_control_only = bool(
                    self._data["global_settings"].get("admin_control_only")
                )

                if action == "update_global_settings":
                    if enforce_acl and not is_admin:
                        raise Unauthorized
                    if payload.get("reset_admin_lock_override"):
                        self._data["global_settings"]["admin_lock"] = bool(
                            payload.get(
                                "admin_lock",
                                DEFAULT_GLOBAL_SETTINGS["admin_lock"],
                            )
                        )
                        self._data["global_settings"]["admin_lock_overridden"] = False
                    elif "admin_lock" in payload:
                        self._data["global_settings"]["admin_lock"] = bool(
                            payload["admin_lock"]
                        )
                        self._data["global_settings"]["admin_lock_overridden"] = True

                    if payload.get("reset_access_policies_override"):
                        for p_key in ACCESS_POLICY_KEYS:
                            raw_p = payload.get(p_key, DEFAULT_GLOBAL_SETTINGS[p_key])
                            norm_p = str(raw_p or "").strip().lower()
                            if norm_p not in ACCESS_POLICIES:
                                raise ValueError(
                                    f"Invalid access policy '{raw_p}' for '{p_key}'."
                                )
                            self._data["global_settings"][p_key] = norm_p
                        self._data["global_settings"][
                            "access_policies_overridden"
                        ] = False
                        self._data["global_settings"][
                            "access_policies_configured"
                        ] = not bool(payload.get("is_reset_to_defaults"))
                    else:
                        updated_any_policy = False
                        from_base_cfg = bool(payload.get("from_base_config"))
                        already_overridden = bool(
                            self._data["global_settings"].get(
                                "access_policies_overridden"
                            )
                        )
                        already_configured = bool(
                            self._data["global_settings"].get(
                                "access_policies_configured"
                            )
                        )
                        if not (
                            from_base_cfg
                            and (already_overridden or already_configured)
                        ):
                            for p_key in ACCESS_POLICY_KEYS:
                                if p_key in payload:
                                    norm_p = str(payload[p_key] or "").strip().lower()
                                    if norm_p not in ACCESS_POLICIES:
                                        raise ValueError(
                                            f"Invalid access policy '{payload[p_key]}' for '{p_key}'."
                                        )
                                    self._data["global_settings"][p_key] = norm_p
                                    updated_any_policy = True
                            if updated_any_policy:
                                self._data["global_settings"][
                                    "access_policies_configured"
                                ] = True
                                if not from_base_cfg:
                                    self._data["global_settings"][
                                        "access_policies_overridden"
                                    ] = True

                    if "admin_control_only" in payload:
                        self._data["global_settings"]["admin_control_only"] = bool(
                            payload["admin_control_only"]
                        )
                    if "notifications_enabled" in payload:
                        self._data["global_settings"]["notifications_enabled"] = bool(
                            payload["notifications_enabled"]
                        )
                    if "setup_banner_dismissed" in payload:
                        self._data["global_settings"]["setup_banner_dismissed"] = bool(
                            payload["setup_banner_dismissed"]
                        )
                    save_immediately = True
                elif action == "dismiss_setup_banner":
                    if enforce_acl and not is_admin:
                        raise Unauthorized
                    self._data["global_settings"]["setup_banner_dismissed"] = bool(
                        payload.get("dismissed", True)
                    )
                    save_immediately = True
                elif action == "update_card_settings":
                    card_settings_locked = bool(
                        self._data["global_settings"].get("admin_lock", True)
                        or admin_control_only
                    )
                    if enforce_acl and card_settings_locked and not is_admin:
                        raise Unauthorized
                    card_type = _sanitize_slot_id(
                        payload.get("card_type") or CARD_SLUG, CARD_SLUG
                    )
                    card_id = _sanitize_slot_id(payload.get("card_id") or "default")
                    slot_key = f"{card_type}:{card_id}"
                    raw_settings = payload.get("settings")
                    raw_base = payload.get("base_config")
                    card_map = self._data.setdefault("card_settings", {})
                    card_map[slot_key] = {
                        "card_type": card_type,
                        "card_id": card_id,
                        "updated_at": _now_ms(),
                        "settings": dict(raw_settings)
                        if isinstance(raw_settings, dict)
                        else {},
                        "base_config": dict(raw_base)
                        if isinstance(raw_base, dict)
                        else {},
                    }
                    if len(card_map) > MAX_CARD_SETTINGS_ENTRIES:
                        oldest_keys = sorted(
                            card_map.keys(),
                            key=lambda k: int(card_map[k].get("updated_at") or 0),
                        )[: len(card_map) - MAX_CARD_SETTINGS_ENTRIES]
                        for old_key in oldest_keys:
                            card_map.pop(old_key, None)
                    save_immediately = True
                elif action == "dismiss_chat_message":
                    hide_policy = _normalize_access_policy(
                        self._data["global_settings"].get("hide_messages_access"),
                        DEFAULT_GLOBAL_SETTINGS["hide_messages_access"],
                    )
                    if enforce_acl and not _is_policy_allowed(
                        hide_policy,
                        is_admin=is_admin,
                        admin_control_only=admin_control_only,
                    ):
                        raise Unauthorized
                    msg_id = str(
                        payload.get("message_id") or payload.get("id") or ""
                    ).strip()
                    if not msg_id:
                        raise ValueError("Missing 'message_id'")
                    found = self.dismiss_chat_message(msg_id, persist=False)
                    meta_extra["dismissed"] = found
                    save_immediately = True
                elif action == "restore_chat_message":
                    unhide_policy = _normalize_access_policy(
                        self._data["global_settings"].get("unhide_messages_access"),
                        DEFAULT_GLOBAL_SETTINGS["unhide_messages_access"],
                    )
                    if enforce_acl and not _is_policy_allowed(
                        unhide_policy,
                        is_admin=is_admin,
                        admin_control_only=admin_control_only,
                    ):
                        raise Unauthorized
                    if payload.get("restore_all"):
                        restored_count = self.restore_all_chat_messages(persist=False)
                        meta_extra["restored_count"] = restored_count
                    else:
                        msg_id = str(
                            payload.get("message_id") or payload.get("id") or ""
                        ).strip()
                        if not msg_id:
                            raise ValueError("Missing 'message_id'")
                        restored_one = self.restore_chat_message(msg_id, persist=False)
                        meta_extra["restored"] = restored_one
                    save_immediately = True
                elif action == "clear_chat_history":
                    sweep_policy = _normalize_access_policy(
                        self._data["global_settings"].get("clean_sweep_access"),
                        DEFAULT_GLOBAL_SETTINGS["clean_sweep_access"],
                    )
                    if enforce_acl and not _is_policy_allowed(
                        sweep_policy,
                        is_admin=is_admin,
                        admin_control_only=admin_control_only,
                    ):
                        raise Unauthorized
                    cleared = self.clear_chat_messages(persist=False)
                    meta_extra["cleared_count"] = cleared
                    meta_extra["can_undo_clear"] = bool(
                        self._data.get("last_cleared_chat")
                    )
                    save_immediately = True
                elif action == "undo_clear_chat_history":
                    sweep_policy = _normalize_access_policy(
                        self._data["global_settings"].get("clean_sweep_access"),
                        DEFAULT_GLOBAL_SETTINGS["clean_sweep_access"],
                    )
                    if enforce_acl and not _is_policy_allowed(
                        sweep_policy,
                        is_admin=is_admin,
                        admin_control_only=admin_control_only,
                    ):
                        raise Unauthorized
                    restored_count = self.undo_clear_chat_messages(persist=False)
                    meta_extra["restored_count"] = restored_count
                    save_immediately = True
                else:
                    raise ValueError(f"Unsupported mutation action: {action}")

                self._data["revision"] = int(self._data.get("revision") or 1) + 1
                if op_id:
                    self._processed_ops.append(op_id)
                    self._data["processed_ops"] = list(self._processed_ops)

                if save_immediately and not self._unloaded:
                    if self._debounce_unsub is not None:
                        self._debounce_unsub()
                        self._debounce_unsub = None
                    await self._store.async_save(self._data)
                    self._dirty = False
                else:
                    self.schedule_debounced_save()

                snapshot = self.get_state_for_user(
                    user_id, is_admin=is_admin, caller_user=user
                )

        self.notify_subscribers()
        return snapshot, {"revision": snapshot["revision"], **meta_extra}
