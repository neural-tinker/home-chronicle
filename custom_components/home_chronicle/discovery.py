"""Smart Entity, Conversation Agent, and Auto-Cast Discovery for HomeChronicle."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import entity_registry as er

from .const import (
    AUTO_CAST_ARCHETYPES,
    DEFAULT_CAST_MEMBERS_CAP,
    DISCOVERY_APPLIANCE_POWER_KEYWORDS,
    DISCOVERY_BINARY_SENSOR_CLASSES,
    DISCOVERY_COVER_CLASSES,
    DISCOVERY_EXCLUDED_SUBSTRINGS,
    DISCOVERY_MAX_PRESELECTED,
    MAX_CAST_MEMBERS,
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
    attr_dc = state.attributes.get("device_class") if state and state.attributes else None
    if attr_dc:
        return str(attr_dc).strip().lower()
    if reg_entry is not None:
        for attr_name in ("device_class", "original_device_class"):
            reg_dc = getattr(reg_entry, attr_name, None)
            if reg_dc:
                return str(reg_dc).strip().lower()
    return ""


def _resolve_friendly_name(entity_id: str, state: State | None, reg_entry: Any) -> str:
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


def resolve_entity_icon(entity_id: str, state: State | None = None) -> str:
    """Return an MDI icon string for `entity_id` based on state attributes or domain/device_class."""
    if state is not None and state.attributes:
        raw_icon = state.attributes.get("icon")
        if isinstance(raw_icon, str) and raw_icon.strip().startswith("mdi:"):
            return raw_icon.strip()
    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    dc = str(state.attributes.get("device_class") or "").strip().lower() if state and state.attributes else ""
    if domain == "lock":
        return "mdi:lock-outline"
    if domain == "climate":
        return "mdi:thermostat"
    if domain == "cover":
        return "mdi:garage" if dc == "garage" else "mdi:window-shutter"
    if domain == "light":
        return "mdi:lightbulb-outline"
    if domain == "switch":
        return "mdi:toggle-switch-outline"
    if domain == "media_player":
        return "mdi:television"
    if domain == "weather":
        return "mdi:weather-partly-cloudy"
    if domain == "binary_sensor":
        if dc == "window":
            return "mdi:window-closed-variant"
        if dc == "door":
            return "mdi:door-closed"
        return "mdi:radiobox-marked"
    if domain == "sensor":
        eff_dc = infer_effective_device_class(entity_id, state)
        return "mdi:flash-outline" if eff_dc in {"power", "energy"} else "mdi:gauge"
    return "mdi:cube-outline"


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


def rule_matches_entity(
    rule: dict[str, Any],
    entity_id: str,
    state: State | None,
    *,
    prefix: str = "",
) -> bool:
    """Shared quest-rule selector check used identically by UI enrichment and runtime engine."""
    ent_key = f"{prefix}entity_id" if not prefix else f"{prefix}entity"
    explicit_ent = rule.get(ent_key) or (rule.get("entity_id") if not prefix else None)
    if isinstance(explicit_ent, str) and explicit_ent.strip():
        return entity_id.lower() == explicit_ent.strip().lower()

    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    dom_key = f"{prefix}domain"
    doms_key = f"{prefix}domains"
    if isinstance(rule.get(dom_key), str) and rule[dom_key].strip():
        if domain != rule[dom_key].strip().lower():
            return False
    elif isinstance(rule.get(doms_key), list) and rule[doms_key]:
        allowed_domains = {
            str(d).strip().lower() for d in rule[doms_key] if str(d).strip()
        }
        if allowed_domains and domain not in allowed_domains:
            return False

    dc = infer_effective_device_class(entity_id, state)
    single_dc_key = f"{prefix}device_class"
    dc_key = f"{prefix}device_classes"
    if isinstance(rule.get(single_dc_key), str) and rule[single_dc_key].strip():
        if dc != rule[single_dc_key].strip().lower():
            return False
    elif isinstance(rule.get(dc_key), list) and rule[dc_key]:
        allowed_dcs = {str(x).strip().lower() for x in rule[dc_key] if str(x).strip()}
        if allowed_dcs and dc not in allowed_dcs:
            return False

    return True


def streak_matches_entity(
    spec: dict[str, Any],
    entity_id: str,
    state: State | None,
) -> bool:
    """Shared streak selector check used identically by UI enrichment and runtime engine."""
    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    domains = {
        str(d).strip().lower() for d in (spec.get("domains") or []) if str(d).strip()
    }
    if domains and domain not in domains:
        return False

    allowed_dcs = {
        str(x).strip().lower()
        for x in (spec.get("device_classes") or [])
        if str(x).strip()
    }
    if allowed_dcs:
        dc = infer_effective_device_class(entity_id, state)
        if dc not in allowed_dcs:
            return False

    return True


def is_hard_excluded(entity_id: str, state: State | None, reg_entry: Any = None) -> bool:
    """Return True if an entity must be excluded from auto-discovery."""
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
    if dc == "motion":
        return True

    haystack = f"{entity_id} {_resolve_friendly_name(entity_id, state, reg_entry)}".lower()
    for noisy in DISCOVERY_EXCLUDED_SUBSTRINGS:
        if noisy in haystack:
            return True

    return False


def _score_included_entity(
    entity_id: str,
    state: State,
    reg_entry: Any,
) -> DiscoveredEntity | None:
    """Return a `DiscoveredEntity` with domain priority rank if included, else None.

    Priority ranking:
      1: `climate`
      2: `lock`
      3: `cover` (`garage`, `gate`, `door`)
      4: `sensor` (`power` matching appliance keywords)
      5: `binary_sensor` (`door`) — exterior/interior portals
      6: `binary_sensor` (`window`, `moisture`, `smoke`, `vibration`, `occupancy`)
      7: `sensor` (`energy`)
      8: `media_player` (primary only, capped downstream)
      9: `weather` (primary only, capped downstream)
      10: `light` / `switch` (fallback interactive household rooms & plugs)
    """
    domain = entity_id.split(".", 1)[0].lower()
    dc = _resolve_device_class(state, reg_entry)
    friendly = _resolve_friendly_name(entity_id, state, reg_entry)
    haystack = f"{entity_id} {friendly}".lower()

    if domain == "climate":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 1)

    if domain == "lock":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 2)

    if domain == "cover":
        if dc in DISCOVERY_COVER_CLASSES or any(k in haystack for k in ("garage", "gate", "door")):
            return DiscoveredEntity(entity_id, friendly, domain, dc or "door", 3)
        return None

    if domain == "sensor":
        unit = str(state.attributes.get("unit_of_measurement") or "").strip().lower()
        is_power = dc == "power" or unit in {"w", "kw"}
        if is_power and any(kw in haystack for kw in DISCOVERY_APPLIANCE_POWER_KEYWORDS):
            return DiscoveredEntity(entity_id, friendly, domain, "power", 4)
        if dc == "energy" or unit in {"kwh", "wh"}:
            return DiscoveredEntity(entity_id, friendly, domain, "energy", 7)
        return None

    if domain == "binary_sensor":
        if dc in DISCOVERY_BINARY_SENSOR_CLASSES:
            rank = 5 if dc == "door" else 6
            return DiscoveredEntity(entity_id, friendly, domain, dc, rank)
        return None

    if domain == "media_player":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 8)

    if domain == "weather":
        return DiscoveredEntity(entity_id, friendly, domain, dc, 9)

    if domain in {"light", "switch"}:
        return DiscoveredEntity(entity_id, friendly, domain, dc, 10)

    return None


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
    """Run Include -> Hard Exclude -> Priority Cap discovery returning `entity_id -> friendly_name`."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    candidates: list[DiscoveredEntity] = []
    seen_primary_singleton: set[str] = set()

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
        if scored.domain in {"media_player", "weather"}:
            if scored.domain in seen_primary_singleton:
                continue
            seen_primary_singleton.add(scored.domain)
        candidates.append(scored)

    candidates.sort(key=lambda item: (item.priority_rank, item.entity_id))
    limited = candidates[: max(1, int(cap))]
    return {item.entity_id: item.friendly_name for item in limited}


