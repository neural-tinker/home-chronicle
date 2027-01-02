"""Smart Major-Appliance Auto-Discovery, Agent Detection, and Cast Resolution for HomeChronicle."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import entity_registry as er

from .const import (
    ARCHETYPE_BY_ROLE,
    AUTO_CAST_ARCHETYPES,
    DEFAULT_CAST_MEMBERS_CAP,
    DISCOVERY_APPLIANCE_KEYWORDS,
    DISCOVERY_BINARY_SENSOR_CLASSES,
    DISCOVERY_COVER_CLASSES,
    DISCOVERY_EXCLUDED_SUBSTRINGS,
    DISCOVERY_MAX_PRESELECTED,
    DOMAIN,
    HOUSE_FIXTURE_ARCHETYPE,
    HUMAN_DEFAULT_AVATAR_ICON,
    HUMAN_SENDER_ROLE,
    MAX_CAST_MEMBERS,
    MAX_CAST_RIVALS_CHARS,
    POWER_ACTIVE_MIN_W,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_TIERS,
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

_DOMAIN_TIEBREAKER: dict[str, int] = {
    "climate": 0,
    "vacuum": 0,
    "lawn_mower": 0,
    "water_heater": 0,
    "lock": 0,
    "cover": 1,
    "fan": 1,
    "humidifier": 1,
    "media_player": 1,
    "sensor": 2,
    "select": 3,
    "binary_sensor": 4,
    "switch": 5,
    "light": 6,
    "weather": 7,
}

_BINARY_SENSOR_CLASS_ICONS: dict[str, str] = {
    "battery": "mdi:battery",
    "cold": "mdi:snowflake",
    "connectivity": "mdi:check-network-outline",
    "door": "mdi:door",
    "garage_door": "mdi:garage",
    "gas": "mdi:gas-cylinder",
    "heat": "mdi:fire",
    "light": "mdi:brightness-5",
    "lock": "mdi:lock",
    "moisture": "mdi:water-alert",
    "motion": "mdi:motion-sensor",
    "moving": "mdi:axis-arrow",
    "occupancy": "mdi:home-account",
    "opening": "mdi:square-outline",
    "plug": "mdi:power-plug",
    "power": "mdi:flash",
    "presence": "mdi:account",
    "problem": "mdi:alert-circle-outline",
    "running": "mdi:play-circle-outline",
    "safety": "mdi:shield-alert-outline",
    "smoke": "mdi:smoke-detector",
    "sound": "mdi:music-note",
    "tamper": "mdi:Bell-alert",
    "vibration": "mdi:vibrate",
    "window": "mdi:window-closed",
}

_SENSOR_CLASS_ICONS: dict[str, str] = {
    "apparent_power": "mdi:flash",
    "aqi": "mdi:air-filter",
    "battery": "mdi:battery",
    "carbon_dioxide": "mdi:molecule-co2",
    "carbon_monoxide": "mdi:molecule-co",
    "current": "mdi:current-ac",
    "energy": "mdi:lightning-bolt",
    "gas": "mdi:meter-gas",
    "humidity": "mdi:water-percent",
    "illuminance": "mdi:brightness-5",
    "moisture": "mdi:water-percent",
    "power": "mdi:flash",
    "pressure": "mdi:gauge",
    "temperature": "mdi:thermometer",
    "voltage": "mdi:sine-wave",
    "water": "mdi:water",
}

_COVER_CLASS_ICONS: dict[str, str] = {
    "awning": "mdi:storefront-outline",
    "blind": "mdi:blinds",
    "curtain": "mdi:curtains",
    "damper": "mdi:valve",
    "door": "mdi:door",
    "garage": "mdi:garage",
    "gate": "mdi:gate",
    "shade": "mdi:roller-shade",
    "shutter": "mdi:window-shutter",
    "window": "mdi:window-closed",
}

_MEDIA_CLASS_ICONS: dict[str, str] = {
    "receiver": "mdi:audio-video",
    "speaker": "mdi:speaker",
    "tv": "mdi:television",
}

_DOMAIN_DEFAULT_ICONS: dict[str, str] = {
    "binary_sensor": "mdi:radiobox-marked",
    "climate": "mdi:thermostat",
    "cover": "mdi:window-shutter",
    "fan": "mdi:fan",
    "humidifier": "mdi:air-humidifier",
    "lawn_mower": "mdi:robot-mower",
    "light": "mdi:lightbulb",
    "lock": "mdi:lock",
    "media_player": "mdi:cast",
    "number": "mdi:ray-vertex",
    "select": "mdi:format-list-bulleted",
    "sensor": "mdi:eye-outline",
    "switch": "mdi:toggle-switch-variant",
    "vacuum": "mdi:robot-vacuum",
    "water_heater": "mdi:water-boiler",
    "weather": "mdi:weather-partly-cloudy",
}


@dataclass(slots=True)
class DiscoveredEntity:
    """Represent a candidate Home Assistant entity evaluated by auto-discovery."""

    entity_id: str
    friendly_name: str
    domain: str
    device_class: str
    priority_rank: int
    device_id: str = ""
    domain_subrank: int = 9


def _extract_entity_category(reg_entry: Any) -> str:
    """Return lowercase entity_category string (`diagnostic`, `config`, or ``)."""
    if reg_entry is None:
        return ""
    cat = getattr(reg_entry, "entity_category", None)
    if cat is None:
        return ""
    val = getattr(cat, "value", cat)
    return str(val or "").strip().lower()


def _resolve_device_class(state: State | None, reg_entry: Any) -> str:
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


def resolve_assigned_entity_icon(
    entity_id: str,
    state: State | None = None,
    reg_entry: Any = None,
) -> str:
    """Resolve the entity's actual assigned Home Assistant MDI icon (never overriding with archetype icons)."""
    if state is not None and state.attributes:
        raw_icon = state.attributes.get("icon")
        if isinstance(raw_icon, str) and raw_icon.strip().startswith("mdi:"):
            return raw_icon.strip()

    if reg_entry is not None:
        for attr_name in ("icon", "original_icon"):
            reg_icon = getattr(reg_entry, attr_name, None)
            if isinstance(reg_icon, str) and reg_icon.strip().startswith("mdi:"):
                return reg_icon.strip()

    domain = entity_id.split(".", 1)[0].lower() if "." in entity_id else ""
    dc = _resolve_device_class(state, reg_entry) or infer_effective_device_class(
        entity_id, state
    )

    if domain == "binary_sensor" and dc in _BINARY_SENSOR_CLASS_ICONS:
        return _BINARY_SENSOR_CLASS_ICONS[dc].lower()
    if domain == "sensor" and dc in _SENSOR_CLASS_ICONS:
        return _SENSOR_CLASS_ICONS[dc]
    if domain == "cover" and dc in _COVER_CLASS_ICONS:
        return _COVER_CLASS_ICONS[dc]
    if domain == "media_player" and dc in _MEDIA_CLASS_ICONS:
        return _MEDIA_CLASS_ICONS[dc]
    if domain == "switch" and dc == "outlet":
        return "mdi:power-socket-us"

    return _DOMAIN_DEFAULT_ICONS.get(domain, "mdi:eye-outline")


