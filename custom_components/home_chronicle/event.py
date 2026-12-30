"""Event entity `event.home_chronicle_lore_triggered` for user automations."""

from __future__ import annotations

from typing import Any

from homeassistant.components.event import EventEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, LORE_EVENT_TYPES
from .engine import HomeChronicleEngine
from .sensor import build_chronicle_device_info

PARALLEL_UPDATES = 0


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up `event.home_chronicle_lore_triggered`."""
    runtime = getattr(entry, "runtime_data", None)
    engine: HomeChronicleEngine = (
        runtime.engine if runtime is not None else hass.data[DOMAIN]["engine"]
    )
    async_add_entities([HomeChronicleLoreEventEntity(engine, entry)])


class HomeChronicleLoreEventEntity(EventEntity):
    """Emit structured `achievement_unlocked`, `anomaly_remark`, and `on_this_day` events."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_event_types = LORE_EVENT_TYPES
    _attr_icon = "mdi:auto-stories"

    def __init__(
        self, engine: HomeChronicleEngine, entry: ConfigEntry | None = None
    ) -> None:
        """Initialize the lore event entity."""
        self._engine = engine
        self._unsub: CALLBACK_TYPE | None = None
        self._attr_unique_id = f"{DOMAIN}_lore_triggered"
        self._attr_name = "Lore Triggered"
        self._attr_device_info = build_chronicle_device_info(entry)
        self.entity_id = f"event.{DOMAIN}_lore_triggered"

    async def async_added_to_hass(self) -> None:
        """Attach lore emission callback to `HomeChronicleEngine`."""
        self._unsub = self._engine.async_subscribe_lore_events(self._on_lore_event)

    async def async_will_remove_from_hass(self) -> None:
        """Detach callback cleanly."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    @callback
    def _on_lore_event(self, event_type: str, payload: dict[str, Any]) -> None:
        if event_type not in LORE_EVENT_TYPES:
            return
        self._trigger_event(event_type, dict(payload))
        self.async_write_ha_state()
