"""Smart Major-Appliance Auto-Discovery, Agent Detection, and Cast Resolution for HomeChronicle."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import entity_registry as er

from .const import (
    AUTO_CAST_ARCHETYPES,
    DEFAULT_CAST_MEMBERS_CAP,
    DISCOVERY_APPLIANCE_KEYWORDS,
    DISCOVERY_BINARY_SENSOR_CLASSES,
    DISCOVERY_COVER_CLASSES,
    DISCOVERY_EXCLUDED_SUBSTRINGS,
    DISCOVERY_MAX_PRESELECTED,
    MAX_CAST_MEMBERS,
    POWER_ACTIVE_MIN_W,
)

_ACTIVE_STRING_STATES: frozenset[str] = frozenset(
    {
        "on",
        "open",
        "opening",
        "closing",
        "unlocked",
        "playing",
        "buffering",
        "cleaning",
        "mowing",
        "returning",
        "running",
        "washing",
        "drying",
        "rinse",
        "rinsing",
        "spin",
        "spinning",
        "heating",
        "cooling",
        "brewing",
        "cooking",
        "preheating",
        "active",
        "in_use",
        "detected",
    }
)


@dataclass(slots=True)
class DiscoveredEntity:
    """Represent a candidate Home Assistant entity evaluated by auto-discovery."""

    entity_id: str
    friendly_name: str
    domain: str
    device_class: str
    priority_rank: int


def _extract_entity_category(reg_entry: Any) -> str:
    """Return lowercase entity_category string (`diagnostic`, `config`, or ``)."""
    if reg_entry is None:
        return ""
    cat = getattr(reg_entry, "entity_category", None)
    if cat is None:
        return ""
    val = getattr(cat, "value", cat)
    return str(val or "").strip().lower()


def _resolve_device_class(state: State, reg_entry: Any) -> str:
    """Resolve effective device_class from live state attributes or entity registry."""
    attr_dc = (
        state.attributes.get("device_class") if state and state.attributes else None
    )
    if attr_dc:
        return str(attr_dc).strip().lower()
    if reg_entry is not None:
        for attr_name in ("device_class", "original_device_class"):
            reg_dc = getattr(reg_entry, attr_name, None)
            if reg_dc:
                return str(reg_dc).strip().lower()
    return ""


def _resolve_friendly_name(
    entity_id: str, state: State | None, reg_entry: Any
) -> str:
    """Return a clean human-friendly label for `entity_id`."""
    if state is not None and state.attributes:
        fn = state.attributes.get("friendly_name")
        if isinstance(fn, str) and fn.strip():
            return fn.strip()
    if reg_entry is not None:
        for attr_name in ("name", "original_name"):
            nm = getattr(reg_entry, attr_name, None)
            if isinstance(nm, str) and nm.strip():
                return nm.strip()
    object_id = entity_id.split(".", 1)[-1] if "." in entity_id else entity_id
    return object_id.replace("_", " ").strip().title() or entity_id


def infer_effective_device_class(entity_id: str, state: State | None) -> str:
    """Return explicit `device_class`, or infer portal/power/energy class when omitted."""
    if state is not None and state.attributes:
        raw_dc = state.attributes.get("device_class")
        if isinstance(raw_dc, str) and raw_dc.strip():
            return raw_dc.strip().lower()

    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    if domain == "sensor" and state is not None and state.attributes:
        unit = str(state.attributes.get("unit_of_measurement") or "").strip()
        if unit in {"W", "kW", "mW", "MW"}:
            return "power"
        if unit in {"Wh", "kWh", "MWh"}:
            return "energy"
    if domain == "cover":
        fn = (
            str(state.attributes.get("friendly_name") or "")
            if state is not None and state.attributes
            else ""
        )
        hay = f"{entity_id} {fn}".lower()
        if "garage" in hay:
            return "garage"
        if "gate" in hay:
            return "gate"
        if "door" in hay:
            return "door"
    return ""


def resolve_entity_icon(entity_id: str, state: State | None = None) -> str:
    """Return an MDI icon string for `entity_id` based on state attributes or archetype."""
    if state is not None and state.attributes:
        raw_icon = state.attributes.get("icon")
        if isinstance(raw_icon, str) and raw_icon.strip().startswith("mdi:"):
            return raw_icon.strip()
    auto_arch = build_auto_cast_member(
        entity_id,
        str(state.attributes.get("friendly_name") or "")
        if state is not None and state.attributes
        else "",
        state,
    )
    arch_icon = str(auto_arch.get("avatar") or "")
    if arch_icon.startswith("mdi:"):
        return arch_icon
    return "mdi:robot-happy-outline"


def is_entity_currently_active(entity_id: str, state: State | None) -> bool:
    """Return True when `entity_id` is actively running, open, unlocked, or drawing active power."""
    if state is None:
        return False
    raw_val = str(state.state or "").strip().lower()
    if raw_val in {"", "unavailable", "unknown", "off", "closed", "locked", "idle", "standby", "paused", "docked"}:
        return False

    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    if domain == "weather":
        return False

    if domain == "climate":
        hvac_action = str(state.attributes.get("hvac_action") or "").strip().lower()
        if hvac_action:
            return hvac_action in {"heating", "cooling", "drying", "fan", "preheating"}
        return raw_val in {"heat", "cool", "heat_cool", "auto", "dry", "fan_only"}

    if domain == "sensor":
        dc = infer_effective_device_class(entity_id, state)
        unit = str(state.attributes.get("unit_of_measurement") or "").strip().lower()
        if dc == "power" or unit in {"w", "kw"}:
            try:
                watts = float(state.state) * (1000.0 if unit == "kw" else 1.0)
                return watts >= POWER_ACTIVE_MIN_W
            except (TypeError, ValueError):
                return False
        return raw_val in _ACTIVE_STRING_STATES

    return raw_val in _ACTIVE_STRING_STATES


def format_entity_live_status(entity_id: str, state: State | None) -> str:
    """Return a concise human-readable live status string for UI chips and LLM prompts."""
    if state is None:
        return "offline"
    raw_val = str(state.state or "unknown").strip()
    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""

    if domain == "climate":
        action = str(state.attributes.get("hvac_action") or "").strip()
        cur_temp = state.attributes.get("current_temperature")
        set_temp = state.attributes.get("temperature")
        parts = [raw_val]
        if action and action.lower() != raw_val.lower():
            parts.append(action)
        if cur_temp is not None:
            parts.append(f"{cur_temp}°")
        elif set_temp is not None:
            parts.append(f"set {set_temp}°")
        return " · ".join(parts)

    if domain == "media_player" and raw_val.lower() == "playing":
        media_title = str(state.attributes.get("media_title") or "").strip()
        if media_title:
            return f"playing · {media_title[:32]}"

    unit = str(state.attributes.get("unit_of_measurement") or "").strip()
    if unit:
        return f"{raw_val} {unit}"
    return raw_val


def is_hard_excluded(
    entity_id: str, state: State | None, reg_entry: Any = None
) -> bool:
    """Return True if an entity must be excluded from automatic cast discovery."""
    if not entity_id or "." not in entity_id:
        return True

    if reg_entry is not None:
        if getattr(reg_entry, "disabled_by", None) is not None:
            return True
        if getattr(reg_entry, "hidden_by", None) is not None:
            return True
        if _extract_entity_category(reg_entry) in {"diagnostic", "config"}:
            return True

    if state is None:
        return True

    st_val = str(state.state or "").strip().lower()
    if st_val in {"", "unavailable", "unknown"}:
        return True

    dc = _resolve_device_class(state, reg_entry)
    if dc in {"motion", "battery"}:
        return True

    haystack = (
        f"{entity_id} {_resolve_friendly_name(entity_id, state, reg_entry)}".lower()
    )
    if "battery" in haystack:
        return True
    for noisy in DISCOVERY_EXCLUDED_SUBSTRINGS:
        if noisy in haystack:
            return True

    return False


def _score_included_entity(
    entity_id: str,
    state: State,
    reg_entry: Any,
) -> DiscoveredEntity | None:
    """Score candidate household entities so the top ~10-20 form a balanced appliance cast.

    Priority ranking:
      1: `climate` (thermostats & HVAC zones)
      2: `vacuum`, `lawn_mower`, `water_heater` (major autonomous & utility appliances)
      3: `lock` (smart deadbolts)
      4: `cover` (`garage`, `gate`, `door` entryways)
      5: Major appliances across `sensor`, `binary_sensor`, `switch`, `select`
         matching `DISCOVERY_APPLIANCE_KEYWORDS` (fridges, washers, dryers, dishwashers,
         ovens, coffee/espresso machines, EV chargers, purifiers)
      6: `binary_sensor` (`door`, `window`, `garage_door`, `moisture`, `smoke`, `running`)
      7: `fan`, `humidifier` (air circulation & comfort)
      8: `media_player` (up to 3 primary TVs/speakers)
      9: Whole-home `sensor` (`power` / `energy`) & `weather` (1 rooftop weather reporter)
     10: `light`, `switch`, and motorized shade/blind `cover` entities
    """
    domain = entity_id.split(".", 1)[0].lower()
    dc = _resolve_device_class(state, reg_entry)
    friendly = _resolve_friendly_name(entity_id, state, reg_entry)
    haystack = f"{entity_id} {friendly}".lower()

    if domain == "climate":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 1)

    if domain in {"vacuum", "lawn_mower", "water_heater"}:
        return DiscoveredEntity(entity_id, friendly, domain, dc, 2)

    if domain == "lock":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 3)

    if domain == "cover":
        if dc in {"garage", "gate", "door"} or any(
            k in haystack for k in ("garage", "gate", "door")
        ):
            return DiscoveredEntity(entity_id, friendly, domain, dc or "door", 4)
        if dc in DISCOVERY_COVER_CLASSES:
            return DiscoveredEntity(entity_id, friendly, domain, dc, 10)
        return None

    has_appliance_kw = any(kw in haystack for kw in DISCOVERY_APPLIANCE_KEYWORDS)

    if domain == "sensor":
        unit = str(state.attributes.get("unit_of_measurement") or "").strip().lower()
        is_power = dc == "power" or unit in {"w", "kw"}
        is_energy = dc == "energy" or unit in {"kwh", "wh"}
        is_string_cycle = not unit and not _looks_numeric(state.state)
        if has_appliance_kw and (is_power or is_string_cycle):
            return DiscoveredEntity(
                entity_id, friendly, domain, "power" if is_power else (dc or "enum"), 5
            )
        if is_power or is_energy:
            return DiscoveredEntity(
                entity_id, friendly, domain, "power" if is_power else "energy", 9
            )
        return None

    if domain == "select":
        if has_appliance_kw:
            return DiscoveredEntity(entity_id, friendly, domain, dc, 5)
        return None

    if domain == "binary_sensor":
        if has_appliance_kw:
            return DiscoveredEntity(entity_id, friendly, domain, dc, 5)
        if dc in DISCOVERY_BINARY_SENSOR_CLASSES:
            return DiscoveredEntity(entity_id, friendly, domain, dc, 6)
        return None

    if domain in {"fan", "humidifier"}:
        return DiscoveredEntity(entity_id, friendly, domain, dc, 7)

    if domain == "media_player":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 8)

    if domain == "weather":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 9)

    if domain == "switch":
        rank = 5 if has_appliance_kw else 10
        return DiscoveredEntity(entity_id, friendly, domain, dc, rank)

    if domain == "light":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 10)

    return None


def _looks_numeric(raw_val: Any) -> bool:
    try:
        float(raw_val)
        return True
    except (TypeError, ValueError):
        return False


def _safe_entity_registry(hass: HomeAssistant) -> Any:
    """Obtain the HA entity registry if initialized, returning None in minimal test mocks."""
    try:
        return er.async_get(hass)
    except Exception:
        return None


def async_discover_tracked_entities(
    hass: HomeAssistant,
    *,
    cap: int = DISCOVERY_MAX_PRESELECTED,
) -> dict[str, str]:
    """Run Include -> Hard Exclude -> Top-20 Priority Cap discovery returning `entity_id -> friendly_name`."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    candidates: list[DiscoveredEntity] = []
    media_count = 0
    weather_count = 0

    all_states = sorted(hass.states.async_all(), key=lambda st: st.entity_id)
    for state in all_states:
        ent_id = state.entity_id
        if ent_id.startswith("home_chronicle.") or ".home_chronicle_" in ent_id:
            continue
        reg_entry = reg_entries.get(ent_id)
        if is_hard_excluded(ent_id, state, reg_entry):
            continue
        scored = _score_included_entity(ent_id, state, reg_entry)
        if scored is None:
            continue
        if scored.domain == "media_player":
            if media_count >= 3:
                continue
            media_count += 1
        elif scored.domain == "weather":
            if weather_count >= 1:
                continue
            weather_count += 1
        candidates.append(scored)

    candidates.sort(key=lambda item: (item.priority_rank, item.entity_id))
    limited = candidates[: max(1, int(cap))]
    return {item.entity_id: item.friendly_name for item in limited}


