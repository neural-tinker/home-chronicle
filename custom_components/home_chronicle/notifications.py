"""Anti-annoyance gatekeeper, Quiet Hours, media awareness, and `person.*` privacy tiers."""

from __future__ import annotations

from datetime import datetime, time as dt_time
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .const import (
    CONF_NARRATOR_PERSONA,
    CONF_NOTIFY_TARGET,
    CONF_PERSON_PRIVACY,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
     CONF_TRACKED_ENTITIES,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    PERSONA_OFF,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_GHOST,
    PRIVACY_ROAST_ME,
)

_LOGGER = logging.getLogger(__name__)


def parse_hhmm(raw: Any, fallback: str = "22:00") -> dt_time:
    """Parse an `HH:MM` (or `HH:MM:SS`) string into a `datetime.time` object."""
    text = str(raw or fallback).strip()
    parts = text.split(":")
    try:
        hour = max(0, min(23, int(parts[0])))
        minute = max(0, min(59, int(parts[1]) if len(parts) > 1 else 0))
        return dt_time(hour=hour, minute=minute)
    except (ValueError, IndexError):
        fb_parts = fallback.split(":")
        return dt_time(hour=int(fb_parts[0]), minute=int(fb_parts[1]))


def is_quiet_hours_active(
    quiet_start_str: str = DEFAULT_QUIET_HOURS_START,
    quiet_end_str: str = DEFAULT_QUIET_HOURS_END,
    *,
    now: datetime | None = None,
) -> bool:
    """Return True if `now` falls inside the configured `[start, end)` Quiet Hours window."""
    current = (now or dt_util.now()).time()
    # Compare at minute granularity so HH:MM boundaries behave deterministically
    cur_hm = dt_time(hour=current.hour, minute=current.minute)
    start_hm = parse_hhmm(quiet_start_str, DEFAULT_QUIET_HOURS_START)
    end_hm = parse_hhmm(quiet_end_str, DEFAULT_QUIET_HOURS_END)

    if start_hm == end_hm:
        return False
    if start_hm < end_hm:
        return start_hm <= cur_hm < end_hm
    # Wraps across midnight (e.g. 22:00 -> 07:30)
    return cur_hm >= start_hm or cur_hm < end_hm


def is_media_or_sleep_active(
    hass: HomeAssistant,
    tracked_entities: dict[str, str] | None = None,
) -> bool:
    """Return True if a tracked `media_player.*` is actively playing or sleep mode is on."""
    entity_ids = (
        list(tracked_entities.keys())
        if isinstance(tracked_entities, dict)
        else []
    )
    for ent_id in entity_ids:
        if ent_id.startswith("media_player."):
            st = hass.states.get(ent_id)
            if st is not None and str(st.state).lower() == "playing":
                return True
        if "sleep" in ent_id.lower() and ent_id.startswith(("binary_sensor.", "switch.")):
            st = hass.states.get(ent_id)
            if st is not None and str(st.state).lower() == "on":
                return True
    return False


def get_roast_eligible_people(
    hass: HomeAssistant,
    person_privacy: dict[str, str] | None,
) -> list[dict[str, str]]:
    """Return strictly `person.*` entries explicitly configured to `roast_me`."""
    if not isinstance(person_privacy, dict):
        return []
    eligible: list[dict[str, str]] = []
    for ent_id, tier in sorted(person_privacy.items()):
        if not ent_id.startswith("person.") or tier != PRIVACY_ROAST_ME:
            continue
        state = hass.states.get(ent_id)
        name = (
            str(state.attributes.get("friendly_name")).strip()
            if state and state.attributes and state.attributes.get("friendly_name")
            else ent_id.split(".", 1)[-1].replace("_", " ").title()
        )
        eligible.append(
            {
                "entity_id": ent_id,
                "name": name,
                "state": str(state.state) if state is not None else "unknown",
            }
        )
    return eligible


def get_non_roastable_person_tokens(
    hass: HomeAssistant,
    person_privacy: dict[str, str] | None,
    *,
    ghost_only: bool = False,
) -> set[str]:
    """Return lowercase entity IDs and friendly names for `ghost` (and optionally `dashboard_only`) people."""
    tokens: set[str] = set()
    blocked_tiers = (
        {PRIVACY_GHOST}
        if ghost_only
        else {PRIVACY_GHOST, PRIVACY_DASHBOARD_ONLY}
    )

    privacy_map = dict(person_privacy) if isinstance(person_privacy, dict) else {}
    for state in hass.states.async_all("person"):
        privacy_map.setdefault(state.entity_id, PRIVACY_DASHBOARD_ONLY)

    for ent_id, tier in privacy_map.items():
        if not ent_id.startswith("person."):
            continue
        effective_tier = tier if tier in {PRIVACY_ROAST_ME, PRIVACY_DASHBOARD_ONLY, PRIVACY_GHOST} else PRIVACY_DASHBOARD_ONLY
        if effective_tier not in blocked_tiers:
            continue
        tokens.add(ent_id.lower())
        state = hass.states.get(ent_id)
        if state and state.attributes:
            fn = state.attributes.get("friendly_name")
            if isinstance(fn, str) and len(fn.strip()) >= 2:
                tokens.add(fn.strip().lower())
        slug_name = ent_id.split(".", 1)[-1].replace("_", " ").strip().lower()
        if len(slug_name) >= 2:
            tokens.add(slug_name)
    return tokens


class NotificationGatekeeper:
    """Enforce Quiet Hours, master mute switch, media awareness, and pull-first routing."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialize the gatekeeper."""
        self.hass = hass

    def should_send_push(
        self,
        config: dict[str, Any],
        *,
        notifications_enabled: bool,
        is_rare_unlock: bool = True,
        now: datetime | None = None,
    ) -> bool:
        """Return True only when a push/TTS notification is permitted to fire."""
        if not notifications_enabled:
            return False

        persona = str(config.get(CONF_NARRATOR_PERSONA) or DEFAULT_NARRATOR_PERSONA)
        if persona == PERSONA_OFF:
            return False

        notify_target = str(config.get(CONF_NOTIFY_TARGET) or "").strip()
        if not notify_target:
            return False

        # Pull-first policy: casual remarks never push to phones/TTS
        if not is_rare_unlock:
            return False

        if is_quiet_hours_active(
            str(config.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START),
            str(config.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END),
            now=now,
        ):
            return False

        tracked = config.get(CONF_TRACKED_ENTITIES)
        if is_media_or_sleep_active(
            self.hass, tracked if isinstance(tracked, dict) else None
        ):
            return False

        return True

    async def async_maybe_notify(
        self,
        config: dict[str, Any],
        *,
        notifications_enabled: bool,
        title: str,
        message: str,
        is_rare_unlock: bool = True,
        now: datetime | None = None,
    ) -> bool:
        """Send a rare push notification through `notify.<target>` if allowed by all guardrails."""
        if not self.should_send_push(
            config,
            notifications_enabled=notifications_enabled,
            is_rare_unlock=is_rare_unlock,
            now=now,
        ):
            return False

        raw_target = str(config.get(CONF_NOTIFY_TARGET) or "").strip()
        service_name = (
            raw_target.split(".", 1)[1]
            if raw_target.startswith("notify.")
            else raw_target
        )
        if not service_name:
            return False

        try:
            await self.hass.services.async_call(
                "notify",
                service_name,
                {"title": title, "message": message},
                blocking=False,
            )
            return True
        except Exception as err:
            _LOGGER.debug("HomeChronicle notify.%s skipped: %s", service_name, err)
            return False
