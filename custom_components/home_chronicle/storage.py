"""Persistent `.storage/home_chronicle` and `.storage/home_chronicle.almanac` manager."""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from contextlib import suppress
import copy
from datetime import date, datetime
from pathlib import Path
import re
import shutil
import time
from typing import Any
import uuid

from homeassistant.auth.models import User
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, State, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import STORAGE_DIR, Store
from homeassistant.util import dt as dt_util

from .const import (
    CARD_SLUG,
    CONF_AUTO_CAST_APPLIANCES,
    CONF_CAST_MEMBERS,
    CONF_CONVERSATION_AGENT_ID,
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_DAILY_LLM_CAP,
    CONF_HOUSE_NAME,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    CONF_TRACKED_ENTITIES,
    CORE_DOMAIN_QUESTS,
    CORE_STREAK_DEFINITIONS,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_SETTINGS,
    DEFAULT_HOUSE_NAME,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    GROUP_CHAT_MAX_MSG_CHARS,
    GROUP_CHAT_RING_CAP,
    MAX_ACTIVE_CORE_QUESTS,
    MAX_ACTIVE_LLM_QUESTS,
    MAX_CARD_SETTINGS_ENTRIES,
    MEDIA_STORAGE_SUBDIR,
    PRIMITIVE_COUNT_IN_WINDOW,
    PRIMITIVE_DURATION_EXCEEDED,
    PRIMITIVE_STATE_CORRELATION,
    PRIMITIVE_STREAK_DAYS,
    PRIMITIVE_TIME_WINDOW_EVENT,
    PRIORITY_RESERVE_RATIO,
    QUEST_XP_MAX,
    QUEST_XP_MIN,
    STATE_SAVE_DEBOUNCE_SEC,
    STORAGE_KEY,
    STORAGE_KEY_ALMANAC,
    STORAGE_VERSION,
    compute_level_from_xp,
)
from .discovery import (
    async_discover_conversation_agents,
    async_list_selectable_entities,
    resolve_effective_cast_members,
    resolve_entity_icon,
    rule_matches_entity,
    streak_matches_entity,
)
from .notifications import is_quiet_hours_active, parse_hhmm

SAFE_ID_RE = re.compile(r"[^a-zA-Z0-9_:-]+")

_STREAK_SPEC_BY_ID: dict[str, dict[str, Any]] = {
    str(spec["id"]): spec for spec in CORE_STREAK_DEFINITIONS
}
_CORE_QUEST_SPEC_BY_ID: dict[str, dict[str, Any]] = {
    str(spec["id"]): spec for spec in CORE_DOMAIN_QUESTS
}


def _now_ms() -> int:
    return int(time.time() * 1000)


def _sanitize_slot_id(raw: Any, fallback: str = "default") -> str:
    cleaned = SAFE_ID_RE.sub("_", str(raw or "").strip())[:80]
    return cleaned if cleaned else fallback


def _is_clock_in_window(cur_dt: datetime, start_str: str, end_str: str) -> bool:
    cur_t = cur_dt.time()
    start_t = parse_hhmm(start_str, "00:00")
    end_t = parse_hhmm(end_str, "23:59")
    if start_t <= end_t:
        return start_t <= cur_t <= end_t
    return cur_t >= start_t or cur_t <= end_t


def _format_duration_human(seconds: float) -> str:
    secs = max(1, int(round(seconds)))
    if secs >= 3600 and secs % 3600 == 0:
        hrs = secs // 3600
        return f"{hrs} hr" if hrs == 1 else f"{hrs} hrs"
    if secs >= 60:
        mins = max(1, round(secs / 60))
        return f"{mins} min"
    return f"{secs} sec"


def _rule_matches_tracked_entity(
    rule: dict[str, Any],
    entity_id: str,
    state: State | None,
    *,
    prefix: str = "",
) -> bool:
    """Return True if `entity_id` satisfies the selector portion of `rule`."""
    return rule_matches_entity(rule, entity_id, state, prefix=prefix)