def resolve_entity_icon(
    entity_id: str,
    state: State | None = None,
    reg_entry: Any = None,
) -> str:
    """Return an MDI icon string for `entity_id` prioritizing the entity's actual assigned HA icon."""
    return resolve_assigned_entity_icon(entity_id, state, reg_entry)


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
        unit_raw = str(state.attributes.get("unit_of_measurement") or "").strip()
        unit_low = unit_raw.lower()
        if dc == "power" or unit_low in {"w", "kw", "mw"}:
            try:
                numeric = float(state.state)
            except (TypeError, ValueError):
                return False
            if unit_raw == "MW":
                watts = numeric * 1_000_000.0
            elif unit_low == "kw":
                watts = numeric * 1000.0
            elif unit_raw == "mW":
                watts = numeric / 1000.0
            else:
                watts = numeric
            return watts >= POWER_ACTIVE_MIN_W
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
    """Score candidate household entities so the top ~10-20 form a balanced appliance cast."""
    domain = entity_id.split(".", 1)[0].lower()
    dc = _resolve_device_class(state, reg_entry)
    friendly = _resolve_friendly_name(entity_id, state, reg_entry)
    haystack = f"{entity_id} {friendly}".lower()
    dev_id = (
        str(getattr(reg_entry, "device_id", "") or "").strip()
        if reg_entry is not None
        else ""
    )
    subrank = _DOMAIN_TIEBREAKER.get(domain, 9)

    def _make(rank: int, resolved_dc: str = dc) -> DiscoveredEntity:
        return DiscoveredEntity(
            entity_id=entity_id,
            friendly_name=friendly,
            domain=domain,
            device_class=resolved_dc,
            priority_rank=rank,
            device_id=dev_id,
            domain_subrank=subrank,
        )

    if domain == "climate":
        return _make(1)

    if domain in {"vacuum", "lawn_mower", "water_heater"}:
        return _make(2)

    if domain == "lock":
        return _make(3)

    if domain == "cover":
        if dc in {"garage", "gate", "door"} or any(
            k in haystack for k in ("garage", "gate", "door")
        ):
            return _make(4, dc or "door")
        if dc in DISCOVERY_COVER_CLASSES:
            return _make(10)
        return None

    has_appliance_kw = any(kw in haystack for kw in DISCOVERY_APPLIANCE_KEYWORDS)

    if domain == "sensor":
        unit = str(state.attributes.get("unit_of_measurement") or "").strip().lower()
        is_power = dc == "power" or unit in {"w", "kw"}
        is_energy = dc == "energy" or unit in {"kwh", "wh"}
        is_string_cycle = not unit and not _looks_numeric(state.state)
        if has_appliance_kw and (is_power or is_string_cycle):
            return _make(5, "power" if is_power else (dc or "enum"))
        if is_power or is_energy:
            return _make(9, "power" if is_power else "energy")
        return None

    if domain == "select":
        if has_appliance_kw:
            return _make(5)
        return None

    if domain == "binary_sensor":
        if has_appliance_kw:
            return _make(5)
        if dc in DISCOVERY_BINARY_SENSOR_CLASSES:
            return _make(6)
        return None

    if domain in {"fan", "humidifier"}:
        return _make(7)

    if domain == "media_player":
        return _make(8)

    if domain == "weather":
        return _make(9)

    if domain == "switch":
        rank = 5 if has_appliance_kw else 10
        return _make(rank)

    if domain == "light":
        return _make(10)

    return None