def async_list_selectable_entities(
    hass: HomeAssistant,
    *,
    include_existing: dict[str, str] | None = None,
    precomputed_discovered: dict[str, str] | None = None,
) -> dict[str, str]:
    """Return `entity_id -> label` options with auto-discovered major appliances listed first."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    discovered = (
        precomputed_discovered
        if precomputed_discovered is not None
        else async_discover_tracked_entities(hass, cap=DISCOVERY_MAX_PRESELECTED)
    )
    options: dict[str, str] = {}

    for ent_id, alias in discovered.items():
        auto_cast = build_auto_cast_member(ent_id, alias, hass.states.get(ent_id))
        role = auto_cast.get("role") or "Cast"
        options[ent_id] = f"{alias} — {role} ({ent_id})"

    allowed_manual_domains = {
        "binary_sensor",
        "climate",
        "cover",
        "fan",
        "humidifier",
        "lawn_mower",
        "light",
        "lock",
        "media_player",
        "select",
        "sensor",
        "switch",
        "vacuum",
        "water_heater",
        "weather",
    }
    for state in sorted(hass.states.async_all(), key=lambda st: st.entity_id):
        ent_id = state.entity_id
        if ent_id in options or ".home_chronicle_" in ent_id:
            continue
        domain = ent_id.split(".", 1)[0].lower()
        if domain not in allowed_manual_domains:
            continue
        reg_entry = reg_entries.get(ent_id)
        if reg_entry is not None and (
            getattr(reg_entry, "disabled_by", None) is not None
            or _extract_entity_category(reg_entry) in {"diagnostic", "config"}
        ):
            continue
        friendly = _resolve_friendly_name(ent_id, state, reg_entry)
        auto_cast = build_auto_cast_member(ent_id, friendly, state)
        role = auto_cast.get("role") or "Cast"
        options[ent_id] = f"{friendly} — {role} ({ent_id})"

    if isinstance(include_existing, dict):
        for ent_id, alias in include_existing.items():
            if ent_id and ent_id not in options:
                label = (
                    alias.strip()
                    if isinstance(alias, str) and alias.strip()
                    else ent_id
                )
                options[ent_id] = f"{label} ({ent_id})" if label != ent_id else ent_id

    return options


def async_discover_persons(hass: HomeAssistant) -> list[tuple[str, str]]:
    """Return sorted `(entity_id, friendly_name)` tuples for all `person.*` entities."""
    persons: list[tuple[str, str]] = []
    for state in sorted(hass.states.async_all("person"), key=lambda st: st.entity_id):
        friendly = _resolve_friendly_name(state.entity_id, state, None)
        persons.append((state.entity_id, friendly))
    return persons


def async_discover_conversation_agents(
    hass: HomeAssistant,
    *,
    configured_agent_id: str | None = None,
) -> list[dict[str, Any]]:
    """Discover installed Home Assistant Assist and Local/Cloud LLM conversation agents."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    agents: list[dict[str, Any]] = []
    seen: set[str] = set()

    llm_keywords = (
        "ollama",
        "llama",
        "local",
        "openai",
        "gemini",
        "google",
        "anthropic",
        "claude",
        "mistral",
        "groq",
        "openrouter",
        "llm",
        "ai",
    )

    for state in sorted(
        hass.states.async_all("conversation"), key=lambda st: st.entity_id
    ):
        ent_id = state.entity_id
        reg_entry = reg_entries.get(ent_id)
        if reg_entry is not None and getattr(reg_entry, "disabled_by", None) is not None:
            continue
        friendly = _resolve_friendly_name(ent_id, state, reg_entry)
        platform = str(getattr(reg_entry, "platform", "") or "").strip().lower()
        haystack = f"{ent_id} {friendly} {platform}".lower()
        is_builtin = (
            ent_id == "conversation.home_assistant" or platform == "homeassistant"
        )
        is_llm = (not is_builtin) and (
            bool(platform) or any(kw in haystack for kw in llm_keywords)
        )
        kind = "llm" if is_llm else ("built_in" if is_builtin else "assist")
        if kind == "llm":
            badge = "Local / Cloud LLM Agent (Recommended for Group Chat)"
        elif kind == "built_in":
            badge = "Built-in HA Intent Pipeline (No Generative LLM)"
        else:
            badge = "Home Assistant Assist Conversation Agent"
        agents.append(
            {
                "id": ent_id,
                "name": friendly,
                "platform": platform or ent_id.split(".", 1)[-1],
                "kind": kind,
                "hint": badge,
            }
        )
        seen.add(ent_id)

    if (
        "conversation.home_assistant" not in seen
        and hass.services.has_service("conversation", "process")
    ):
        agents.append(
            {
                "id": "conversation.home_assistant",
                "name": "Home Assistant Assist (Built-in Intent Pipeline)",
                "platform": "homeassistant",
                "kind": "built_in",
                "hint": "Built-in HA Intent Pipeline (Requires LLM Agent for Banter)",
            }
        )
        seen.add("conversation.home_assistant")

    cleaned_cfg = str(configured_agent_id or "").strip()
    if cleaned_cfg and cleaned_cfg not in seen:
        agents.insert(
            0,
            {
                "id": cleaned_cfg,
                "name": cleaned_cfg,
                "platform": "custom",
                "kind": "llm",
                "hint": "Configured Conversation Agent ID",
            },
        )

    agents.sort(
        key=lambda item: (0 if item["kind"] == "llm" else 1, item["name"].lower())
    )
    return agents


