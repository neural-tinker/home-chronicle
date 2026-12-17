"""Smart Entity Auto-Discovery (Include -> Hard Exclude -> Priority Cap) for HomeChronicle."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import entity_registry as er

from .const import (
    DISCOVERY_APPLIANCE_POWER_KEYWORDS,
    DISCOVERY_BINARY_SENSOR_CLASSES,
    DISCOVERY_COVER_CLASSES,
    DISCOVERY_EXCLUDED_SUBSTRINGS,
    DISCOVERY_MAX_PRESELECTED,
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
