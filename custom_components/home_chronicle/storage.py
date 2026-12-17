"""Persistent `.storage/home_chronicle` and `.storage/home_chronicle.almanac` manager."""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from contextlib import suppress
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
    CARD_SLUG,
    CONF_DAILY_LLM_CAP,
    CONF_HOUSE_NAME,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CORE_DOMAIN_QUESTS,
    CORE_STREAK_DEFINITIONS,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_SETTINGS,
    DEFAULT_HOUSE_NAME,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    GROUP_CHAT_MAX_MSG_CHARS,
    GROUP_CHAT_RING_CAP,
    MAX_ACTIVE_LLM_QUESTS,
    MAX_CARD_SETTINGS_ENTRIES,
    MEDIA_STORAGE_SUBDIR,
    PRIORITY_RESERVE_RATIO,
    QUEST_XP_MAX,
    QUEST_XP_MIN,
    STATE_SAVE_DEBOUNCE_SEC,
    STORAGE_KEY,
    STORAGE_KEY_ALMANAC,
    STORAGE_VERSION,
    compute_level_from_xp,
)

SAFE_ID_RE = re.compile(r"[^a-zA-Z0-9_:-]+")


def _now_ms() -> int:
    return int(time.time() * 1000)


def _sanitize_slot_id(raw: Any, fallback: str = "default") -> str:
    cleaned = SAFE_ID_RE.sub("_", str(raw or "").strip())[:80]
    return cleaned if cleaned else fallback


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


def _default_daily_aggregates() -> dict[str, Any]:
    return {
        "fridge_opens": 0,
        "door_opens": 0,
        "climate_changes": 0,
        "peak_power_w": 0.0,
        "outdoor_temp_min_f": None,
        "outdoor_temp_max_f": None,
        "achievements_unlocked": 0,
        "notable_event": "",
    }


def _build_initial_streaks(now_iso: str) -> dict[str, dict[str, Any]]:
    streaks: dict[str, dict[str, Any]] = {}
    for spec in CORE_STREAK_DEFINITIONS:
        sid = str(spec["id"])
        streaks[sid] = {
            "id": sid,
            "title": str(spec["title"]),
            "description": str(spec.get("description") or ""),
            "type": str(spec["type"]),
            "current": 0,
            "best": 0,
            "violated_today": False,
            "completed_today": False,
            "last_updated": now_iso,
            "last_broken_reason": "",
        }
    return streaks


def _build_initial_core_quests() -> list[dict[str, Any]]:
    quests: list[dict[str, Any]] = []
    for spec in CORE_DOMAIN_QUESTS:
        rule = copy.deepcopy(spec["rule"])
        target = int(rule.get("count") or rule.get("target_days") or 1)
        quests.append(
            {
                "id": str(spec["id"]),
                "source": "core",
                "title": str(spec["title"]),
                "flavor": str(spec["flavor"]),
                "xp": max(QUEST_XP_MIN, min(QUEST_XP_MAX, int(spec["xp"]))),
                "rarity": str(spec.get("rarity") or "common"),
                "rule": rule,
                "progress": {"current": 0, "target": max(1, target)},
                "expires_at": None,
            }
        )
    return quests


def _remove_storage_paths_sync(paths: list[Path], media_dir: Path) -> None:
    """Remove all integration `.storage/home_chronicle*` files and media dir synchronously."""
    for path in paths:
        path.unlink(missing_ok=True)
    if media_dir.exists():
        shutil.rmtree(media_dir, ignore_errors=True)