def _looks_numeric(raw_val: Any) -> bool:
    try:
        float(raw_val)
        return True
    except (TypeError, ValueError):
        return False


def _safe_entity_registry(hass: HomeAssistant | None) -> Any:
    """Obtain the HA entity registry if initialized, returning None in minimal test mocks."""
    if hass is None:
        return None
    try:
        return er.async_get(hass)
    except Exception:
        return None


_DISALLOWED_CAST_DOMAINS: frozenset[str] = frozenset(
    {"person", DOMAIN, "conversation", "zone", "persistent_notification"}
)


def is_disallowed_cast_entity(entity_id: str) -> bool:
    """Return True for entities prohibited from `tracked_entities` (`person.*`, `home_chronicle.*`, `*.home_chronicle_*`)."""
    clean = str(entity_id or "").strip().lower()
    if not clean or "." not in clean:
        return True
    domain, object_id = clean.split(".", 1)
    if domain in _DISALLOWED_CAST_DOMAINS:
        return True
    if object_id.startswith(f"{DOMAIN}_") or f".{DOMAIN}_" in clean:
        return True
    return False


def async_list_disallowed_entity_ids(hass: HomeAssistant) -> list[str]:
    """Return sorted entity IDs excluded from cast `<ha-selector>` / `EntitySelector` pickers."""
    excluded: set[str] = {
        f"sensor.{DOMAIN}_llm_budget_remaining",
        f"event.{DOMAIN}_lore_triggered",
        f"select.{DOMAIN}_narrator_persona",
        f"switch.{DOMAIN}_notifications_enabled",
    }
    for state in hass.states.async_all():
        if is_disallowed_cast_entity(state.entity_id):
            excluded.add(state.entity_id)
    return sorted(excluded)


