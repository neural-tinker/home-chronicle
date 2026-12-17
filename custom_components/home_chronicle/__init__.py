"""The HomeChronicle Home Assistant Custom Integration."""

from __future__ import annotations

from contextlib import suppress
from datetime import datetime
from pathlib import Path
from typing import Any

from homeassistant.components import frontend
from homeassistant.components.http import StaticPathConfig
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import (
    CALLBACK_TYPE,
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
)
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.service import async_set_service_schema
from homeassistant.helpers.typing import ConfigType
import voluptuous as vol

from .config_flow import merge_entry_config
from .const import (
    CARD_SLUG,
    DOMAIN,
    FRONTEND_SCRIPT_URL,
    PLATFORMS,
    SERVICE_DISMISS_CHAT_MESSAGE,
    SERVICE_DISMISS_QUEST,
    SERVICE_REROLL_QUESTS,
    SERVICE_TRIGGER_WEEKLY_RECAP,
    STATIC_URL_BASE,
)
from .engine import HomeChronicleEngine
from .llm import HomeChronicleLlmGovernor
from .notifications import NotificationGatekeeper
from .storage import HomeChronicleStoreManager, async_remove_all_storage
from .websocket_api import async_register_websocket_commands

_ROUTES_REGISTERED_KEY = f"{DOMAIN}_routes_registered"

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)

DISMISS_QUEST_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Dismiss Quest",
    "description": "Remove an active LLM-generated quest from HomeChronicle.",
    "fields": {
        "quest_id": {
            "name": "Quest ID",
            "description": "Identifier of the active LLM quest to dismiss.",
            "required": True,
            "example": "llm_a1b2c3d4",
            "selector": {"text": {}},
        }
    },
}

REROLL_QUESTS_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Reroll Quests",
    "description": "Trigger a guarded Assist / LLM quest refresh consuming 1 priority budget credit.",
    "fields": {},
}

DISMISS_CHAT_MESSAGE_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Dismiss Chat Message",
    "description": "Mark an Appliance Group Chat message as dismissed.",
    "fields": {
        "message_id": {
            "name": "Message ID",
            "description": "Identifier of the Group Chat message to dismiss.",
            "required": True,
            "example": "msg_9f8e7d6c5b",
            "selector": {"text": {}},
        }
    },
}

TRIGGER_WEEKLY_RECAP_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Trigger Weekly Recap",
    "description": "Generate a structured Household RPG Recap summary.",
    "fields": {},
}


async def _async_register_lovelace_resource(hass: HomeAssistant) -> bool:
    """Register or update `/home_chronicle_static/home-chronicle.js` in Lovelace resources."""
    lovelace_data = hass.data.get(LOVELACE_DATA)
    resources = getattr(lovelace_data, "resources", None)
    if resources is None or not hasattr(resources, "async_create_item"):
        return False

    if not getattr(resources, "loaded", False):
        await resources.async_load()
        resources.loaded = True

    canonical_base = f"{STATIC_URL_BASE}/{CARD_SLUG}.js"
    matches = [
        item
        for item in (resources.async_items() or [])
        if str(item.get("url") or "").split("?", 1)[0].rstrip("/") == canonical_base
    ]

    if not matches:
        await resources.async_create_item(
            {"res_type": "module", "url": FRONTEND_SCRIPT_URL}
        )
    else:
        primary = matches[0]
        if (
            primary.get("url") != FRONTEND_SCRIPT_URL
            or primary.get("type") != "module"
        ):
            await resources.async_update_item(
                primary["id"],
                {"res_type": "module", "url": FRONTEND_SCRIPT_URL},
            )
        for duplicate in matches[1:]:
            with suppress(Exception):
                await resources.async_delete_item(duplicate["id"])
    return True


