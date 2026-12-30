"""The HomeChronicle Home Assistant Custom Integration."""

from __future__ import annotations

from contextlib import suppress
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, TypeAlias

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
from homeassistant.exceptions import ServiceValidationError, Unauthorized
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.service import async_set_service_schema
from homeassistant.helpers.typing import ConfigType
import voluptuous as vol

from .config_flow import (
    async_validate_conversation_agent,
    merge_entry_config,
    parse_aliases_text,
)
from .const import (
    CARD_SLUG,
    CONF_AUTO_CAST_APPLIANCES,
    CONF_CONVERSATION_AGENT_ID,
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_HOUSE_NAME,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_HOUSE_NAME,
    DOMAIN,
    FRONTEND_SCRIPT_URL,
    FULL_PERSONAS,
    MAX_CUSTOM_PERSONA_CHARS,
    MODE_FULL,
    MODE_LITE,
    OPERATING_MODES,
    PERSONA_HOME_NARRATOR,
    PERSONA_OFF,
    PLATFORMS,
    SERVICE_DISMISS_CHAT_MESSAGE,
    SERVICE_DISMISS_QUEST,
    SERVICE_REROLL_QUESTS,
    SERVICE_SPARK_PULSE,
    SERVICE_TRIGGER_WEEKLY_RECAP,
    STATIC_URL_BASE,
)
from .discovery import async_list_selectable_entities
from .engine import HomeChronicleEngine
from .llm import HomeChronicleLlmGovernor
from .notifications import NotificationGatekeeper
from .storage import HomeChronicleStoreManager, async_remove_all_storage
from .websocket_api import async_register_websocket_commands


@dataclass
class HomeChronicleRuntimeData:
    """Typed per-ConfigEntry runtime bundle (`WBI-LIFECYCLE`)."""

    entry_id: str
    config: dict[str, Any]
    manager: HomeChronicleStoreManager
    llm: HomeChronicleLlmGovernor
    engine: HomeChronicleEngine
    gatekeeper: NotificationGatekeeper
    midnight_unsub: CALLBACK_TYPE | None = None


HomeChronicleConfigEntry: TypeAlias = ConfigEntry[HomeChronicleRuntimeData]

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
    "name": "Shuffle or Reroll Quests",
    "description": "Generate bespoke Assist / LLM quests in Full Mode (1 priority credit), or shuffle device-matched Spark Quests in Local Mode.",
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

SPARK_PULSE_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Trigger Spark Pulse Check-In",
    "description": "Complete the First Spark starter quest or log a live household appliance pulse check-in.",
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


def _get_runtime(hass: HomeAssistant) -> HomeChronicleRuntimeData | None:
    """Resolve current active `HomeChronicleRuntimeData` across reloads."""
    raw = hass.data.get(DOMAIN)
    if isinstance(raw, dict) and isinstance(raw.get("runtime"), HomeChronicleRuntimeData):
        return raw["runtime"]
    return None