def async_discover_tracked_entities(
    hass: HomeAssistant,
    *,
    cap: int = DISCOVERY_MAX_PRESELECTED,
) -> dict[str, str]:
    """Run Include -> Hard Exclude -> Per-Device Dedup -> Top-20 Priority Cap discovery."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

    candidates: list[DiscoveredEntity] = []
    all_states = sorted(hass.states.async_all(), key=lambda st: st.entity_id)
    for state in all_states:
        ent_id = state.entity_id
        if is_disallowed_cast_entity(ent_id):
            continue
        reg_entry = reg_entries.get(ent_id)
        if is_hard_excluded(ent_id, state, reg_entry):
            continue
        scored = _score_included_entity(ent_id, state, reg_entry)
        if scored is None:
            continue
        candidates.append(scored)

    candidates.sort(
        key=lambda item: (item.priority_rank, item.domain_subrank, item.entity_id)
    )

    selected: list[DiscoveredEntity] = []
    seen_device_ids: set[str] = set()
    media_count = 0
    weather_count = 0
    max_items = max(1, int(cap))

    for item in candidates:
        if item.device_id and item.device_id in seen_device_ids:
            continue
        if item.domain == "media_player":
            if media_count >= 3:
                continue
            media_count += 1
        elif item.domain == "weather":
            if weather_count >= 1:
                continue
            weather_count += 1
        if item.device_id:
            seen_device_ids.add(item.device_id)
        selected.append(item)
        if len(selected) >= max_items:
            break

    return {item.entity_id: item.friendly_name for item in selected}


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
        if is_disallowed_cast_entity(ent_id):
            continue
        auto_cast = build_auto_cast_member(
            ent_id,
            alias,
            hass.states.get(ent_id),
            reg_entry=reg_entries.get(ent_id),
        )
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
        if ent_id in options or is_disallowed_cast_entity(ent_id):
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
        auto_cast = build_auto_cast_member(
            ent_id, friendly, state, reg_entry=reg_entry
        )
        role = auto_cast.get("role") or "Cast"
        options[ent_id] = f"{friendly} — {role} ({ent_id})"

    if isinstance(include_existing, dict):
        for ent_id, alias in include_existing.items():
            if ent_id and ent_id not in options and not is_disallowed_cast_entity(ent_id):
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


def sanitize_person_avatar_image(raw_url: Any) -> str:
    """Return a safe `entity_picture` URL stripped of `?authSig=` tokens and dangerous schemes."""
    text = str(raw_url or "").strip()
    if not text:
        return ""
    lower = text.lower()
    if lower.startswith(("javascript:", "vbscript:", "data:text/")):
        return ""
    if lower.startswith("data:image/"):
        return text[:4096]
    if not (
        text.startswith("/")
        or lower.startswith(("https://", "http://"))
    ):
        return ""
    if text.startswith("//"):
        return ""
    try:
        parts = urlsplit(text)
        filtered_query = urlencode(
            [
                (k, v)
                for k, v in parse_qsl(parts.query, keep_blank_values=True)
                if k.lower() != "authsig"
            ]
        )
        cleaned = urlunsplit(
            (parts.scheme, parts.netloc, parts.path, filtered_query, "")
        )
    except Exception:
        return ""
    return cleaned[:320]


def resolve_user_person_identity(
    hass: HomeAssistant,
    user: Any = None,
    *,
    fallback_user_id: str | None = None,
) -> dict[str, Any]:
    """Resolve a Home Assistant caller (`User`) to their linked `person.*` entity, name, and avatar."""
    user_id = str(getattr(user, "id", None) or fallback_user_id or "").strip()
    user_name = str(getattr(user, "name", None) or "").strip()
    has_user = bool(user_id or user_name)

    matched_state: State | None = None
    person_states = sorted(hass.states.async_all("person"), key=lambda st: st.entity_id)

    if user_id:
        for st in person_states:
            attr_uid = str(st.attributes.get("user_id") or "").strip()
            if attr_uid and attr_uid == user_id:
                matched_state = st
                break

    if matched_state is None and user_name:
        target_low = user_name.lower()
        unlinked_matches = [
            st
            for st in person_states
            if not str(st.attributes.get("user_id") or "").strip()
            and _resolve_friendly_name(st.entity_id, st, None).strip().lower()
            == target_low
        ]
        if len(unlinked_matches) == 1:
            matched_state = unlinked_matches[0]

    person_entity_id = matched_state.entity_id if matched_state is not None else None
    friendly = (
        _resolve_friendly_name(matched_state.entity_id, matched_state, None).strip()
        if matched_state is not None
        else ""
    )
    resolved_name = (friendly or user_name or ("Household Member" if has_user else ""))[:60]

    raw_icon = (
        str(matched_state.attributes.get("icon") or "").strip()
        if matched_state is not None and matched_state.attributes
        else ""
    )
    avatar_icon = (
        raw_icon if raw_icon.startswith("mdi:") else HUMAN_DEFAULT_AVATAR_ICON
    )
    avatar_image = (
        sanitize_person_avatar_image(matched_state.attributes.get("entity_picture"))
        if matched_state is not None and matched_state.attributes
        else ""
    )

    return {
        "has_user": has_user,
        "user_id": user_id or None,
        "person_entity_id": person_entity_id,
        "name": resolved_name,
        "role": HUMAN_SENDER_ROLE,
        "avatar": avatar_icon,
        "avatar_image": avatar_image,
    }


def async_list_person_profiles(
    hass: HomeAssistant,
    person_privacy: dict[str, str] | None = None,
    *,
    caller_person_id: str | None = None,
) -> list[dict[str, Any]]:
    """Return structured `person.*` profiles with privacy tier, avatar, and `is_self` flag."""
    privacy_map = dict(person_privacy) if isinstance(person_privacy, dict) else {}
    seen_ids: set[str] = set()
    profiles: list[dict[str, Any]] = []

    for st in sorted(hass.states.async_all("person"), key=lambda item: item.entity_id):
        ent_id = st.entity_id
        seen_ids.add(ent_id)
        raw_tier = str(privacy_map.get(ent_id) or PRIVACY_DASHBOARD_ONLY).strip()
        tier = raw_tier if raw_tier in PRIVACY_TIERS else PRIVACY_DASHBOARD_ONLY
        raw_icon = str(st.attributes.get("icon") or "").strip() if st.attributes else ""
        profiles.append(
            {
                "entity_id": ent_id,
                "name": _resolve_friendly_name(ent_id, st, None)[:60],
                "tier": tier,
                "is_self": bool(caller_person_id and ent_id == caller_person_id),
                "avatar": raw_icon
                if raw_icon.startswith("mdi:")
                else HUMAN_DEFAULT_AVATAR_ICON,
                "entity_picture": (
                    sanitize_person_avatar_image(st.attributes.get("entity_picture"))
                    if st.attributes
                    else ""
                ),
            }
        )

    for raw_ent_id, raw_tier in sorted(privacy_map.items()):
        ent_id = str(raw_ent_id or "").strip()
        if not ent_id.startswith("person.") or ent_id in seen_ids:
            continue
        seen_ids.add(ent_id)
        tier = str(raw_tier).strip()
        profiles.append(
            {
                "entity_id": ent_id,
                "name": ent_id.split(".", 1)[-1].replace("_", " ").title()[:60],
                "tier": tier if tier in PRIVACY_TIERS else PRIVACY_DASHBOARD_ONLY,
                "is_self": bool(caller_person_id and ent_id == caller_person_id),
                "avatar": HUMAN_DEFAULT_AVATAR_ICON,
                "entity_picture": "",
            }
        )

    profiles.sort(
        key=lambda item: (
            0 if item["is_self"] else 1,
            str(item["name"]).lower(),
            str(item["entity_id"]),
        )
    )
    return profiles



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


def compute_auto_rivals_for_role(
    role: str,
    cast_members: list[dict[str, Any]] | None = None,
    *,
    self_entity_id: str = "",
) -> str:
    """Compute auto-populated rival labels for `role` against the active cast roster."""
    arch = ARCHETYPE_BY_ROLE.get(str(role or "").strip(), HOUSE_FIXTURE_ARCHETYPE)
    rival_roles: tuple[str, ...] = tuple(arch.get("rival_roles") or ())
    if not rival_roles:
        rival_roles = tuple(HOUSE_FIXTURE_ARCHETYPE["rival_roles"])

    matched_names: list[str] = []
    if cast_members:
        for target_role in rival_roles:
            for other in cast_members:
                if not isinstance(other, dict):
                    continue
                other_id = str(other.get("entity_id") or "").strip()
                if other_id == self_entity_id:
                    continue
                if str(other.get("role") or "").strip() == target_role:
                    nm = str(other.get("name") or other_id).strip()
                    if nm and nm not in matched_names:
                        matched_names.append(nm)
                        if len(matched_names) >= 3:
                            return ", ".join(matched_names)[:MAX_CAST_RIVALS_CHARS]

    if matched_names:
        return ", ".join(matched_names)[:MAX_CAST_RIVALS_CHARS]
    return ", ".join(rival_roles[:2])[:MAX_CAST_RIVALS_CHARS]


def build_auto_cast_member(
    entity_id: str,
    alias: str,
    state: State | None = None,
    *,
    reg_entry: Any = None,
) -> dict[str, str]:
    """Build a playful default Appliance Cast personality using the entity's actual assigned HA icon."""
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
    dc = _resolve_device_class(state, reg_entry) or infer_effective_device_class(
        entity_id, state
    )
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

    eff_arch = chosen if chosen is not None else HOUSE_FIXTURE_ARCHETYPE
    assigned_icon = resolve_assigned_entity_icon(entity_id, state, reg_entry)
    role_str = str(eff_arch["role"])
    default_rivals = compute_auto_rivals_for_role(role_str, None, self_entity_id=entity_id)

    return {
        "entity_id": entity_id,
        "name": clean_alias[:60],
        "default_name": clean_alias[:60],
        "role": role_str,
        "inferred_role": role_str,
        "persona": str(eff_arch["persona"]),
        "default_persona": str(eff_arch["persona"]),
        "rivals": default_rivals,
        "default_rivals": default_rivals,
        "custom_rivals": "",
        "avatar": assigned_icon,
        "assigned_icon": assigned_icon,
        "accent_color": str(eff_arch["accent_color"]),
        "source": "auto",
    }


