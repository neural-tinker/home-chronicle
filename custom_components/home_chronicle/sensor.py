"""Core HomeChronicle sensors (`house_level`, `latest_unlock`, `llm_budget_remaining`)."""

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
    CONF_DAILY_LLM_CAP,
    CONF_OPERATING_MODE,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_OPERATING_MODE,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    DOMAIN,
    MODE_FULL,
    PRIORITY_RESERVE_RATIO,
    VERSION,
    compute_level_from_xp,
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
        model="Household RPG & Lore Observer",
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
    async_add_entities(
        [
            HomeChronicleHouseLevelSensor(entry, store),
            HomeChronicleLatestUnlockSensor(entry, store),
            HomeChronicleLlmBudgetSensor(entry, store),
        ]
    )


class _BaseHomeChronicleSensor(SensorEntity):
    """Shared base class subscribing to `HomeChronicleStoreManager` updates."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(
        self,
        entry: ConfigEntry,
        store: HomeChronicleStoreManager,
        object_key: str,
        friendly_name: str,
        icon: str,
    ) -> None:
        """Initialize base sensor metadata."""
        self._entry = entry
        self._store = store
        self._unsub: CALLBACK_TYPE | None = None
        self._attr_unique_id = f"{DOMAIN}_{object_key}"
        self._attr_name = friendly_name
        self._attr_icon = icon
        self._attr_device_info = build_chronicle_device_info(entry)
        self.entity_id = f"sensor.{DOMAIN}_{object_key}"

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


class HomeChronicleHouseLevelSensor(_BaseHomeChronicleSensor):
    """Expose current integer House Level, XP progress, title, and active streaks."""

    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: ConfigEntry, store: HomeChronicleStoreManager) -> None:
        """Initialize `sensor.home_chronicle_house_level`."""
        super().__init__(
            entry,
            store,
            "house_level",
            "House Level",
            "mdi:shield-crown-outline",
        )

    @property
    def native_value(self) -> int:
        """Return integer house level."""
        xp = int(self._store.data["house"].get("xp") or 0)
        level, _, _ = compute_level_from_xp(xp)
        return level

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return XP, XP-to-next-level, title, and active streaks summary."""
        xp = int(self._store.data["house"].get("xp") or 0)
        _, xp_to_next, house_title = compute_level_from_xp(xp)
        streaks = self._store.data.get("streaks", {})
        summary = [
            f"{s.get('title', sid)}: {int(s.get('current') or 0)}d"
            for sid, s in streaks.items()
            if isinstance(s, dict) and int(s.get("current") or 0) > 0
        ]
        return {
            "xp": xp,
            "xp_to_next_level": xp_to_next,
            "title": house_title,
            "active_streaks_summary": summary,
        }


class HomeChronicleLatestUnlockSensor(_BaseHomeChronicleSensor):
    """Expose most recently unlocked achievement title and lore attributes."""

    def __init__(self, entry: ConfigEntry, store: HomeChronicleStoreManager) -> None:
        """Initialize `sensor.home_chronicle_latest_unlock`."""
        super().__init__(
            entry,
            store,
            "latest_unlock",
            "Latest Unlock",
            "mdi:trophy-award",
        )

    def _latest(self) -> dict[str, Any] | None:
        unlocked = self._store.data["quests"].get("unlocked") or []
        return unlocked[-1] if unlocked else None

    @property
    def native_value(self) -> str:
        """Return latest achievement title or `'Awaiting First Chronicle'`."""
        latest = self._latest()
        if latest and latest.get("title"):
            return str(latest["title"])
        return "Awaiting First Chronicle"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return structured metadata for the latest unlock."""
        latest = self._latest() or {}
        return {
            "description": str(latest.get("description") or ""),
            "rarity": str(latest.get("rarity") or "none"),
            "xp": int(latest.get("xp") or 0),
            "unlocked_at": latest.get("unlocked_at"),
            "flavor_text": str(latest.get("flavor_text") or ""),
        }


class HomeChronicleLlmBudgetSensor(_BaseHomeChronicleSensor):
    """Expose remaining daily LLM budget credits and priority reserve status."""

    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: ConfigEntry, store: HomeChronicleStoreManager) -> None:
        """Initialize `sensor.home_chronicle_llm_budget_remaining`."""
        super().__init__(
            entry,
            store,
            "llm_budget_remaining",
            "LLM Budget Remaining",
            "mdi:lightning-bolt-outline",
        )

    def _budget_snapshot(self) -> tuple[int, int, int, bool, bool, str]:
        cfg = merge_entry_config(self._entry)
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
        in_reserve = mode == MODE_FULL and used >= int(daily_cap * PRIORITY_RESERVE_RATIO)
        quiet_active = is_quiet_hours_active(
            str(cfg.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START),
            str(cfg.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END),
        )
        return remaining, daily_cap, used, in_reserve, quiet_active, mode

    @property
    def native_value(self) -> int:
        """Return remaining LLM calls today (`0` in Lite Mode)."""
        remaining, _, _, _, _, _ = self._budget_snapshot()
        return remaining

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return quota breakdown, 80/20 reserve status, and Quiet Hours flag."""
        _, daily_cap, used, in_reserve, quiet_active, mode = self._budget_snapshot()
        return {
            "operating_mode": mode,
            "daily_cap": daily_cap if mode == MODE_FULL else 0,
            "calls_used": used,
            "in_priority_reserve": in_reserve,
            "quiet_hours_active": quiet_active,
        }