async def async_remove_all_storage(hass: HomeAssistant) -> None:
    """Completely remove `.storage/home_chronicle*` and `.storage/home_chronicle_media/`."""
    for key in (STORAGE_KEY, STORAGE_KEY_ALMANAC, f"{STORAGE_KEY}.state"):
        store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, key)
        with suppress(Exception):
            await store.async_remove()

    json_paths = [
        Path(hass.config.path(STORAGE_DIR, STORAGE_KEY)),
        Path(hass.config.path(STORAGE_DIR, STORAGE_KEY_ALMANAC)),
        Path(hass.config.path(STORAGE_DIR, f"{STORAGE_KEY}.state")),
    ]
    media_dir = Path(hass.config.path(STORAGE_DIR, MEDIA_STORAGE_SUBDIR))
    await hass.async_add_executor_job(_remove_storage_paths_sync, json_paths, media_dir)


class HomeChronicleStoreManager:
    """Manage `.storage/home_chronicle` (debounced) & `.storage/home_chronicle.almanac`."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialize dual stores, lock, debounced writer, and pub/sub listeners."""
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._almanac_store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, STORAGE_KEY_ALMANAC
        )
        self._lock = asyncio.Lock()
        self._loaded = False
        self._dirty = False
        self._debounce_unsub: CALLBACK_TYPE | None = None
        self._listeners: set[Callable[[], None]] = set()
        self._processed_ops: deque[str] = deque(maxlen=256)
        self._runtime_config: dict[str, Any] = {}
        self._action_handlers: dict[str, Callable[..., Any]] = {}

        now_local = dt_util.now()
        today_str = now_local.date().isoformat()
        now_iso = now_local.isoformat()

        self._data: dict[str, Any] = {
            "schema_version": STORAGE_VERSION,
            "revision": 1,
            "global_settings": dict(DEFAULT_GLOBAL_SETTINGS),
            "card_settings": {},
            "house": {
                "xp": 0,
                "level": 1,
                "title": "Humble Hearth",
                "last_midnight_rollover": today_str,
            },
            "budget": {
                "date": today_str,
                "llm_calls_used": 0,
                "last_banter_ts": None,
                "entity_cooldowns": {},
            },
            "streaks": _build_initial_streaks(now_iso),
            "quests": {
                "active": _build_initial_core_quests(),
                "unlocked": [],
            },
            "group_chat": [],
            "daily_aggregates": _default_daily_aggregates(),
            "weekly_recap": None,
            "processed_ops": [],
        }
        self._almanac: dict[str, Any] = {
            "schema_version": STORAGE_VERSION,
            "days": {},
        }

    def set_runtime_config(self, cfg: dict[str, Any]) -> None:
        """Update active Config Entry merged data + options view."""
        self._runtime_config = dict(cfg)

    def register_action_handler(self, name: str, handler: Callable[..., Any]) -> None:
        """Register an async runtime handler for WS mutations (e.g., `reroll_quests`)."""
        self._action_handlers[name] = handler

    @property
    def data(self) -> dict[str, Any]:
        """Return internal mutable state dictionary."""
        return self._data

    @property
    def almanac(self) -> dict[str, Any]:
        """Return internal almanac dictionary."""
        return self._almanac

    async def async_load(self) -> None:
        """Load state and almanac stores once from `.storage/`."""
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

                house_raw = stored.get("house") if isinstance(stored.get("house"), dict) else {}
                xp = max(0, int(house_raw.get("xp") or 0))
                lvl, _, house_title = compute_level_from_xp(xp)
                house = {
                    "xp": xp,
                    "level": lvl,
                    "title": str(house_raw.get("title") or house_title),
                    "last_midnight_rollover": str(
                        house_raw.get("last_midnight_rollover") or today_str
                    ),
                }

                budget_raw = (
                    stored.get("budget") if isinstance(stored.get("budget"), dict) else {}
                )
                ent_cd = budget_raw.get("entity_cooldowns")
                budget = {
                    "date": str(budget_raw.get("date") or today_str),
                    "llm_calls_used": max(0, int(budget_raw.get("llm_calls_used") or 0)),
                    "last_banter_ts": budget_raw.get("last_banter_ts"),
                    "entity_cooldowns": (
                        {str(k): str(v) for k, v in ent_cd.items()}
                        if isinstance(ent_cd, dict)
                        else {}
                    ),
                }

                streaks = _build_initial_streaks(now_iso)
                stored_streaks = stored.get("streaks")
                if isinstance(stored_streaks, dict):
                    for sid, sdata in stored_streaks.items():
                        if not isinstance(sdata, dict):
                            continue
                        base = streaks.get(
                            str(sid),
                            {
                                "id": str(sid),
                                "title": str(sdata.get("title") or sid),
                                "description": str(sdata.get("description") or ""),
                                "type": str(sdata.get("type") or "habit"),
                            },
                        )
                        streaks[str(sid)] = {
                            **base,
                            "current": max(0, int(sdata.get("current") or 0)),
                            "best": max(0, int(sdata.get("best") or 0)),
                            "violated_today": bool(sdata.get("violated_today", False)),
                            "completed_today": bool(sdata.get("completed_today", False)),
                            "last_updated": str(sdata.get("last_updated") or now_iso),
                            "last_broken_reason": str(sdata.get("last_broken_reason") or ""),
                        }

                quests_raw = (
                    stored.get("quests") if isinstance(stored.get("quests"), dict) else {}
                )
                unlocked = [
                    dict(u)
                    for u in (quests_raw.get("unlocked") or [])
                    if isinstance(u, dict) and u.get("id")
                ]
                unlocked_ids = {str(u["id"]) for u in unlocked}
                active_raw = [
                    dict(q)
                    for q in (quests_raw.get("active") or [])
                    if isinstance(q, dict) and q.get("id")
                ]
                if not active_raw:
                    active_raw = [
                        q
                        for q in _build_initial_core_quests()
                        if q["id"] not in unlocked_ids
                    ]

                chat_raw = [
                    dict(m)
                    for m in (stored.get("group_chat") or [])
                    if isinstance(m, dict) and m.get("id")
                ][-GROUP_CHAT_RING_CAP:]

                agg_raw = _default_daily_aggregates()
                if isinstance(stored.get("daily_aggregates"), dict):
                    agg_raw.update(stored["daily_aggregates"])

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
                    "streaks": streaks,
                    "quests": {
                        "active": active_raw,
                        "unlocked": unlocked,
                    },
                    "group_chat": chat_raw,
                    "daily_aggregates": agg_raw,
                    "weekly_recap": stored.get("weekly_recap"),
                    "processed_ops": list(self._processed_ops),
                }

            stored_almanac = await self._almanac_store.async_load()
            if isinstance(stored_almanac, dict) and isinstance(
                stored_almanac.get("days"), dict
            ):
                self._almanac = {
                    "schema_version": STORAGE_VERSION,
                    "days": copy.deepcopy(stored_almanac["days"]),
                }

            self._loaded = True

    def schedule_debounced_save(self) -> None:
        """Schedule a ~5-minute debounced disk write of `home_chronicle` state."""
        self._dirty = True
        if self._debounce_unsub is not None:
            return

        @callback
        def _flush_callback(_now: datetime) -> None:
            self._debounce_unsub = None
            self.hass.async_create_task(self.async_save_now())

        self._debounce_unsub = async_call_later(
            self.hass, STATE_SAVE_DEBOUNCE_SEC, _flush_callback
        )

    async def async_save_now(self) -> None:
        """Persist `home_chronicle` state immediately under `self._lock`."""
        if self._debounce_unsub is not None:
            self._debounce_unsub()
            self._debounce_unsub = None
        async with self._lock:
            self._data["processed_ops"] = list(self._processed_ops)
            await self._store.async_save(self._data)
            self._dirty = False

    async def async_save_almanac(self) -> None:
        """Persist `home_chronicle.almanac` immediately (called once daily at midnight)."""
        async with self._lock:
            await self._almanac_store.async_save(self._almanac)

    async def async_unload(self) -> None:
        """Cancel debounced save timer, flush pending dirty state, and detach WS listeners."""
        if self._debounce_unsub is not None:
            self._debounce_unsub()
            self._debounce_unsub = None
        if self._dirty and self._loaded:
            await self.async_save_now()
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
        for listener in list(self._listeners):
            listener()

    def bump_revision(self) -> int:
        """Increment state revision counter."""
        self._data["revision"] = int(self._data.get("revision") or 1) + 1
        return int(self._data["revision"])

    def add_xp(self, amount: int) -> tuple[int, int, str]:
        """Award `amount` XP to the household, updating level and title."""
        delta = max(0, int(amount))
        total_xp = max(0, int(self._data["house"].get("xp") or 0) + delta)
        level, xp_to_next, house_title = compute_level_from_xp(total_xp)
        self._data["house"]["xp"] = total_xp
        self._data["house"]["level"] = level
        self._data["house"]["title"] = house_title
        return level, xp_to_next, house_title

    def append_chat_message(
        self,
        *,
        sender_type: str,
        message: str,
        sender_name: str,
        sender_entity: str | None = None,
        avatar: str = "mdi:book-open-page-variant-outline",
        accent_color: str = "",
        thread_id: str | None = None,
        trigger_context: str = "",
        is_roast: bool = False,
        ts_iso: str | None = None,
    ) -> dict[str, Any] | None:
        """Append a message to the 50-message `group_chat` ring buffer."""
        cleaned_msg = str(message or "").strip()
        if not cleaned_msg:
            return None
        if len(cleaned_msg) > GROUP_CHAT_MAX_MSG_CHARS:
            cleaned_msg = cleaned_msg[: GROUP_CHAT_MAX_MSG_CHARS - 1].rstrip() + "…"

        entry = {
            "id": f"msg_{uuid.uuid4().hex[:10]}",
            "thread_id": str(thread_id or f"thr_{uuid.uuid4().hex[:8]}"),
            "ts": ts_iso or dt_util.now().isoformat(),
            "sender_type": "entity" if sender_type == "entity" else "chronicle",
            "sender_entity": sender_entity,
            "sender_name": str(sender_name or "Home Narrator")[:60],
            "avatar": str(avatar or "mdi:message-text-outline")[:60],
            "accent_color": str(accent_color or "")[:24],
            "message": cleaned_msg,
            "trigger_context": str(trigger_context or "")[:120],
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

    def dismiss_chat_message(self, message_id: str) -> bool:
        """Mark a Group Chat message as `dismissed: True`."""
        target = str(message_id or "").strip()
        if not target:
            return False
        for msg in self._data.get("group_chat", []):
            if str(msg.get("id")) == target:
                msg["dismissed"] = True
                self.bump_revision()
                self.schedule_debounced_save()
                return True
        return False

    def dismiss_quest(self, quest_id: str, *, allow_core: bool = False) -> bool:
        """Remove an active quest from `quests.active` (LLM quests by default)."""
        target = str(quest_id or "").strip()
        if not target:
            return False
        active: list[dict[str, Any]] = self._data["quests"]["active"]
        for idx, quest in enumerate(active):
            if str(quest.get("id")) == target:
                if not allow_core and quest.get("source") == "core":
                    return False
                active.pop(idx)
                self.bump_revision()
                self.schedule_debounced_save()
                return True
        return False

    def replace_or_merge_llm_quests(self, new_quests: list[dict[str, Any]]) -> int:
        """Merge validated LLM quests into `quests.active` respecting the 5-LLM-quest cap."""
        active: list[dict[str, Any]] = self._data["quests"]["active"]
        core_quests = [q for q in active if q.get("source") == "core"]
        unlocked_ids = {
            str(u.get("id")) for u in self._data["quests"].get("unlocked", [])
        }
        accepted: list[dict[str, Any]] = []
        seen_ids = {str(q.get("id")) for q in core_quests} | unlocked_ids
        for quest in new_quests:
            qid = str(quest.get("id") or f"llm_{uuid.uuid4().hex[:8]}")
            if qid in seen_ids:
                continue
            seen_ids.add(qid)
            quest_copy = copy.deepcopy(quest)
            quest_copy["id"] = qid
            quest_copy["source"] = "llm"
            quest_copy["xp"] = max(
                QUEST_XP_MIN, min(QUEST_XP_MAX, int(quest_copy.get("xp") or 100))
            )
            accepted.append(quest_copy)
            if len(accepted) >= MAX_ACTIVE_LLM_QUESTS:
                break

        self._data["quests"]["active"] = core_quests + accepted
        self.bump_revision()
        self.schedule_debounced_save()
        return len(accepted)

    def record_almanac_snapshot(self, snapshot_date: datetime) -> dict[str, Any]:
        """Flush `daily_aggregates` into `home_chronicle.almanac` keyed by `MM-DD`."""
        mm_dd = snapshot_date.strftime("%m-%d")
        year = snapshot_date.year
        highlights = copy.deepcopy(self._data.get("daily_aggregates") or {})
        day_list: list[dict[str, Any]] = self._almanac.setdefault("days", {}).setdefault(
            mm_dd, []
        )
        day_list = [entry for entry in day_list if int(entry.get("year") or 0) != year]
        snapshot = {"year": year, "highlights": highlights}
        day_list.append(snapshot)
        day_list.sort(key=lambda item: int(item.get("year") or 0), reverse=True)
        self._almanac["days"][mm_dd] = day_list[:15]
        self._data["daily_aggregates"] = _default_daily_aggregates()
        return snapshot

    def get_on_this_day_echoes(self, target_date: datetime | None = None) -> list[dict[str, Any]]:
        """Return historical yearly snapshots for `MM-DD` (including prior years & current)."""
        dt_now = target_date or dt_util.now()
        mm_dd = dt_now.strftime("%m-%d")
        entries = self._almanac.get("days", {}).get(mm_dd, [])
        if not isinstance(entries, list):
            return []
        return copy.deepcopy(entries)

    def get_state_for_user(
        self,
        user_id: str | None = None,
        *,
        include_roasts: bool = True,
        quiet_hours_active: bool = False,
    ) -> dict[str, Any]:
        """Return a complete UI-ready snapshot of HomeChronicle state."""
        cfg = self._runtime_config
        daily_cap = int(cfg.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP)
        today_str = dt_util.now().date().isoformat()
        budget_date = str(self._data["budget"].get("date") or today_str)
        calls_used = (
            int(self._data["budget"].get("llm_calls_used") or 0)
            if budget_date == today_str
            else 0
        )
        remaining = max(0, daily_cap - calls_used)
        in_reserve = calls_used >= int(daily_cap * PRIORITY_RESERVE_RATIO)

        xp = int(self._data["house"].get("xp") or 0)
        level, xp_to_next, house_title = compute_level_from_xp(xp)

        chat_messages = [
            copy.deepcopy(msg)
            for msg in self._data.get("group_chat", [])
            if not msg.get("dismissed", False)
            and (include_roasts or not msg.get("is_roast", False))
        ]

        return {
            "revision": self._data["revision"],
            "global_settings": copy.deepcopy(self._data["global_settings"]),
            "card_settings": copy.deepcopy(self._data.get("card_settings", {})),
            "house": {
                "name": str(cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME),
                "operating_mode": str(
                    cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE
                ),
                "narrator_persona": str(
                    cfg.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA
                ),
                "xp": xp,
                "level": level,
                "xp_to_next_level": xp_to_next,
                "title": house_title,
                "last_midnight_rollover": self._data["house"].get(
                    "last_midnight_rollover"
                ),
            },
            "budget": {
                "date": today_str,
                "daily_cap": daily_cap,
                "llm_calls_used": calls_used,
                "remaining": remaining,
                "in_priority_reserve": in_reserve,
                "quiet_hours_active": quiet_hours_active,
                "last_banter_ts": self._data["budget"].get("last_banter_ts"),
            },
            "streaks": copy.deepcopy(self._data.get("streaks", {})),
            "quests": {
                "active": copy.deepcopy(self._data["quests"].get("active", [])),
                "unlocked": copy.deepcopy(
                    self._data["quests"].get("unlocked", [])[-25:]
                ),
            },
            "group_chat": chat_messages,
            "almanac_today": self.get_on_this_day_echoes(),
            "weekly_recap": copy.deepcopy(self._data.get("weekly_recap")),
        }

    async def async_mutate(
        self,
        *,
        user: User | None,
        action: str,
        payload: dict[str, Any],
        op_id: str | None = None,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        """Execute an atomic state mutation for any authorized household user."""
        await self.async_load()
        user_id = user.id if user else None
        is_admin = bool(user and user.is_admin)

        if action in self._action_handlers:
            if self._data["global_settings"].get("admin_control_only") and not is_admin:
                raise Unauthorized
            meta = await self._action_handlers[action](payload=payload, user=user)
            return self.get_state_for_user(user_id), (
                meta if isinstance(meta, dict) else {}
            )

        save_immediately = False
        meta_extra: dict[str, Any] = {}

        async with self._lock:
            if op_id and op_id in self._processed_ops:
                return (
                    self.get_state_for_user(user_id),
                    {"deduplicated": True, "op_id": op_id},
                )

            if action == "update_global_settings":
                if not is_admin:
                    raise Unauthorized
                if "admin_lock" in payload:
                    self._data["global_settings"]["admin_lock"] = bool(
                        payload["admin_lock"]
                    )
                if "admin_control_only" in payload:
                    self._data["global_settings"]["admin_control_only"] = bool(
                        payload["admin_control_only"]
                    )
                if "notifications_enabled" in payload:
                    self._data["global_settings"]["notifications_enabled"] = bool(
                        payload["notifications_enabled"]
                    )
                save_immediately = True
            elif action == "update_card_settings":
                card_settings_locked = bool(
                    self._data["global_settings"].get("admin_lock", True)
                    or self._data["global_settings"].get("admin_control_only")
                )
                if card_settings_locked and not is_admin:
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
                msg_id = str(payload.get("message_id") or payload.get("id") or "").strip()
                if not msg_id:
                    raise ValueError("Missing 'message_id'")
                found = False
                for msg in self._data.get("group_chat", []):
                    if str(msg.get("id")) == msg_id:
                        msg["dismissed"] = True
                        found = True
                        break
                meta_extra["dismissed"] = found
                save_immediately = True
            elif action == "dismiss_quest":
                qid = str(payload.get("quest_id") or payload.get("id") or "").strip()
                if not qid:
                    raise ValueError("Missing 'quest_id'")
                allow_core = bool(payload.get("allow_core", False)) and is_admin
                active = self._data["quests"]["active"]
                removed = False
                for idx, quest in enumerate(active):
                    if str(quest.get("id")) == qid:
                        if not allow_core and quest.get("source") == "core":
                            raise ValueError("Core domain quests cannot be dismissed.")
                        active.pop(idx)
                        removed = True
                        break
                meta_extra["dismissed"] = removed
                save_immediately = True
            else:
                raise ValueError(f"Unsupported mutation action: {action}")

            self._data["revision"] = int(self._data.get("revision") or 1) + 1
            if op_id:
                self._processed_ops.append(op_id)
                self._data["processed_ops"] = list(self._processed_ops)

            if save_immediately:
                await self._store.async_save(self._data)
                self._dirty = False
            else:
                self.schedule_debounced_save()

            snapshot = self.get_state_for_user(user_id)

        self.notify_subscribers()
        return snapshot, {"revision": snapshot["revision"], **meta_extra}