async def _async_unregister_lovelace_resource(hass: HomeAssistant) -> None:
    """Remove any `/home_chronicle_static/home-chronicle.js` entries from Lovelace resources."""
    lovelace_data = hass.data.get(LOVELACE_DATA)
    resources = getattr(lovelace_data, "resources", None)
    if resources is None or not hasattr(resources, "async_delete_item"):
        return

    if not getattr(resources, "loaded", False):
        await resources.async_load()
        resources.loaded = True

    canonical_base = f"{STATIC_URL_BASE}/{CARD_SLUG}.js"
    for item in list(resources.async_items() or []):
        if str(item.get("url") or "").split("?", 1)[0].rstrip("/") == canonical_base:
            with suppress(Exception):
                await resources.async_delete_item(item["id"])


async def _async_register_static_and_ws(hass: HomeAssistant) -> None:
    """Register static card bundle path and WebSocket endpoints once per HA runtime."""
    if not hass.data.get(_ROUTES_REGISTERED_KEY):
        frontend_dir = Path(__file__).parent / "frontend"
        if hass.http is not None:
            await hass.http.async_register_static_paths(
                [
                    StaticPathConfig(
                        STATIC_URL_BASE,
                        str(frontend_dir),
                        cache_headers=False,
                    )
                ]
            )
        async_register_websocket_commands(hass)
        hass.data[_ROUTES_REGISTERED_KEY] = True

    await _async_register_lovelace_resource(hass)
    with suppress(Exception):
        frontend.add_extra_js_url(hass, FRONTEND_SCRIPT_URL)


def _register_services(
    hass: HomeAssistant,
    store: HomeChronicleStoreManager,
    engine: HomeChronicleEngine,
    llm: HomeChronicleLlmGovernor,
) -> None:
    """Register HomeChronicle actions and UI schemas without working-tree YAML files."""

    async def _handle_dismiss_quest(call: ServiceCall) -> None:
        quest_id = str(call.data["quest_id"]).strip()
        if store.dismiss_quest(quest_id):
            await store.async_save_now()
            store.notify_subscribers()

    async def _handle_reroll_quests(_call: ServiceCall) -> None:
        await llm.async_generate_quests()

    async def _handle_dismiss_chat_message(call: ServiceCall) -> None:
        message_id = str(call.data["message_id"]).strip()
        if store.dismiss_chat_message(message_id):
            await store.async_save_now()
            store.notify_subscribers()

    async def _handle_trigger_weekly_recap(call: ServiceCall) -> ServiceResponse:
        recap = await engine.async_generate_weekly_recap()
        if call.return_response:
            return recap
        return None

    if not hass.services.has_service(DOMAIN, SERVICE_DISMISS_QUEST):
        hass.services.async_register(
            DOMAIN,
            SERVICE_DISMISS_QUEST,
            _handle_dismiss_quest,
            schema=vol.Schema({vol.Required("quest_id"): cv.string}),
        )
        async_set_service_schema(
            hass, DOMAIN, SERVICE_DISMISS_QUEST, DISMISS_QUEST_UI_DESCRIPTION
        )

    if not hass.services.has_service(DOMAIN, SERVICE_REROLL_QUESTS):
        hass.services.async_register(
            DOMAIN,
            SERVICE_REROLL_QUESTS,
            _handle_reroll_quests,
            schema=vol.Schema({}),
        )
        async_set_service_schema(
            hass, DOMAIN, SERVICE_REROLL_QUESTS, REROLL_QUESTS_UI_DESCRIPTION
        )

    if not hass.services.has_service(DOMAIN, SERVICE_DISMISS_CHAT_MESSAGE):
        hass.services.async_register(
            DOMAIN,
            SERVICE_DISMISS_CHAT_MESSAGE,
            _handle_dismiss_chat_message,
            schema=vol.Schema({vol.Required("message_id"): cv.string}),
        )
        async_set_service_schema(
            hass,
            DOMAIN,
            SERVICE_DISMISS_CHAT_MESSAGE,
            DISMISS_CHAT_MESSAGE_UI_DESCRIPTION,
        )

    if not hass.services.has_service(DOMAIN, SERVICE_TRIGGER_WEEKLY_RECAP):
        hass.services.async_register(
            DOMAIN,
            SERVICE_TRIGGER_WEEKLY_RECAP,
            _handle_trigger_weekly_recap,
            schema=vol.Schema({}),
            supports_response=SupportsResponse.OPTIONAL,
        )
        async_set_service_schema(
            hass,
            DOMAIN,
            SERVICE_TRIGGER_WEEKLY_RECAP,
            TRIGGER_WEEKLY_RECAP_UI_DESCRIPTION,
        )


