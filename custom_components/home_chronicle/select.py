"""Live House Voice selector (`select.home_chronicle_narrator_persona`)."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .config_flow import merge_entry_config
from .const import (
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    DEFAULT_OPERATING_MODE,
    DOMAIN,
    FULL_PERSONAS,
    LITE_PERSONAS,
    MODE_FULL,
    PERSONA_OBSERVANT_HOME,
    PERSONA_OFF,
)
from .sensor import build_chronicle_device_info
from .storage import HomeChronicleStoreManager

PARALLEL_UPDATES = 0


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up `select.home_chronicle_narrator_persona`."""
    runtime = getattr(entry, "runtime_data", None)
    store: HomeChronicleStoreManager = (
        runtime.manager if runtime is not None else hass.data[DOMAIN]["manager"]
    )
    async_add_entities([HomeChroniclePersonaSelect(hass, entry, store)])


class HomeChroniclePersonaSelect(SelectEntity):
    """Live switcher between `off`, `observant_home`, and Full Mode House Voices."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_icon = "mdi:home-sound-outline"

    def __init__(
        self,
        hass: HomeAssistant,
        entry: ConfigEntry,
        store: HomeChronicleStoreManager,
    ) -> None:
        """Initialize the House Voice selector entity."""
        self.hass = hass
        self._entry = entry
        self._store = store
        self._unsub: CALLBACK_TYPE | None = None
        self._attr_unique_id = f"{DOMAIN}_narrator_persona"
        self._attr_name = "House Voice"
        self._attr_device_info = build_chronicle_device_info(entry)
        self.entity_id = f"select.{DOMAIN}_narrator_persona"

    async def async_added_to_hass(self) -> None:
        """Subscribe to store/config updates."""
        self._unsub = self._store.async_subscribe(self._on_update)

    async def async_will_remove_from_hass(self) -> None:
        """Unsubscribe cleanly."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    @callback
    def _on_update(self) -> None:
        self.async_write_ha_state()

    def _active_entry(self) -> ConfigEntry:
        """Resolve the live `ConfigEntry` from `hass.config_entries` when registered."""
        if self.hass is not None:
            live = self.hass.config_entries.async_get_entry(self._entry.entry_id)
            if live is not None:
                return live
        return self._entry

    @property
    def options(self) -> list[str]:
        """Return available House Voice IDs for the active operating mode."""
        cfg = merge_entry_config(self._active_entry())
        mode = str(cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE)
        personas = FULL_PERSONAS if mode == MODE_FULL else LITE_PERSONAS
        return [PERSONA_OFF, *personas]

    @property
    def current_option(self) -> str:
        """Return currently selected House Voice ID."""
        cfg = merge_entry_config(self._active_entry())
        cur = str(cfg.get(CONF_NARRATOR_PERSONA) or PERSONA_OBSERVANT_HOME)
        allowed = self.options
        return cur if cur in allowed else PERSONA_OBSERVANT_HOME

    async def async_select_option(self, option: str) -> None:
        """Persist live House Voice switch into ConfigEntry `options` (Admins & automations only)."""
        ctx = getattr(self, "_context", None)
        user_id = getattr(ctx, "user_id", None) if ctx is not None else None
        if user_id:
            auth_mgr = getattr(self.hass, "auth", None)
            caller = (
                await auth_mgr.async_get_user(user_id)
                if auth_mgr is not None and hasattr(auth_mgr, "async_get_user")
                else None
            )
            if caller is None or not bool(getattr(caller, "is_admin", False)):
                raise Unauthorized(context=ctx, user_id=user_id, permission="edit")

        if option not in self.options:
            return
        live_entry = self._active_entry()
        new_options = dict(live_entry.options)
        new_options[CONF_NARRATOR_PERSONA] = option
        self.hass.config_entries.async_update_entry(live_entry, options=new_options)
        self.async_write_ha_state()