def resolve_effective_cast_members(
    tracked_entities: dict[str, str],
    manual_cast: list[dict[str, Any]] | None = None,
    *,
    auto_cast: bool = True,
    cap: int = DEFAULT_CAST_MEMBERS_CAP,
    hass: HomeAssistant | None = None,
) -> list[dict[str, str]]:
    """Resolve full personalities strictly across `tracked_entities`, cascading archetype overrides and auto-populating blank fields."""
    ent_reg = _safe_entity_registry(hass)
    reg_entries: dict[str, Any] = {}
    if ent_reg is not None and hasattr(ent_reg, "entities"):
        reg_entries = dict(ent_reg.entities)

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
        if not ent_id or "." not in ent_id or ent_id in seen or is_disallowed_cast_entity(ent_id):
            continue
        custom = manual_by_id.get(ent_id)
        if custom is None and not auto_cast:
            continue
        seen.add(ent_id)
        st = hass.states.get(ent_id) if hass is not None else None
        reg_entry = reg_entries.get(ent_id)
        default_friendly = _resolve_friendly_name(ent_id, st, reg_entry)
        auto_defaults = build_auto_cast_member(
            ent_id, alias or default_friendly, st, reg_entry=reg_entry
        )
        auto_defaults["default_name"] = default_friendly[:60]

        if custom is not None:
            raw_role = str(custom.get("role") or "").strip()[:40]
            eff_role = raw_role or auto_defaults["inferred_role"]
            role_arch = ARCHETYPE_BY_ROLE.get(eff_role)
            cascaded_persona = (
                str(role_arch["persona"])
                if role_arch is not None
                else auto_defaults["default_persona"]
            )
            cascaded_accent = (
                str(role_arch["accent_color"])
                if role_arch is not None
                else auto_defaults["accent_color"]
            )

            raw_persona = str(custom.get("persona") or "").strip()[:200]
            raw_rivals = str(custom.get("rivals") or "").strip()[:MAX_CAST_RIVALS_CHARS]
            raw_avatar = str(custom.get("avatar") or "").strip()[:60]
            if raw_avatar and not raw_avatar.startswith("mdi:"):
                raw_avatar = ""
            raw_accent = str(custom.get("accent_color") or "").strip()[:24]

            resolved.append(
                {
                    "entity_id": ent_id,
                    "name": str(
                        custom.get("name") or alias or auto_defaults["name"]
                    ).strip()[:60],
                    "default_name": default_friendly[:60],
                    "role": eff_role,
                    "inferred_role": auto_defaults["inferred_role"],
                    "custom_role": raw_role if raw_role != auto_defaults["inferred_role"] else "",
                    "persona": (raw_persona or cascaded_persona)[:200],
                    "default_persona": cascaded_persona[:200],
                    "custom_persona": raw_persona,
                    "rivals": raw_rivals,
                    "default_rivals": "",
                    "custom_rivals": raw_rivals,
                    "avatar": raw_avatar or auto_defaults["assigned_icon"],
                    "assigned_icon": auto_defaults["assigned_icon"],
                    "custom_avatar": raw_avatar,
                    "accent_color": raw_accent or cascaded_accent,
                    "source": "custom",
                }
            )
        else:
            resolved.append(
                {
                    **auto_defaults,
                    "custom_role": "",
                    "custom_persona": "",
                    "custom_rivals": "",
                    "custom_avatar": "",
                }
            )
        if len(resolved) >= effective_limit:
            break

    for member in resolved:
        auto_riv = compute_auto_rivals_for_role(
            member["role"], resolved, self_entity_id=member["entity_id"]
        )
        member["default_rivals"] = auto_riv
        if not member.get("custom_rivals"):
            member["rivals"] = auto_riv

    return resolved
