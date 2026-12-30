"""Redacted diagnostics export for HomeChronicle."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .config_flow import merge_entry_config
from .const import (
    CONF_AUTO_CAST_APPLIANCES,
    CONF_BATCH_WINDOW_SEC,
    CONF_CAST_MEMBERS,
    CONF_CHRONICLE_CHIME_IN,
    CONF_CONVERSATION_AGENT_ID,
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_DAILY_LLM_CAP,
    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
    CONF_LLM_TIMEOUT_SEC,
    CONF_NARRATOR_PERSONA,
    CONF_NOTIFY_TARGET,
    CONF_OPERATING_MODE,
    CONF_PER_ENTITY_COOLDOWN_MIN,
    CONF_PERSON_PRIVACY,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DOMAIN,
    VERSION,
)
from .storage import HomeChronicleStoreManager

TO_REDACT: set[str] = {
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_NOTIFY_TARGET,
    "custom_persona_prompt",
}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: ConfigEntry
) -> dict[str, Any]:
    """Return redacted state summary, budget counters, and active rules (no private prompts)."""
    cfg = merge_entry_config(entry)
    runtime = getattr(entry, "runtime_data", None)
    domain_data = hass.data.get(DOMAIN) or {}
    store: HomeChronicleStoreManager | None = (
        getattr(runtime, "manager", None) or domain_data.get("manager")
    )

    tracked = cfg.get(CONF_TRACKED_ENTITIES)
    tracked_count = len(tracked) if isinstance(tracked, dict) else 0
    tracked_domains: dict[str, int] = {}
    if isinstance(tracked, dict):
        for ent_id in tracked:
            dom = str(ent_id).split(".", 1)[0]
            tracked_domains[dom] = tracked_domains.get(dom, 0) + 1

    person_privacy = cfg.get(CONF_PERSON_PRIVACY)
    tier_counts: dict[str, int] = {}
    if isinstance(person_privacy, dict):
        for tier in person_privacy.values():
            tier_counts[str(tier)] = tier_counts.get(str(tier), 0) + 1

    cast_members = cfg.get(CONF_CAST_MEMBERS)
    cast_count = len(cast_members) if isinstance(cast_members, list) else 0

    state_summary: dict[str, Any] = {}
    if store is not None:
        raw = store.data
        active_quests = [
            {
                "id": q.get("id"),
                "source": q.get("source"),
                "xp": q.get("xp"),
                "rarity": q.get("rarity"),
                "primitive": (q.get("rule") or {}).get("primitive"),
                "progress": q.get("progress"),
            }
            for q in raw.get("quests", {}).get("active", [])
            if isinstance(q, dict)
        ]
        streaks_summary = {
            sid: {
                "type": s.get("type"),
                "current": s.get("current"),
                "best": s.get("best"),
                "violated_today": s.get("violated_today"),
                "completed_today": s.get("completed_today"),
            }
            for sid, s in (raw.get("streaks") or {}).items()
            if isinstance(s, dict)
        }
        state_summary = {
            "revision": raw.get("revision"),
            "house": raw.get("house"),
            "budget": {
                "date": raw.get("budget", {}).get("date"),
                "llm_calls_used": raw.get("budget", {}).get("llm_calls_used"),
                "last_banter_ts": raw.get("budget", {}).get("last_banter_ts"),
                "cooldown_entities_count": len(
                    raw.get("budget", {}).get("entity_cooldowns") or {}
                ),
            },
            "streaks": streaks_summary,
            "active_rules": active_quests,
            "unlocked_achievements_count": len(
                raw.get("quests", {}).get("unlocked", [])
            ),
            "group_chat_buffer_size": len(raw.get("group_chat", [])),
            "almanac_days_recorded": len(store.almanac.get("days", {})),
        }

    raw_prompt = str(cfg.get(CONF_CUSTOM_PERSONA_PROMPT) or "")
    payload = {
        "version": VERSION,
        "config_summary": {
            "operating_mode": cfg.get(CONF_OPERATING_MODE),
            "has_conversation_agent": bool(cfg.get(CONF_CONVERSATION_AGENT_ID)),
            "narrator_persona": cfg.get(CONF_NARRATOR_PERSONA),
            "custom_persona_prompt_configured": bool(raw_prompt),
            "custom_persona_prompt": raw_prompt or "not_configured",
            "quiet_hours_start": cfg.get(CONF_QUIET_HOURS_START),
            "quiet_hours_end": cfg.get(CONF_QUIET_HOURS_END),
            "has_notify_target": bool(cfg.get(CONF_NOTIFY_TARGET)),
            "tracked_entities_count": tracked_count,
            "tracked_domains": tracked_domains,
            "person_privacy_tier_counts": tier_counts,
            "cast_members_count": cast_count,
            "auto_cast_appliances": bool(
                cfg.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
            ),
            "chronicle_chime_in": cfg.get(CONF_CHRONICLE_CHIME_IN),
            "daily_llm_cap": cfg.get(CONF_DAILY_LLM_CAP),
            "global_banter_cooldown_min": cfg.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN),
            "per_entity_cooldown_min": cfg.get(CONF_PER_ENTITY_COOLDOWN_MIN),
            "batch_window_sec": cfg.get(CONF_BATCH_WINDOW_SEC),
            "llm_timeout_sec": cfg.get(CONF_LLM_TIMEOUT_SEC),
        },
        "state_summary": state_summary,
    }
    return async_redact_data(payload, TO_REDACT)