def async_list_selectable_entities(
    hass: HomeAssistant,
    *,
    include_existing: dict[str, str] | None = None,
) -> dict[str, str]:
    """Return `entity_id -> label` options for Config/Options Flow entity multi-selects."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    discovered = async_discover_tracked_entities(hass, cap=DISCOVERY_MAX_PRESELECTED)
    options: dict[str, str] = {}

    for ent_id, alias in discovered.items():
        options[ent_id] = f"{alias} ({ent_id})"

    allowed_manual_domains = {
        "binary_sensor",
        "climate",
        "cover",
        "fan",
        "light",
        "lock",
        "media_player",
        "sensor",
        "switch",
        "vacuum",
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
        options[ent_id] = f"{friendly} ({ent_id})"

    if isinstance(include_existing, dict):
        for ent_id, alias in include_existing.items():
            if ent_id and ent_id not in options:
                label = alias.strip() if isinstance(alias, str) and alias.strip() else ent_id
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

    for state in sorted(hass.states.async_all("conversation"), key=lambda st: st.entity_id):
        ent_id = state.entity_id
        reg_entry = reg_entries.get(ent_id)
        if reg_entry is not None and getattr(reg_entry, "disabled_by", None) is not None:
            continue
        friendly = _resolve_friendly_name(ent_id, state, reg_entry)
        platform = str(getattr(reg_entry, "platform", "") or "").strip().lower()
        haystack = f"{ent_id} {friendly} {platform}".lower()
        is_builtin = ent_id == "conversation.home_assistant" or platform == "homeassistant"
        is_llm = (not is_builtin) and (
            bool(platform) or any(kw in haystack for kw in llm_keywords)
        )
        kind = "llm" if is_llm else ("built_in" if is_builtin else "assist")
        if kind == "llm":
            badge = "Local / Cloud LLM Agent (Recommended for AI Banter)"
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
                "name": "Home Assistant Assist",
                "platform": "homeassistant",
                "kind": "built_in",
                "hint": "Default Home Assistant Assist Pipeline",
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

    # Sort generative LLM agents ahead of built-in intent agent so Ollama/LLMs appear first
    agents.sort(key=lambda item: (0 if item["kind"] == "llm" else 1, item["name"].lower()))
    return agents


def build_auto_cast_member(entity_id: str, alias: str) -> dict[str, str]:
    """Build a playful default Appliance Cast persona for `entity_id` without manual JSON."""
    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    clean_alias = str(alias or "").strip() or entity_id.split(".", 1)[-1].replace("_", " ").title()
    haystack = f"{entity_id} {clean_alias}".lower()

    chosen: dict[str, Any] | None = None
    # 1. Keyword + domain match first (e.g. espresso power sensor vs generic watt sensor)
    for arch in AUTO_CAST_ARCHETYPES:
        kws = arch.get("keywords") or ()
        doms = arch.get("domains") or ()
        if kws and (not doms or domain in doms) and any(k in haystack for k in kws):
            chosen = arch
            break

    # 2. Pure domain fallback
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
            "role": "House Sprite",
            "persona": "Observant household fixture cheering daily routines",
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
    """Combine user-customized Cast Members with automatic appliance personas for tracked entities."""
    resolved: list[dict[str, str]] = []
    seen: set[str] = set()

    for item in manual_cast or []:
        if not isinstance(item, dict):
            continue
        ent_id = str(item.get("entity_id") or "").strip()
        if not ent_id or "." not in ent_id or ent_id in seen:
            continue
        seen.add(ent_id)
        auto_defaults = build_auto_cast_member(ent_id, tracked_entities.get(ent_id, ""))
        resolved.append(
            {
                "entity_id": ent_id,
                "name": str(item.get("name") or auto_defaults["name"]).strip()[:60],
                "role": str(item.get("role") or auto_defaults["role"]).strip()[:40],
                "persona": str(item.get("persona") or auto_defaults["persona"]).strip()[:200],
                "avatar": str(item.get("avatar") or auto_defaults["avatar"]).strip()[:60],
                "accent_color": str(
                    item.get("accent_color") or auto_defaults["accent_color"]
                ).strip()[:24],
                "source": "custom",
            }
        )
        if len(resolved) >= MAX_CAST_MEMBERS:
            return resolved

    if auto_cast:
        max_total = max(len(resolved), min(MAX_CAST_MEMBERS, int(cap)))
        for ent_id, alias in tracked_entities.items():
            if len(resolved) >= max_total:
                break
            if not ent_id or ent_id in seen:
                continue
            seen.add(ent_id)
            resolved.append(build_auto_cast_member(ent_id, alias))

    return resolved