def _unregister_services(hass: HomeAssistant) -> None:
    """Remove HomeChronicle services when the integration entry unloads."""
    for srv in (
        SERVICE_DISMISS_QUEST,
        SERVICE_REROLL_QUESTS,
        SERVICE_DISMISS_CHAT_MESSAGE,
        SERVICE_TRIGGER_WEEKLY_RECAP,
    ):
        if hass.services.has_service(DOMAIN, srv):
            hass.services.async_remove(DOMAIN, srv)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up HomeChronicle base namespace (YAML configuration is not used)."""
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up HomeChronicle from a UI ConfigEntry."""
    await _async_register_static_and_ws(hass)

    merged_cfg = merge_entry_config(entry)
    store = HomeChronicleStoreManager(hass)
    await store.async_load()
    store.set_runtime_config(merged_cfg)

    gatekeeper = NotificationGatekeeper(hass)
    llm = HomeChronicleLlmGovernor(hass, store)
    llm.update_config(merged_cfg)

    engine = HomeChronicleEngine(hass, store, llm, gatekeeper)
    engine.update_config(merged_cfg)

    async def _ws_reroll_quests(**_kwargs: Any) -> dict[str, Any]:
        generated = await llm.async_generate_quests()
        return {"generated_count": len(generated)}

    async def _ws_trigger_recap(**_kwargs: Any) -> dict[str, Any]:
        recap = await engine.async_generate_weekly_recap()
        return {"recap": recap}

    store.register_action_handler("reroll_quests", _ws_reroll_quests)
    store.register_action_handler("trigger_weekly_recap", _ws_trigger_recap)

    await engine.async_start()

    async def _async_midnight_tick(now: datetime) -> None:
        await engine.async_check_midnight_rollover(now=now)

    midnight_unsub: CALLBACK_TYPE = async_track_time_change(
        hass, _async_midnight_tick, hour=0, minute=0, second=5
    )

    async def _async_options_updated(
        _hass: HomeAssistant, updated_entry: ConfigEntry
    ) -> None:
        new_cfg = merge_entry_config(updated_entry)
        hass.data[DOMAIN]["config"] = new_cfg
        engine.update_config(new_cfg)
        store.notify_subscribers()

    entry.async_on_unload(entry.add_update_listener(_async_options_updated))

    hass.data[DOMAIN] = {
        "entry_id": entry.entry_id,
        "config": merged_cfg,
        "manager": store,
        "llm": llm,
        "engine": engine,
        "gatekeeper": gatekeeper,
        "midnight_unsub": midnight_unsub,
    }

    _register_services(hass, store, engine, llm)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload HomeChronicle platforms, listeners, schedulers, and flush `.storage`."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not unload_ok:
        return False

    domain_data = hass.data.pop(DOMAIN, None)
    if isinstance(domain_data, dict):
        midnight_unsub: CALLBACK_TYPE | None = domain_data.get("midnight_unsub")
        if midnight_unsub is not None:
            midnight_unsub()

        engine: HomeChronicleEngine | None = domain_data.get("engine")
        if engine is not None:
            await engine.async_stop()

        llm: HomeChronicleLlmGovernor | None = domain_data.get("llm")
        if llm is not None:
            await llm.async_stop()

        store: HomeChronicleStoreManager | None = domain_data.get("manager")
        if store is not None:
            await store.async_unload()

    _unregister_services(hass)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove Lovelace resource and all `.storage/home_chronicle*` files on uninstall."""
    extra_urls = hass.data.get(frontend.DATA_EXTRA_MODULE_URL)
    if hasattr(extra_urls, "discard"):
        extra_urls.discard(FRONTEND_SCRIPT_URL)
    await _async_unregister_lovelace_resource(hass)
    await async_remove_all_storage(hass)