def _register_services(hass: HomeAssistant) -> None:
    """Register HomeChronicle actions idempotently resolving active runtime per call."""

    async def _handle_dismiss_quest(call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        quest_id = str(call.data["quest_id"]).strip()
        if rt.manager.dismiss_quest(quest_id):
            await rt.manager.async_save_now()
            rt.manager.notify_subscribers()

    async def _handle_reroll_quests(_call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        if rt.llm.is_full_mode_enabled() and rt.llm.can_spend_budget(priority=True):
            generated = await rt.llm.async_generate_quests()
            if generated:
                return
        await rt.engine.async_shuffle_local_quests()

    async def _handle_dismiss_chat_message(call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        message_id = str(call.data["message_id"]).strip()
        if rt.manager.dismiss_chat_message(message_id):
            await rt.manager.async_save_now()
            rt.manager.notify_subscribers()

    async def _handle_trigger_weekly_recap(call: ServiceCall) -> ServiceResponse:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        recap = await rt.engine.async_generate_weekly_recap()
        if call.return_response:
            return recap
        return None

    async def _handle_spark_pulse(call: ServiceCall) -> ServiceResponse:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        result = await rt.engine.async_trigger_spark_pulse()
        if call.return_response:
            return result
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

    if not hass.services.has_service(DOMAIN, SERVICE_SPARK_PULSE):
        hass.services.async_register(
            DOMAIN,
            SERVICE_SPARK_PULSE,
            _handle_spark_pulse,
            schema=vol.Schema({}),
            supports_response=SupportsResponse.OPTIONAL,
        )
        async_set_service_schema(
            hass,
            DOMAIN,
            SERVICE_SPARK_PULSE,
            SPARK_PULSE_UI_DESCRIPTION,
        )


def _unregister_services(hass: HomeAssistant) -> None:
    """Remove HomeChronicle services when the integration entry unloads."""
    for srv in (
        SERVICE_DISMISS_QUEST,
        SERVICE_REROLL_QUESTS,
        SERVICE_DISMISS_CHAT_MESSAGE,
        SERVICE_TRIGGER_WEEKLY_RECAP,
        SERVICE_SPARK_PULSE,
    ):
        if hass.services.has_service(DOMAIN, srv):
            hass.services.async_remove(DOMAIN, srv)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up HomeChronicle base namespace (YAML configuration is not used)."""
    del hass, config
    return True


async def async_setup_entry(hass: HomeAssistant, entry: HomeChronicleConfigEntry) -> bool:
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
        if llm.is_full_mode_enabled() and llm.can_spend_budget(priority=True):
            generated = await llm.async_generate_quests()
            if generated:
                return {"generated_count": len(generated), "mode": "full"}
        shuffled = await engine.async_shuffle_local_quests()
        return {"generated_count": len(shuffled), "mode": "lite"}

    async def _ws_trigger_recap(**_kwargs: Any) -> dict[str, Any]:
        recap = await engine.async_generate_weekly_recap()
        return {"recap": recap}

    async def _ws_spark_pulse(**_kwargs: Any) -> dict[str, Any]:
        return await engine.async_trigger_spark_pulse()

    async def _ws_test_conversation_agent(
        payload: dict[str, Any], is_admin: bool = False, **_kwargs: Any
    ) -> dict[str, Any]:
        if not is_admin:
            raise Unauthorized
        agent_id = str(payload.get("conversation_agent_id") or "").strip()
        err, sample = await async_validate_conversation_agent(hass, agent_id)
        if err == "agent_required":
            return {
                "ok": False,
                "error": "Pick or enter a Conversation Agent ID first.",
            }
        if err:
            return {
                "ok": False,
                "error": (
                    f"Could not reach '{agent_id}' within 5s. Confirm your Assist or Ollama "
                    "integration is running under Settings → Devices & Services."
                ),
            }
        return {
            "ok": True,
            "agent_id": agent_id,
            "sample": sample or "Agent responded and is ready for HomeChronicle!",
        }

    async def _ws_configure_chronicle_setup(
        payload: dict[str, Any], is_admin: bool = False, **_kwargs: Any
    ) -> dict[str, Any]:
        if not is_admin:
            raise Unauthorized
        cur_cfg = merge_entry_config(entry)
        mode = str(
            payload.get(CONF_OPERATING_MODE)
            or cur_cfg.get(CONF_OPERATING_MODE)
            or MODE_LITE
        ).strip().lower()
        if mode not in OPERATING_MODES:
            mode = MODE_LITE

        agent_raw = str(
            payload.get(
                CONF_CONVERSATION_AGENT_ID,
                cur_cfg.get(CONF_CONVERSATION_AGENT_ID) or "",
            )
        ).strip()

        if mode == MODE_FULL:
            err, _ = await async_validate_conversation_agent(hass, agent_raw)
            if err == "agent_required":
                raise ValueError(
                    "Select an Assist or Local LLM Conversation Agent, or switch to Built-in Local Storyteller."
                )
            if err:
                raise ValueError(
                    f"Could not reach '{agent_raw}'. Confirm the LLM integration (e.g. Ollama) is running first."
                )

        allowed_personas = (
            {PERSONA_OFF, *FULL_PERSONAS}
            if mode == MODE_FULL
            else {PERSONA_OFF, PERSONA_HOME_NARRATOR}
        )
        persona = str(
            payload.get(
                CONF_NARRATOR_PERSONA,
                cur_cfg.get(CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR),
            )
        ).strip()
        if persona not in allowed_personas:
            persona = PERSONA_HOME_NARRATOR

        custom_prompt = str(
            payload.get(
                CONF_CUSTOM_PERSONA_PROMPT,
                cur_cfg.get(CONF_CUSTOM_PERSONA_PROMPT, ""),
            )
        ).strip()
        if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
            raise ValueError(
                f"Custom persona prompt must be {MAX_CUSTOM_PERSONA_CHARS} characters or fewer."
            )

        auto_cast = bool(
            payload.get(
                CONF_AUTO_CAST_APPLIANCES,
                cur_cfg.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES),
            )
        )
        house_name = str(
            payload.get(
                CONF_HOUSE_NAME,
                cur_cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME,
            )
        ).strip()[:60] or DEFAULT_HOUSE_NAME

        existing_tracked = (
            dict(cur_cfg.get(CONF_TRACKED_ENTITIES))
            if isinstance(cur_cfg.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        updated_tracked = existing_tracked
        if isinstance(payload.get("tracked_entity_ids"), list):
            selectable = async_list_selectable_entities(
                hass, include_existing=existing_tracked
            )
            chosen_ids = [
                str(eid).strip()
                for eid in payload["tracked_entity_ids"]
                if str(eid).strip()
            ]
            updated_tracked = parse_aliases_text(
                None, chosen_ids, existing_tracked, selectable
            )

        new_options = dict(entry.options)
        new_options.update(
            {
                CONF_HOUSE_NAME: house_name,
                CONF_OPERATING_MODE: mode,
                CONF_CONVERSATION_AGENT_ID: agent_raw if mode == MODE_FULL else None,
                CONF_NARRATOR_PERSONA: persona,
                CONF_CUSTOM_PERSONA_PROMPT: custom_prompt if mode == MODE_FULL else "",
                CONF_AUTO_CAST_APPLIANCES: auto_cast,
                CONF_TRACKED_ENTITIES: updated_tracked,
            }
        )
        hass.config_entries.async_update_entry(entry, options=new_options)
        # Ensure immediate state reflection even before async update listener settles
        refreshed_cfg = merge_entry_config(entry)
        runtime_data.config = refreshed_cfg
        if isinstance(hass.data.get(DOMAIN), dict):
            hass.data[DOMAIN]["config"] = refreshed_cfg
        engine.update_config(refreshed_cfg)
        await store.async_save_now()
        store.notify_subscribers()
        return {
            "operating_mode": mode,
            "conversation_agent_id": agent_raw if mode == MODE_FULL else None,
            "tracked_count": len(updated_tracked),
        }

    store.register_action_handler("reroll_quests", _ws_reroll_quests)
    store.register_action_handler("trigger_weekly_recap", _ws_trigger_recap)
    store.register_action_handler("spark_pulse", _ws_spark_pulse)
    store.register_action_handler("test_conversation_agent", _ws_test_conversation_agent)
    store.register_action_handler(
        "configure_chronicle_setup", _ws_configure_chronicle_setup
    )

    await engine.async_start()

    async def _async_midnight_tick(now: datetime) -> None:
        await engine.async_check_midnight_rollover(now=now)

    midnight_unsub: CALLBACK_TYPE = async_track_time_change(
        hass, _async_midnight_tick, hour=0, minute=0, second=5
    )

    runtime_data = HomeChronicleRuntimeData(
        entry_id=entry.entry_id,
        config=merged_cfg,
        manager=store,
        llm=llm,
        engine=engine,
        gatekeeper=gatekeeper,
        midnight_unsub=midnight_unsub,
    )
    entry.runtime_data = runtime_data

    async def _async_options_updated(
        _hass: HomeAssistant, updated_entry: ConfigEntry
    ) -> None:
        new_cfg = merge_entry_config(updated_entry)
        runtime_data.config = new_cfg
        if isinstance(hass.data.get(DOMAIN), dict):
            hass.data[DOMAIN]["config"] = new_cfg
        engine.update_config(new_cfg)
        store.notify_subscribers()

    entry.async_on_unload(entry.add_update_listener(_async_options_updated))

    hass.data[DOMAIN] = {
        "runtime": runtime_data,
        "entry_id": entry.entry_id,
        "config": merged_cfg,
        "manager": store,
        "llm": llm,
        "engine": engine,
        "gatekeeper": gatekeeper,
        "midnight_unsub": midnight_unsub,
    }

    _register_services(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: HomeChronicleConfigEntry) -> bool:
    """Unload HomeChronicle platforms, listeners, schedulers, and flush `.storage`."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not unload_ok:
        return False

    domain_data = hass.data.pop(DOMAIN, None)
    runtime_data: HomeChronicleRuntimeData | None = getattr(entry, "runtime_data", None)

    midnight_unsub: CALLBACK_TYPE | None = (
        runtime_data.midnight_unsub
        if runtime_data is not None
        else (domain_data.get("midnight_unsub") if isinstance(domain_data, dict) else None)
    )
    if midnight_unsub is not None:
        midnight_unsub()

    engine: HomeChronicleEngine | None = (
        runtime_data.engine
        if runtime_data is not None
        else (domain_data.get("engine") if isinstance(domain_data, dict) else None)
    )
    if engine is not None:
        await engine.async_stop()

    llm: HomeChronicleLlmGovernor | None = (
        runtime_data.llm
        if runtime_data is not None
        else (domain_data.get("llm") if isinstance(domain_data, dict) else None)
    )
    if llm is not None:
        await llm.async_stop()

    store: HomeChronicleStoreManager | None = (
        runtime_data.manager
        if runtime_data is not None
        else (domain_data.get("manager") if isinstance(domain_data, dict) else None)
    )
    if store is not None:
        await store.async_unload()

    _unregister_services(hass)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove Lovelace resource and all `.storage/home_chronicle*` files on uninstall."""
    del entry
    extra_urls = hass.data.get(frontend.DATA_EXTRA_MODULE_URL)
    if hasattr(extra_urls, "discard"):
        extra_urls.discard(FRONTEND_SCRIPT_URL)
    await _async_unregister_lovelace_resource(hass)
    await async_remove_all_storage(hass)