def _format_device_names(devices: list[dict[str, Any]], fallback: str) -> str:
    if not devices:
        return fallback
    names = [str(d.get("alias") or d.get("entity_id") or "") for d in devices if d.get("entity_id")]
    if not names:
        return fallback
    if len(names) == 1:
        return names[0]
    if len(names) == 2:
        return f"{names[0]} or {names[1]}"
    return f"{names[0]}, {names[1]}, or {len(names) - 2} more"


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
            "how_to_complete": str(spec.get("how_to_complete") or spec.get("description") or ""),
            "type": str(spec["type"]),
            "current": 0,
            "best": 0,
            "violated_today": False,
            "completed_today": False,
            "last_updated": now_iso,
            "last_broken_reason": "",
        }
    return streaks


def _instantiate_core_quest(spec: dict[str, Any]) -> dict[str, Any]:
    rule = copy.deepcopy(spec["rule"])
    primitive = str(rule.get("primitive") or "")
    if primitive == PRIMITIVE_DURATION_EXCEEDED:
        target = max(1, int(rule.get("duration_sec") or 60))
    else:
        target = max(1, int(rule.get("count") or rule.get("target_days") or 1))
    return {
        "id": str(spec["id"]),
        "source": "core",
        "title": str(spec["title"]),
        "flavor": str(spec["flavor"]),
        "how_to_complete": str(spec.get("how_to_complete") or spec["flavor"]),
        "xp": max(QUEST_XP_MIN, min(QUEST_XP_MAX, int(spec["xp"]))),
        "rarity": str(spec.get("rarity") or "common"),
        "rule": rule,
        "progress": {"current": 0, "target": target},
        "expires_at": None,
    }


def _build_initial_core_quests() -> list[dict[str, Any]]:
    starter_ids = (
        "core_first_spark",
        "core_portal_patrol",
        "core_dawn_chronicle",
        "core_fortress_sealed",
        "core_keeper_of_keys",
    )
    quests: list[dict[str, Any]] = []
    for qid in starter_ids:
        spec = _CORE_QUEST_SPEC_BY_ID.get(qid)
        if spec is not None:
            quests.append(_instantiate_core_quest(spec))
    return quests