def build_auto_cast_member(
    entity_id: str,
    alias: str,
    state: State | None = None,
) -> dict[str, str]:
    """Build a playful default Appliance Cast personality for `entity_id`."""
    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    clean_alias = (
        str(alias or "").strip()
        or (
            str(state.attributes.get("friendly_name") or "").strip()
            if state is not None and state.attributes
            else ""
        )
        or entity_id.split(".", 1)[-1].replace("_", " ").title()
    )
    dc = infer_effective_device_class(entity_id, state)
    haystack = f"{entity_id} {clean_alias} {dc}".lower()

    chosen: dict[str, Any] | None = None
    for arch in AUTO_CAST_ARCHETYPES:
        kws = arch.get("keywords") or ()
        doms = arch.get("domains") or ()
        if kws and (not doms or domain in doms) and any(k in haystack for k in kws):
            chosen = arch
            break

    if chosen is None:
        for arch in AUTO_CAST_ARCHETYPES:
            kws = arch.get("keywords") or ()
            doms = arch.get("domains") or ()
            if not kws and domain in doms:
                chosen = arch
                break

    if chosen is None:
        return {
            "entity_id": entity_id,
            "name": clean_alias[:60],
            "role": "House Fixture",
            "persona": "Opinionated household regular chiming in on daily routines",
            "avatar": "mdi:robot-happy-outline",
            "accent_color": "#03a9f4",
            "source": "auto",
        }

    return {
        "entity_id": entity_id,
        "name": clean_alias[:60],
        "role": str(chosen["role"]),
        "persona": str(chosen["persona"]),
        "avatar": str(chosen["avatar"]),
        "accent_color": str(chosen["accent_color"]),
        "source": "auto",
    }


