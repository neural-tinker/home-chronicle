"""HomeChronicle LLM budget sensor (`sensor.home_chronicle_llm_budget_remaining`)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from .config_flow import merge_entry_config
from .const import (
    CARD_TITLE,
    CONF_BATCH_WINDOW_SEC,
    CONF_DAILY_LLM_CAP,
    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
    CONF_LLM_TIMEOUT_SEC,
    CONF_OPERATING_MODE,
    CONF_PER_ENTITY_COOLDOWN_MIN,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    CONF_TRACKED_ENTITIES,
    DEFAULT_BATCH_WINDOW_SEC,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
    DEFAULT_LLM_TIMEOUT_SEC,
    DEFAULT_OPERATING_MODE,
    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    DOMAIN,
    MODE_FULL,
    VERSION,
)
from .notifications import is_quiet_hours_active
from .storage import HomeChronicleStoreManager

PARALLEL_UPDATES = 0


def build_chronicle_device_info(entry: ConfigEntry | None = None) -> DeviceInfo:
    """Return shared HomeChronicle service DeviceInfo (`WBI-COORDINATOR-ENTITIES`)."""
    ident = entry.entry_id if entry is not None else DOMAIN
    return DeviceInfo(
        identifiers={(DOMAIN, ident)},
        name=CARD_TITLE,
        manufacturer="Neural Tinker",
        model="Household Appliance Group Chat",
        sw_version=VERSION,
        entry_type=DeviceEntryType.SERVICE,
    )


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up HomeChronicle sensors for a config entry."""
    runtime = getattr(entry, "runtime_data", None)
    store: HomeChronicleStoreManager = (
        runtime.manager if runtime is not None else hass.data[DOMAIN]["manager"]
    )
    async_add_entities([HomeChronicleLlmBudgetSensor(entry, store)])


class HomeChronicleLlmBudgetSensor(SensorEntity):
    """Expose remaining daily LLM banter calls and Quiet Hours status."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:lightning-bolt-outline"

    def __init__(self, entry: ConfigEntry, store: HomeChronicleStoreManager) -> None:
        """Initialize `sensor.home_chronicle_llm_budget_remaining`."""
        self._entry = entry
        self._store = store
        self._unsub: CALLBACK_TYPE | None = None
        self._attr_unique_id = f"{DOMAIN}_llm_budget_remaining"
        self._attr_name = "LLM Budget Remaining"
        self._attr_device_info = build_chronicle_device_info(entry)
        self.entity_id = f"sensor.{DOMAIN}_llm_budget_remaining"

    async def async_added_to_hass(self) -> None:
        """Subscribe to real-time store updates."""
        self._unsub = self._store.async_subscribe(self._handle_store_update)

    async def async_will_remove_from_hass(self) -> None:
        """Unsubscribe cleanly on entity unload."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    @callback
    def _handle_store_update(self) -> None:
        self.async_write_ha_state()

    def _active_config(self) -> dict[str, Any]:
        entry = self._entry
        if getattr(self, "hass", None) is not None and getattr(entry, "entry_id", None):
            live = self.hass.config_entries.async_get_entry(entry.entry_id)
            if live is not None:
                entry = live
        return merge_entry_config(entry)

    def _budget_snapshot(self) -> tuple[int, int, int, bool, str, int, dict[str, Any]]:
        cfg = self._active_config()
        mode = str(cfg.get(CONF_OPERATING_MODE) or DEFAULT_OPERATING_MODE)
        daily_cap = int(cfg.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP)
        today_str = dt_util.now().date().isoformat()
        budget = self._store.data["budget"]
        used = (
            int(budget.get("llm_calls_used") or 0)
            if str(budget.get("date")) == today_str
            else 0
        )
        remaining = max(0, daily_cap - used) if mode == MODE_FULL else 0
        quiet_active = is_quiet_hours_active(
            str(cfg.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START),
            str(cfg.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END),
        )
        tracked = cfg.get(CONF_TRACKED_ENTITIES)
        cast_count = len(tracked) if isinstance(tracked, dict) else 0
        return remaining, daily_cap, used, quiet_active, mode, cast_count, cfg

    @property
    def native_value(self) -> int:
        """Return remaining LLM calls today (`0` in Lite Mode)."""
        remaining, _, _, _, _, _, _ = self._budget_snapshot()
        return remaining

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return quota breakdown, configured pacing/cooldowns, cast size, and Quiet Hours flag."""
        _, daily_cap, used, quiet_active, mode, cast_count, cfg = self._budget_snapshot()
        return {
            "operating_mode": mode,
            "daily_cap": daily_cap if mode == MODE_FULL else 0,
            "configured_daily_cap": daily_cap,
            "calls_used": used,
            "cast_count": cast_count,
            "quiet_hours_active": quiet_active,
            "global_banter_cooldown_min": int(
                cfg.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
            ),
            "per_entity_cooldown_min": int(
                cfg.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                or DEFAULT_PER_ENTITY_COOLDOWN_MIN
            ),
            "batch_window_sec": int(
                cfg.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC
            ),
            "llm_timeout_sec": int(
                cfg.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
            ),
        }