def _build_initial_welcome_chat(now_iso: str) -> list[dict[str, Any]]:
    return [
        {
            "id": "welcome_chronicle",
            "thread_id": "thread_boot",
            "ts": now_iso,
            "sender_type": "chronicle",
            "sender_entity": None,
            "sender_name": "Home Narrator",
            "avatar": "mdi:book-open-page-variant-outline",
            "accent_color": "",
            "message": (
                "Welcome to HomeChronicle! Tap Spark Pulse for +75 XP, tap any quest to see "
                "which home devices complete it, or open AI Setup anytime."
            ),
            "trigger_context": "startup",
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
        self._mutate_lock = asyncio.Lock()
        self._loaded = False
        self._unloaded = False
        self._dirty = False
        self._debounce_unsub: CALLBACK_TYPE | None = None
        self._save_tasks: set[asyncio.Task[Any]] = set()
        self._listeners: set[Callable[[], None]] = set()
        self._processed_ops: deque[str] = deque(maxlen=256)
        self._runtime_config: dict[str, Any] = {}
        self._action_handlers: dict[str, Callable[..., Any]] = {}
        self._shuffle_cursor = 0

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
                "last_spark_pulse_date": "",
            },
            "budget": {
                "date": today_str,
                "llm_calls_used": 0,
                "last_banter_ts": None,
                "entity_cooldowns": {},
                "local_quip_cooldowns": {},
            },
            "streaks": _build_initial_streaks(now_iso),
            "quests": {
                "active": _build_initial_core_quests(),
                "unlocked": [],
            },
            "group_chat": _build_initial_welcome_chat(now_iso),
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

    def _quest_is_completable_for_tracked(
        self, rule: dict[str, Any], tracked: dict[str, str]
    ) -> bool:
        """Return True if `rule` can be completed by at least one entity in `tracked`."""
        if not isinstance(rule, dict):
            return False
        if rule.get("allow_spark_pulse"):
            return True
        primitive = str(rule.get("primitive") or "")
        if primitive == PRIMITIVE_STREAK_DAYS:
            return True
        if not tracked:
            return False
        if primitive == PRIMITIVE_STATE_CORRELATION:
            has_primary = any(
                _rule_matches_tracked_entity(
                    rule, eid, self.hass.states.get(eid), prefix="primary_"
                )
                for eid in tracked
            )
            has_secondary = any(
                _rule_matches_tracked_entity(
                    rule, eid, self.hass.states.get(eid), prefix="secondary_"
                )
                for eid in tracked
            )
            return has_primary and has_secondary
        return any(
            _rule_matches_tracked_entity(rule, eid, self.hass.states.get(eid))
            for eid in tracked
        )

    def sync_active_core_quests_for_tracked(
        self, tracked: dict[str, str]
    ) -> bool:
        """Keep active core quests matched to devices the household actually tracks."""
        if not tracked:
            return False

        active: list[dict[str, Any]] = self._data["quests"]["active"]
        unlocked_ids = {
            str(u.get("id")) for u in self._data["quests"].get("unlocked", [])
        }
        llm_quests = [q for q in active if q.get("source") == "llm"]
        kept_core: list[dict[str, Any]] = []
        changed = False

        for quest in active:
            if quest.get("source") == "llm":
                continue
            rule = quest.get("rule") if isinstance(quest.get("rule"), dict) else {}
            cur_prog = int((quest.get("progress") or {}).get("current") or 0)
            if cur_prog > 0 or self._quest_is_completable_for_tracked(rule, tracked):
                kept_core.append(quest)
            else:
                changed = True

        existing_ids = {str(q.get("id")) for q in kept_core} | unlocked_ids
        for spec in CORE_DOMAIN_QUESTS:
            if len(kept_core) >= MAX_ACTIVE_CORE_QUESTS:
                break
            qid = str(spec["id"])
            if qid in existing_ids:
                continue
            if self._quest_is_completable_for_tracked(spec["rule"], tracked):
                kept_core.append(_instantiate_core_quest(spec))
                existing_ids.add(qid)
                changed = True

        if not kept_core:
            # Always guarantee universal quests if everything else was already unlocked
            for spec in CORE_DOMAIN_QUESTS:
                if self._quest_is_completable_for_tracked(spec["rule"], tracked):
                    kept_core.append(_instantiate_core_quest(spec))
                    changed = True
                if len(kept_core) >= 3:
                    break

        if changed:
            self._data["quests"]["active"] = kept_core + llm_quests
            self.bump_revision()
            self.schedule_debounced_save()
        return changed

    def shuffle_core_quests(self, tracked: dict[str, str]) -> list[dict[str, Any]]:
        """Rotate active core quests from the 10-quest pool matched to `tracked`."""
        active: list[dict[str, Any]] = self._data["quests"]["active"]
        llm_quests = [q for q in active if q.get("source") == "llm"]
        in_progress_core = [
            q
            for q in active
            if q.get("source") != "llm"
            and int((q.get("progress") or {}).get("current") or 0) > 0
        ]
        current_unstarted_ids = {
            str(q.get("id"))
            for q in active
            if q.get("source") != "llm"
            and int((q.get("progress") or {}).get("current") or 0) <= 0
        }
        unlocked_ids = {
            str(u.get("id")) for u in self._data["quests"].get("unlocked", [])
        }

        eligible_specs = [
            spec
            for spec in CORE_DOMAIN_QUESTS
            if (
                not tracked
                or self._quest_is_completable_for_tracked(spec["rule"], tracked)
            )
        ]
        if not eligible_specs:
            eligible_specs = list(CORE_DOMAIN_QUESTS)

        self._shuffle_cursor = (self._shuffle_cursor + 2) % max(1, len(eligible_specs))
        rotated_pool = (
            eligible_specs[self._shuffle_cursor :]
            + eligible_specs[: self._shuffle_cursor]
        )

        # Prefer fresh quests not currently visible & not yet unlocked, then recycle eligible
        fresh_first = sorted(
            rotated_pool,
            key=lambda s: (
                1 if str(s["id"]) in current_unstarted_ids else 0,
                1 if str(s["id"]) in unlocked_ids else 0,
            ),
        )

        chosen: list[dict[str, Any]] = list(in_progress_core)
        chosen_ids = {str(q.get("id")) for q in chosen}
        target_count = min(MAX_ACTIVE_CORE_QUESTS, max(3, len(eligible_specs)))

        for spec in fresh_first:
            if len(chosen) >= target_count:
                break
            qid = str(spec["id"])
            if qid in chosen_ids:
                continue
            chosen.append(_instantiate_core_quest(spec))
            chosen_ids.add(qid)

        self._data["quests"]["active"] = chosen + llm_quests
        self.bump_revision()
        self.schedule_debounced_save()
        return chosen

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
                    "last_spark_pulse_date": str(
                        house_raw.get("last_spark_pulse_date") or ""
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
                        {str(k): float(v) for k, v in local_cd.items() if isinstance(v, (int, float))}
                        if isinstance(local_cd, dict)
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
                                "how_to_complete": str(
                                    sdata.get("how_to_complete")
                                    or sdata.get("description")
                                    or ""
                                ),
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
                if not chat_raw:
                    chat_raw = _build_initial_welcome_chat(now_iso)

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

    async def async_save_almanac(self) -> None:
        """Persist `home_chronicle.almanac` immediately (called once daily at midnight)."""
        if self._unloaded:
            return
        async with self._lock:
            if self._unloaded:
                return
            await self._almanac_store.async_save(self._almanac)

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

    def reset_daily_aggregates(self) -> None:
        """Reset `daily_aggregates` to clean day-zero counters (e.g. after >48h freeze)."""
        self._data["daily_aggregates"] = _default_daily_aggregates()

    def record_almanac_snapshot(self, snapshot_date: date | datetime) -> dict[str, Any]:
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

    def _build_tracked_device_snapshot(
        self, tracked_map: dict[str, str]
    ) -> list[dict[str, str]]:
        devices: list[dict[str, str]] = []
        for ent_id, alias in tracked_map.items():
            st = self.hass.states.get(ent_id)
            cur_val = str(st.state) if st is not None else "unknown"
            devices.append(
                {
                    "entity_id": ent_id,
                    "alias": str(alias or ent_id),
                    "state": cur_val,
                    "icon": resolve_entity_icon(ent_id, st),
                }
            )
        return devices

    def _enrich_streak_for_ui(
        self,
        sid: str,
        raw_streak: dict[str, Any],
        tracked_map: dict[str, str],
        now_dt: datetime,
    ) -> dict[str, Any]:
        """Attach explicit `how_to_complete`, `status_label`, and `matched_devices` to a streak."""
        enriched = copy.deepcopy(raw_streak)
        spec = _STREAK_SPEC_BY_ID.get(sid, {})
        stype = str(enriched.get("type") or spec.get("type") or "habit")

        matched: list[dict[str, str]] = []
        for ent_id, alias in tracked_map.items():
            st = self.hass.states.get(ent_id)
            if not streak_matches_entity(spec, ent_id, st):
                continue
            matched.append(
                {
                    "entity_id": ent_id,
                    "alias": str(alias or ent_id),
                    "state": str(st.state) if st is not None else "unknown",
                    "icon": resolve_entity_icon(ent_id, st),
                }
            )

        how_to = str(
            enriched.get("how_to_complete")
            or spec.get("how_to_complete")
            or enriched.get("description")
            or ""
        )
        win_start = str(spec.get("window_start") or "")
        win_end = str(spec.get("window_end") or "")

        if stype == "habit":
            completed_today = bool(enriched.get("completed_today"))
            win_open = (
                _is_clock_in_window(now_dt, win_start, win_end)
                if win_start and win_end
                else True
            )
            if completed_today:
                status_label = "Done Today"
                status_tone = "success"
            elif win_open and win_start and win_end:
                status_label = f"Open · {win_start}–{win_end}"
                status_tone = "active"
            elif win_start and win_end:
                status_label = f"{win_start}–{win_end}"
                status_tone = "idle"
            else:
                status_label = "Pending Today"
                status_tone = "idle"
        else:
            if enriched.get("violated_today"):
                status_label = "Broken Today"
                status_tone = "error"
            else:
                status_label = "Safe Today"
                status_tone = "success"

        device_summary = _format_device_names(
            matched, "Add a matching device in AI & Household Setup"
        )
        status_detail = (
            f" ({enriched['last_broken_reason']})"
            if enriched.get("violated_today") and enriched.get("last_broken_reason")
            else (" (+1d at midnight if kept safe)" if status_label == "Safe Today" else "")
        )
        steps = [
            f"Objective: {how_to}",
            f"Watched devices: {device_summary}",
            f"Today's status: {status_label}{status_detail}",
        ]

        enriched["how_to_complete"] = how_to
        enriched["matched_devices"] = matched[:8]
        enriched["status_label"] = status_label
        enriched["status_tone"] = status_tone
        enriched["steps"] = steps
        return enriched

    def _enrich_quest_for_ui(
        self,
        raw_quest: dict[str, Any],
        tracked_map: dict[str, str],
        streaks_map: dict[str, Any],
        now_dt: datetime,
    ) -> dict[str, Any]:
        """Attach deterministic `how_to_complete`, `matched_devices`, and human `progress_label`."""
        quest = copy.deepcopy(raw_quest)
        qid = str(quest.get("id") or "")
        core_spec = _CORE_QUEST_SPEC_BY_ID.get(qid, {})
        rule = quest.get("rule") if isinstance(quest.get("rule"), dict) else {}
        primitive = str(rule.get("primitive") or "")
        allow_pulse = bool(rule.get("allow_spark_pulse"))

        matched: list[dict[str, str]] = []
        secondary_matched: list[dict[str, str]] = []

        for ent_id, alias in tracked_map.items():
            st = self.hass.states.get(ent_id)
            info = {
                "entity_id": ent_id,
                "alias": str(alias or ent_id),
                "state": str(st.state) if st is not None else "unknown",
                "icon": resolve_entity_icon(ent_id, st),
            }
            if primitive == PRIMITIVE_STATE_CORRELATION:
                if _rule_matches_tracked_entity(rule, ent_id, st, prefix="primary_"):
                    matched.append(info)
                if _rule_matches_tracked_entity(rule, ent_id, st, prefix="secondary_"):
                    secondary_matched.append(info)
            elif primitive != PRIMITIVE_STREAK_DAYS:
                if _rule_matches_tracked_entity(rule, ent_id, st):
                    matched.append(info)

        raw_cur = max(0, int((quest.get("progress") or {}).get("current") or 0))
        raw_tgt = max(1, int((quest.get("progress") or {}).get("target") or 1))
        progress_pct = min(100, round((raw_cur / raw_tgt) * 100))
        progress_label = f"{raw_cur} / {raw_tgt}"
        how_to = str(quest.get("how_to_complete") or core_spec.get("how_to_complete") or "")

        if allow_pulse:
            dev_names = _format_device_names(matched, "")
            how_to = (
                f"Tap the Spark Pulse button in the toolbar, or trigger {dev_names} once."
                if dev_names
                else "Tap the Spark Pulse button in the toolbar above to claim +75 XP."
            )
            progress_label = "Ready · Tap Spark Pulse" if raw_cur == 0 else f"{raw_cur} / {raw_tgt}"

        elif primitive == PRIMITIVE_COUNT_IN_WINDOW:
            count_tgt = max(1, int(rule.get("count") or raw_tgt))
            win_str = _format_duration_human(float(rule.get("window_sec") or 3600.0))
            to_states = rule.get("to_states")
            state_hint = ""
            if isinstance(to_states, list) and to_states:
                joined = "/".join(str(s) for s in to_states[:3])
                state_hint = f" ({joined})"
            elif isinstance(rule.get("target_state"), str) and rule["target_state"]:
                state_hint = f" to '{rule['target_state']}'"
            dev_names = _format_device_names(matched, "matching tracked devices")
            if matched or not how_to:
                how_to = f"Trigger {dev_names}{state_hint} {count_tgt} times within {win_str}."
            progress_pct = min(100, round((raw_cur / count_tgt) * 100))
            progress_label = f"{raw_cur} / {count_tgt} events · {win_str} window"

        elif primitive == PRIMITIVE_DURATION_EXCEEDED:
            dur_sec = max(1.0, float(rule.get("duration_sec") or 3600.0))
            target_st = str(rule.get("target_state") or "on").strip().lower()
            best_elapsed = float(raw_cur)
            for item in matched:
                st_obj = self.hass.states.get(item["entity_id"])
                if st_obj is not None and str(st_obj.state).strip().lower() == target_st:
                    lc = st_obj.last_changed or now_dt
                    elapsed = max(0.0, (now_dt - lc).total_seconds())
                    best_elapsed = max(best_elapsed, min(dur_sec, elapsed))
            dur_human = _format_duration_human(dur_sec)
            dev_names = _format_device_names(matched, "a tracked device")
            if matched or not how_to:
                how_to = f"Keep {dev_names} in '{target_st}' state continuously for {dur_human}."
            progress_pct = min(100, round((best_elapsed / dur_sec) * 100))
            if dur_sec >= 60:
                cur_min = int(best_elapsed // 60)
                tgt_min = max(1, round(dur_sec / 60))
                progress_label = f"{cur_min} / {tgt_min} min '{target_st}'"
            else:
                progress_label = f"{int(best_elapsed)} / {int(dur_sec)} sec '{target_st}'"

        elif primitive == PRIMITIVE_TIME_WINDOW_EVENT:
            start_t = str(rule.get("start_time") or "05:30")
            end_t = str(rule.get("end_time") or "10:30")
            open_now = _is_clock_in_window(now_dt, start_t, end_t)
            dev_names = _format_device_names(matched, "a tracked device")
            to_states = rule.get("to_states")
            action_phrase = (
                f"Set {dev_names} to {'/'.join(str(s) for s in to_states[:3])}"
                if isinstance(to_states, list) and to_states
                else f"Trigger {dev_names}"
            )
            how_to = f"{action_phrase} between {start_t} and {end_t}."
            progress_label = (
                f"Window Open Now ({start_t}–{end_t})"
                if open_now
                else f"Window {start_t}–{end_t}"
            )

        elif primitive == PRIMITIVE_STATE_CORRELATION:
            sec_target = str(rule.get("secondary_state") or "off").strip().lower()
            prim_state = str(rule.get("primary_state") or "").strip()
            prim_names = _format_device_names(matched, "tracked climate/primary device")
            sec_names = _format_device_names(secondary_matched, "tracked door/window")
            prim_action = (
                f"set {prim_names} to '{prim_state}'"
                if prim_state
                else f"adjust or run {prim_names}"
            )
            how_to = f"While {sec_names} is '{sec_target}', {prim_action}."
            sec_ready = any(
                str(d.get("state") or "").strip().lower() == sec_target
                for d in secondary_matched
            )
            progress_label = (
                f"Prerequisite met ('{sec_target}') · Trigger primary"
                if sec_ready
                else f"Waiting for {sec_names} = '{sec_target}'"
            )

        elif primitive == PRIMITIVE_STREAK_DAYS:
            tgt_days = max(1, int(rule.get("target_days") or raw_tgt))
            sid = str(rule.get("streak_id") or "any")
            if sid == "any":
                cur_days = max(
                    (
                        int(s.get("current") or 0)
                        for s in streaks_map.values()
                        if isinstance(s, dict)
                    ),
                    default=0,
                )
                streak_name = "any household streak"
            else:
                s_obj = streaks_map.get(sid) or {}
                cur_days = int(s_obj.get("current") or 0)
                streak_name = str(s_obj.get("title") or sid)
            cur_clamped = min(tgt_days, max(raw_cur, cur_days))
            how_to = f"Reach {tgt_days} consecutive days on {streak_name} (rolls over at midnight)."
            quest["progress"] = {"current": cur_clamped, "target": tgt_days}
            progress_pct = min(100, round((cur_clamped / tgt_days) * 100))
            progress_label = f"{cur_clamped} / {tgt_days} streak days"

        if not how_to:
            how_to = str(quest.get("flavor") or "Complete the household trigger condition.")

        all_devices = matched + [
            d for d in secondary_matched if d["entity_id"] not in {m["entity_id"] for m in matched}
        ]
        is_completable = (
            allow_pulse
            or primitive == PRIMITIVE_STREAK_DAYS
            or (
                bool(matched) and bool(secondary_matched)
                if primitive == PRIMITIVE_STATE_CORRELATION
                else bool(matched)
            )
        )

        device_step = (
            "Eligible devices: Any tracked device or Spark Pulse button"
            if allow_pulse and not all_devices
            else (
                "Eligible devices: Automatically tracks your household streaks above"
                if primitive == PRIMITIVE_STREAK_DAYS
                else (
                    f"Eligible devices in your home: {_format_device_names(all_devices, 'None tracked yet — open AI & Household Setup to add one')}"
                )
            )
        )

        quest["how_to_complete"] = how_to
        quest["matched_devices"] = all_devices[:8]
        quest["is_completable"] = is_completable
        quest["progress_pct"] = progress_pct
        quest["progress_label"] = progress_label
        quest["steps"] = [
            f"How to complete: {how_to}",
            device_step,
            f"Live progress: {progress_label} (+{int(quest.get('xp') or 100)} XP reward)",
        ]
        return quest

    def get_state_for_user(
        self,
        user_id: str | None = None,
        *,
        include_roasts: bool = True,
        quiet_hours_active: bool | None = None,
    ) -> dict[str, Any]:
        """Return a complete UI-ready snapshot of HomeChronicle state."""
        del user_id
        cfg = self._runtime_config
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
        in_reserve = calls_used >= int(daily_cap * PRIORITY_RESERVE_RATIO)

        xp = int(self._data["house"].get("xp") or 0)
        level, xp_to_next, house_title = compute_level_from_xp(xp)

        tracked_map = (
            {str(k).strip(): str(v) for k, v in cfg.get(CONF_TRACKED_ENTITIES, {}).items() if str(k).strip()}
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
            tracked_map, manual_cast, auto_cast=auto_cast
        )
        configured_agent = str(cfg.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        available_agents = async_discover_conversation_agents(
            self.hass, configured_agent_id=configured_agent or None
        )
        selectable_map = async_list_selectable_entities(
            self.hass, include_existing=tracked_map
        )
        selected_items = [
            {
                "entity_id": eid,
                "label": selectable_map.get(eid, alias or eid),
                "selected": True,
            }
            for eid, alias in tracked_map.items()
        ]
        unselected_items = [
            {
                "entity_id": eid,
                "label": lbl,
                "selected": False,
            }
            for eid, lbl in selectable_map.items()
            if eid not in tracked_map
        ]
        selectable_cap = max(80, len(selected_items))
        selectable_list = (selected_items + unselected_items)[:selectable_cap]

        raw_streaks = self._data.get("streaks", {})
        enriched_streaks = {
            sid: self._enrich_streak_for_ui(sid, sdata, tracked_map, now_dt)
            for sid, sdata in raw_streaks.items()
            if isinstance(sdata, dict)
        }

        enriched_active_quests = [
            self._enrich_quest_for_ui(q, tracked_map, raw_streaks, now_dt)
            for q in self._data["quests"].get("active", [])
            if isinstance(q, dict)
        ]

        chat_messages = [
            copy.deepcopy(msg)
            for msg in self._data.get("group_chat", [])
            if not msg.get("dismissed", False)
            and (include_roasts or not msg.get("is_roast", False))
        ]

        spark_claimed_today = (
            str(self._data["house"].get("last_spark_pulse_date") or "") == today_str
        )
        has_starter_spark = any(
            str(q.get("id")) == "core_first_spark" for q in enriched_active_quests
        )

        return {
            "revision": self._data["revision"],
            "global_settings": copy.deepcopy(self._data["global_settings"]),
            "card_settings": copy.deepcopy(self._data.get("card_settings", {})),
            "house": {
                "name": str(cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME),
                "operating_mode": str(
                    cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE
                ),
                "conversation_agent_id": configured_agent or None,
                "narrator_persona": str(
                    cfg.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA
                ),
                "xp": xp,
                "level": level,
                "xp_to_next_level": xp_to_next,
                "title": house_title,
                "tracked_count": len(tracked_map),
                "cast_count": len(effective_cast),
                "spark_pulse_ready": has_starter_spark or not spark_claimed_today,
                "last_midnight_rollover": self._data["house"].get(
                    "last_midnight_rollover"
                ),
            },
            "setup": {
                "operating_mode": str(
                    cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE
                ),
                "conversation_agent_id": configured_agent,
                "available_agents": available_agents,
                "narrator_persona": str(
                    cfg.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA
                ),
                "custom_persona_prompt": str(
                    cfg.get(CONF_CUSTOM_PERSONA_PROMPT) or ""
                ),
                "auto_cast_appliances": auto_cast,
                "tracked_devices": self._build_tracked_device_snapshot(tracked_map),
                "selectable_entities": selectable_list,
                "cast_members": effective_cast,
                "setup_banner_dismissed": bool(
                    self._data["global_settings"].get("setup_banner_dismissed", False)
                ),
            },
            "budget": {
                "date": today_str,
                "daily_cap": daily_cap,
                "llm_calls_used": calls_used,
                "remaining": remaining,
                "in_priority_reserve": in_reserve,
                "quiet_hours_active": resolved_quiet,
                "last_banter_ts": self._data["budget"].get("last_banter_ts"),
            },
            "streaks": enriched_streaks,
            "quests": {
                "active": enriched_active_quests,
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
        """Execute an atomic, `op_id`-deduplicated state mutation for authorized household users."""
        await self.async_load()
        user_id = user.id if user else None
        is_admin = bool(user and user.is_admin)

        async with self._mutate_lock:
            if op_id and op_id in self._processed_ops:
                return (
                    self.get_state_for_user(user_id),
                    {"deduplicated": True, "op_id": op_id},
                )

            admin_control_only = bool(
                self._data["global_settings"].get("admin_control_only")
            )

            if action in self._action_handlers:
                if admin_control_only and not is_admin:
                    raise Unauthorized
                meta = await self._action_handlers[action](
                    payload=payload, user=user, is_admin=is_admin
                )
                if op_id:
                    self._processed_ops.append(op_id)
                    self._data["processed_ops"] = list(self._processed_ops)
                    self.schedule_debounced_save()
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
                    if payload.get("reset_admin_lock_override"):
                        self._data["global_settings"]["admin_lock"] = True
                        self._data["global_settings"]["admin_lock_overridden"] = False
                    elif "admin_lock" in payload:
                        self._data["global_settings"]["admin_lock"] = bool(
                            payload["admin_lock"]
                        )
                        self._data["global_settings"]["admin_lock_overridden"] = True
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
                    if not is_admin:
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
                    if admin_control_only and not is_admin:
                        raise Unauthorized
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
                    if admin_control_only and not is_admin:
                        raise Unauthorized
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

                if save_immediately and not self._unloaded:
                    await self._store.async_save(self._data)
                    self._dirty = False
                else:
                    self.schedule_debounced_save()

                snapshot = self.get_state_for_user(user_id)

        self.notify_subscribers()
        return snapshot, {"revision": snapshot["revision"], **meta_extra}