def resolve_effective_cast_members(
    tracked_entities: dict[str, str],
    manual_cast: list[dict[str, Any]] | None = None,
    *,
    auto_cast: bool = True,
    cap: int = DEFAULT_CAST_MEMBERS_CAP,
) -> list[dict[str, str]]:
    """Resolve full personalities strictly across `tracked_entities` (never resurrecting removed devices)."""
    manual_by_id: dict[str, dict[str, Any]] = {}
    for item in manual_cast or []:
        if not isinstance(item, dict):
            continue
        ent_id = str(item.get("entity_id") or "").strip()
        if ent_id and "." in ent_id and ent_id not in manual_by_id:
            manual_by_id[ent_id] = item

    resolved: list[dict[str, str]] = []
    seen: set[str] = set()
    effective_limit = min(MAX_CAST_MEMBERS, max(len(tracked_entities), int(cap)))

    for ent_id, alias in tracked_entities.items():
        if not ent_id or "." not in ent_id or ent_id in seen:
            continue
        custom = manual_by_id.get(ent_id)
        if custom is None and not auto_cast:
            continue
        seen.add(ent_id)
        auto_defaults = build_auto_cast_member(ent_id, alias)
        if custom is not None:
            resolved.append(
                {
                    "entity_id": ent_id,
                    "name": str(
                        custom.get("name") or alias or auto_defaults["name"]
                    ).strip()[:60],
                    "role": str(custom.get("role") or auto_defaults["role"]).strip()[:40],
                    "persona": str(
                        custom.get("persona") or auto_defaults["persona"]
                    ).strip()[:200],
                    "avatar": str(
                        custom.get("avatar") or auto_defaults["avatar"]
                    ).strip()[:60],
                    "accent_color": str(
                        custom.get("accent_color") or auto_defaults["accent_color"]
                    ).strip()[:24],
                    "source": "custom",
                }
            )
        else:
            resolved.append(auto_defaults)
        if len(resolved) >= effective_limit:
            return resolved

    return resolved
