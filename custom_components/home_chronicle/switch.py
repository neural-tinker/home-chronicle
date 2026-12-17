"""Master push/TTS kill-switch (`switch.home_chronicle_notifications_enabled`)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .storage import HomeChronicleStoreManager


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up `switch.home_chronicle_notifications_enabled`."""
    store: HomeChronicleStoreManager = hass.data[DOMAIN]["manager"]
    async_add_entities([HomeChronicleNotificationsSwitch(store)])


class HomeChronicleNotificationsSwitch(SwitchEntity):
    """Master kill-switch muting push/TTS while background RPG tracking continues."""

    _attr_should_poll = False
    _attr_icon = "mdi:bell-ring-outline"

    def __init__(self, store: HomeChronicleStoreManager) -> None:
        """Initialize the notifications master switch."""
        self._store = store
        self._unsub: CALLBACK_TYPE | None = None
        self._attr_unique_id = f"{DOMAIN}_notifications_enabled"
        self._attr_name = "HomeChronicle Notifications Enabled"
        self.entity_id = f"switch.{DOMAIN}_notifications_enabled"

    async def async_added_to_hass(self) -> None:
        """Subscribe to store updates."""
        self._unsub = self._store.async_subscribe(self._on_update)

    async def async_will_remove_from_hass(self) -> None:
        """Unsubscribe cleanly."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    @callback
    def _on_update(self) -> None:
        self.async_write_ha_state()

    @property
    def is_on(self) -> bool:
        """Return True when push/TTS notifications are enabled."""
        return bool(
            self._store.data["global_settings"].get("notifications_enabled", True)
        )

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Enable push/TTS notifications (subject to Quiet Hours and notify_target)."""
        self._store.data["global_settings"]["notifications_enabled"] = True
        self._store.bump_revision()
        await self._store.async_save_now()
        self._store.notify_subscribers()

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Hard-mute push/TTS notifications while keeping passive tracking active."""
        self._store.data["global_settings"]["notifications_enabled"] = False
        self._store.bump_revision()
        await self._store.async_save_now()
        self._store.notify_subscribers()
