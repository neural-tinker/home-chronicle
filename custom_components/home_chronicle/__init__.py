"""The HomeChronicle Home Assistant Custom Integration (Household Appliance Group Chat)."""

from __future__ import annotations

import asyncio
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
    parse_cast_members_input,
)
from .const import (
    CARD_SLUG,
    CONF_AUTO_CAST_APPLIANCES,
    CONF_BATCH_WINDOW_SEC,
    CONF_CAST_MEMBERS,
    CONF_CHRONICLE_CHIME_IN,
    CONF_CONVERSATION_AGENT_ID,
    CONF_CUSTOM_PERSONA_PROMPT,
    CONF_DAILY_LLM_CAP,
    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
    CONF_HOUSE_NAME,
    CONF_LLM_TIMEOUT_SEC,
    CONF_NARRATOR_PERSONA,
    CONF_OPERATING_MODE,
    CONF_PER_ENTITY_COOLDOWN_MIN,
    CONF_PERSON_PRIVACY,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_BATCH_WINDOW_SEC,
    DEFAULT_CHRONICLE_CHIME_IN,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
    DEFAULT_HOUSE_NAME,
    DEFAULT_LLM_TIMEOUT_SEC,
    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
    DOMAIN,
    FRONTEND_SCRIPT_URL,
    FULL_PERSONAS,
    MAX_BATCH_WINDOW_SEC,
    MAX_CAST_MEMBERS,
    MAX_CUSTOM_PERSONA_CHARS,
    MAX_DAILY_LLM_CAP,
    MAX_GLOBAL_BANTER_COOLDOWN_MIN,
    MAX_LLM_TIMEOUT_SEC,
    MAX_PER_ENTITY_COOLDOWN_MIN,
    MAX_PROMPT_TOPIC_CHARS,
    MIN_BATCH_WINDOW_SEC,
    MIN_DAILY_LLM_CAP,
    MIN_GLOBAL_BANTER_COOLDOWN_MIN,
    MIN_LLM_TIMEOUT_SEC,
    MIN_PER_ENTITY_COOLDOWN_MIN,
    MODE_FULL,
    MODE_LITE,
    OPERATING_MODES,
    PERSONA_OBSERVANT_HOME,
    PERSONA_OFF,
    PLATFORMS,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_TIERS,
    SERVICE_CLEAR_CHAT_HISTORY,
    SERVICE_DISMISS_CHAT_MESSAGE,
    SERVICE_PROMPT_BANTER,
    SERVICE_RESTORE_CHAT_MESSAGE,
    STATIC_URL_BASE,
)
from .discovery import (
    _safe_entity_registry,
    async_discover_persons,
    async_discover_tracked_entities,
    async_list_selectable_entities,
    build_auto_cast_member,
    format_entity_live_status,
    is_disallowed_cast_entity,
    is_entity_currently_active,
    resolve_user_person_identity,
)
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

PROMPT_BANTER_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Prompt Household Banter",
    "description": "Trigger an immediate household group-chat roll call or prompt exchange across active appliances and The House.",
    "fields": {
        "topic": {
            "name": "Optional Prompt / Topic",
            "description": "Optional prompt or household question (up to 160 characters) for The House and cast appliances to react to and argue about. Leave empty for a roll call.",
            "required": False,
            "example": "Why is the kitchen so hot?",
            "selector": {"text": {}},
        }
    },
}

DISMISS_CHAT_MESSAGE_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Dismiss Chat Message",
    "description": "Hide a single message from the Household Group Chat feed.",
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

RESTORE_CHAT_MESSAGE_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Restore Hidden Chat Message",
    "description": "Unhide a single hidden Group Chat message by ID, or unhide all hidden messages.",
    "fields": {
        "message_id": {
            "name": "Message ID",
            "description": "Identifier of a hidden Group Chat message to restore.",
            "required": False,
            "example": "msg_9f8e7d6c5b",
            "selector": {"text": {}},
        },
        "restore_all": {
            "name": "Restore All Hidden Messages",
            "description": "When true, unhides every hidden Group Chat message in the ring buffer.",
            "required": False,
            "example": False,
            "selector": {"boolean": {}},
        },
    },
}

CLEAR_CHAT_HISTORY_UI_DESCRIPTION: dict[str, Any] = {
    "name": "Clear Chat History",
    "description": "Clear the Household Group Chat ring buffer and post a fresh welcome message.",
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
    if isinstance(raw, dict) and isinstance(
        raw.get("runtime"), HomeChronicleRuntimeData
    ):
        return raw["runtime"]
    return None


def _register_services(hass: HomeAssistant) -> None:
    """Register HomeChronicle group-chat actions idempotently."""

    async def _resolve_service_caller(call: ServiceCall) -> tuple[bool, Any]:
        """Resolve user-initiated `call.context.user_id` vs. internal automation context."""
        user_id = call.context.user_id
        if not user_id:
            return False, None
        auth_mgr = getattr(hass, "auth", None)
        caller = (
            await auth_mgr.async_get_user(user_id)
            if auth_mgr is not None and hasattr(auth_mgr, "async_get_user")
            else None
        )
        if caller is not None:
            return True, caller

        @dataclass(frozen=True)
        class _UnprivilegedCaller:
            id: str
            is_admin: bool = False

        return True, _UnprivilegedCaller(id=str(user_id))

    async def _handle_prompt_banter(call: ServiceCall) -> ServiceResponse:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        has_user, caller = await _resolve_service_caller(call)
        if (
            has_user
            and bool(rt.manager.data["global_settings"].get("admin_control_only"))
            and not bool(getattr(caller, "is_admin", False))
        ):
            raise Unauthorized(context=call.context, user_id=call.context.user_id)
        topic = " ".join(str(call.data.get("topic") or "").split())[
            :MAX_PROMPT_TOPIC_CHARS
        ]
        result = await rt.engine.async_prompt_banter(
            topic=topic,
            caller_user=caller if has_user else None,
        )
        if call.return_response:
            return result
        return None

    async def _handle_dismiss_chat_message(call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        message_id = str(call.data["message_id"]).strip()
        if not message_id:
            raise ServiceValidationError("Provide a non-empty 'message_id'.")
        has_user, caller = await _resolve_service_caller(call)
        await rt.manager.async_mutate(
            user=caller,
            action="dismiss_chat_message",
            payload={"message_id": message_id},
            enforce_acl=has_user,
        )

    async def _handle_restore_chat_message(call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        restore_all = bool(call.data.get("restore_all", False))
        message_id = str(call.data.get("message_id") or "").strip()
        if not restore_all and not message_id:
            raise ServiceValidationError(
                "Provide either 'message_id' or 'restore_all: true' to restore hidden chat messages."
            )
        has_user, caller = await _resolve_service_caller(call)
        await rt.manager.async_mutate(
            user=caller,
            action="restore_chat_message",
            payload={"message_id": message_id, "restore_all": restore_all},
            enforce_acl=has_user,
        )

    async def _handle_clear_chat_history(call: ServiceCall) -> None:
        rt = _get_runtime(hass)
        if rt is None:
            raise ServiceValidationError("HomeChronicle is not currently loaded.")
        has_user, caller = await _resolve_service_caller(call)
        await rt.manager.async_mutate(
            user=caller,
            action="clear_chat_history",
            payload={},
            enforce_acl=has_user,
        )

    if not hass.services.has_service(DOMAIN, SERVICE_PROMPT_BANTER):
        hass.services.async_register(
            DOMAIN,
            SERVICE_PROMPT_BANTER,
            _handle_prompt_banter,
            schema=vol.Schema({vol.Optional("topic"): cv.string}),
            supports_response=SupportsResponse.OPTIONAL,
        )
        async_set_service_schema(
            hass, DOMAIN, SERVICE_PROMPT_BANTER, PROMPT_BANTER_UI_DESCRIPTION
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

    if not hass.services.has_service(DOMAIN, SERVICE_RESTORE_CHAT_MESSAGE):
        hass.services.async_register(
            DOMAIN,
            SERVICE_RESTORE_CHAT_MESSAGE,
            _handle_restore_chat_message,
            schema=vol.Schema(
                {
                    vol.Optional("message_id"): cv.string,
                    vol.Optional("restore_all", default=False): cv.boolean,
                }
            ),
        )
        async_set_service_schema(
            hass,
            DOMAIN,
            SERVICE_RESTORE_CHAT_MESSAGE,
            RESTORE_CHAT_MESSAGE_UI_DESCRIPTION,
        )

    if not hass.services.has_service(DOMAIN, SERVICE_CLEAR_CHAT_HISTORY):
        hass.services.async_register(
            DOMAIN,
            SERVICE_CLEAR_CHAT_HISTORY,
            _handle_clear_chat_history,
            schema=vol.Schema({}),
        )
        async_set_service_schema(
            hass,
            DOMAIN,
            SERVICE_CLEAR_CHAT_HISTORY,
            CLEAR_CHAT_HISTORY_UI_DESCRIPTION,
        )


def _unregister_services(hass: HomeAssistant) -> None:
    """Remove HomeChronicle services when the integration entry unloads."""
    for srv in (
        SERVICE_PROMPT_BANTER,
        SERVICE_DISMISS_CHAT_MESSAGE,
        SERVICE_RESTORE_CHAT_MESSAGE,
        SERVICE_CLEAR_CHAT_HISTORY,
    ):
        if hass.services.has_service(DOMAIN, srv):
            hass.services.async_remove(DOMAIN, srv)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up HomeChronicle base namespace (YAML configuration is not used)."""
    del hass, config
    return True


async def async_setup_entry(
    hass: HomeAssistant, entry: HomeChronicleConfigEntry
) -> bool:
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

    def _live_entry() -> ConfigEntry:
        return hass.config_entries.async_get_entry(entry.entry_id) or entry

    async def _ws_prompt_banter(
        payload: dict[str, Any], user: Any = None, **_kwargs: Any
    ) -> dict[str, Any]:
        topic = " ".join(str(payload.get("topic") or "").split())[
            :MAX_PROMPT_TOPIC_CHARS
        ]
        return await engine.async_prompt_banter(topic=topic, caller_user=user)

    async def _ws_suggest_cast_entities(
        is_admin: bool = False, **_kwargs: Any
    ) -> dict[str, Any]:
        if not is_admin:
            raise Unauthorized
        ent_reg = _safe_entity_registry(hass)
        reg_entries: dict[str, Any] = (
            dict(ent_reg.entities)
            if ent_reg is not None and hasattr(ent_reg, "entities")
            else {}
        )
        discovered = async_discover_tracked_entities(hass, cap=MAX_CAST_MEMBERS)
        suggestions: list[dict[str, Any]] = []
        for eid, alias in discovered.items():
            st = hass.states.get(eid)
            base_member = build_auto_cast_member(
                eid, alias, st, reg_entry=reg_entries.get(eid)
            )
            suggestions.append(
                {
                    **base_member,
                    "recommended": True,
                    "state": str(st.state) if st is not None else "unknown",
                    "live_status": format_entity_live_status(eid, st),
                    "is_active": is_entity_currently_active(eid, st),
                }
            )
        return {
            "recommended_entity_ids": list(discovered.keys()),
            "suggestions": suggestions,
        }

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
        if err == "non_generative_agent":
            return {
                "ok": False,
                "error": (
                    f"'{agent_id}' looks like Home Assistant's built-in intent pipeline "
                    "(no generative LLM attached). Select an Ollama, OpenAI, Gemini, or "
                    "LLM-backed Assist pipeline instead."
                ),
            }
        if err:
            return {
                "ok": False,
                "error": (
                    f"Could not reach '{agent_id}' within 5s. Confirm your Assist or Ollama "
                    "integration is running under Settings -> Devices & Services."
                ),
            }
        return {
            "ok": True,
            "agent_id": agent_id,
            "sample": sample or "Agent responded and is ready for Group Chat banter!",
        }

    setup_commit_lock = asyncio.Lock()

    async def _ws_configure_chronicle_setup(
        payload: dict[str, Any], is_admin: bool = False, **_kwargs: Any
    ) -> dict[str, Any]:
        if not is_admin:
            raise Unauthorized
        snapshot_cfg = merge_entry_config(_live_entry())
        mode = str(
            payload.get(CONF_OPERATING_MODE)
            or snapshot_cfg.get(CONF_OPERATING_MODE)
            or MODE_LITE
        ).strip().lower()
        if mode not in OPERATING_MODES:
            mode = MODE_LITE

        agent_raw = str(
            payload.get(
                CONF_CONVERSATION_AGENT_ID,
                snapshot_cfg.get(CONF_CONVERSATION_AGENT_ID) or "",
            )
        ).strip()

        if mode == MODE_FULL:
            err, _ = await async_validate_conversation_agent(hass, agent_raw)
            if err == "agent_required":
                raise ValueError(
                    "Select an Assist or Local LLM Conversation Agent, or switch to Built-in Local Banter."
                )
            if err == "non_generative_agent":
                raise ValueError(
                    f"'{agent_raw}' is the non-LLM intent pipeline. Pick an LLM-backed Assist or Ollama agent."
                )
            if err:
                raise ValueError(
                    f"Could not reach '{agent_raw}'. Confirm the LLM integration (e.g. Ollama) is running first."
                )

        async with setup_commit_lock:
            live_entry = _live_entry()
            cur_cfg = merge_entry_config(live_entry)
            allowed_personas = (
                {PERSONA_OFF, *FULL_PERSONAS}
                if mode == MODE_FULL
                else {PERSONA_OFF, PERSONA_OBSERVANT_HOME}
            )
            persona = str(
                payload.get(
                    CONF_NARRATOR_PERSONA,
                    cur_cfg.get(CONF_NARRATOR_PERSONA, PERSONA_OBSERVANT_HOME),
                )
            ).strip()
            if persona not in allowed_personas:
                persona = PERSONA_OBSERVANT_HOME

            custom_prompt = str(
                payload.get(
                    CONF_CUSTOM_PERSONA_PROMPT,
                    cur_cfg.get(CONF_CUSTOM_PERSONA_PROMPT, ""),
                )
            ).strip()
            if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
                raise ValueError(
                    f"Custom House Voice prompt must be {MAX_CUSTOM_PERSONA_CHARS} characters or fewer."
                )

            auto_cast = bool(
                payload.get(
                    CONF_AUTO_CAST_APPLIANCES,
                    cur_cfg.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES),
                )
            )
            chime_in = bool(
                payload.get(
                    CONF_CHRONICLE_CHIME_IN,
                    cur_cfg.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN),
                )
            )
            house_name = (
                str(
                    payload.get(
                        CONF_HOUSE_NAME,
                        cur_cfg.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME,
                    )
                ).strip()[:60]
                or DEFAULT_HOUSE_NAME
            )

            existing_tracked = (
                {
                    str(k).strip(): str(v)
                    for k, v in cur_cfg.get(CONF_TRACKED_ENTITIES, {}).items()
                    if str(k).strip() and not is_disallowed_cast_entity(str(k))
                }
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
                    and "." in str(eid).strip()
                    and not is_disallowed_cast_entity(str(eid))
                ][:MAX_CAST_MEMBERS]
                alias_overrides = (
                    payload.get("entity_aliases")
                    if isinstance(payload.get("entity_aliases"), dict)
                    else None
                )
                updated_tracked = parse_aliases_text(
                    alias_overrides, chosen_ids, existing_tracked, selectable
                )

            existing_cast = (
                list(cur_cfg.get(CONF_CAST_MEMBERS))
                if isinstance(cur_cfg.get(CONF_CAST_MEMBERS), list)
                else []
            )
            updated_cast = existing_cast
            if CONF_CAST_MEMBERS in payload:
                parsed_cast, cast_err = parse_cast_members_input(
                    payload.get(CONF_CAST_MEMBERS), updated_tracked
                )
                if cast_err:
                    raise ValueError("Invalid cast personality entry.")
                updated_cast = parsed_cast
            elif isinstance(payload.get("tracked_entity_ids"), list):
                # Keep custom overrides only for entities still in the cast
                updated_cast = [
                    c
                    for c in existing_cast
                    if isinstance(c, dict) and c.get("entity_id") in updated_tracked
                ]

            def _coerce_clamped_int(
                raw_val: Any, default: int, min_val: int, max_val: int, field_name: str
            ) -> int:
                if raw_val is None or raw_val == "":
                    return default
                if isinstance(raw_val, bool) or not isinstance(
                    raw_val, (int, float, str)
                ):
                    raise ValueError(f"Invalid integer value for '{field_name}'.")
                try:
                    parsed = int(round(float(raw_val)))
                except (TypeError, ValueError) as err:
                    raise ValueError(f"Invalid integer value for '{field_name}'.") from err
                return max(min_val, min(max_val, parsed))

            daily_cap = _coerce_clamped_int(
                payload.get(CONF_DAILY_LLM_CAP),
                int(cur_cfg.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP),
                MIN_DAILY_LLM_CAP,
                MAX_DAILY_LLM_CAP,
                CONF_DAILY_LLM_CAP,
            )
            global_cd = _coerce_clamped_int(
                payload.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN),
                int(
                    cur_cfg.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                    or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
                ),
                MIN_GLOBAL_BANTER_COOLDOWN_MIN,
                MAX_GLOBAL_BANTER_COOLDOWN_MIN,
                CONF_GLOBAL_BANTER_COOLDOWN_MIN,
            )
            entity_cd = _coerce_clamped_int(
                payload.get(CONF_PER_ENTITY_COOLDOWN_MIN),
                int(
                    cur_cfg.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                    or DEFAULT_PER_ENTITY_COOLDOWN_MIN
                ),
                MIN_PER_ENTITY_COOLDOWN_MIN,
                MAX_PER_ENTITY_COOLDOWN_MIN,
                CONF_PER_ENTITY_COOLDOWN_MIN,
            )
            batch_sec = _coerce_clamped_int(
                payload.get(CONF_BATCH_WINDOW_SEC),
                int(cur_cfg.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC),
                MIN_BATCH_WINDOW_SEC,
                MAX_BATCH_WINDOW_SEC,
                CONF_BATCH_WINDOW_SEC,
            )
            llm_timeout_sec = _coerce_clamped_int(
                payload.get(CONF_LLM_TIMEOUT_SEC),
                int(cur_cfg.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC),
                MIN_LLM_TIMEOUT_SEC,
                MAX_LLM_TIMEOUT_SEC,
                CONF_LLM_TIMEOUT_SEC,
            )

            new_options = dict(live_entry.options)
            new_options.update(
                {
                    CONF_HOUSE_NAME: house_name,
                    CONF_OPERATING_MODE: mode,
                    CONF_CONVERSATION_AGENT_ID: agent_raw if mode == MODE_FULL else None,
                    CONF_NARRATOR_PERSONA: persona,
                    CONF_CUSTOM_PERSONA_PROMPT: custom_prompt if mode == MODE_FULL else "",
                    CONF_CHRONICLE_CHIME_IN: chime_in,
                    CONF_AUTO_CAST_APPLIANCES: auto_cast,
                    CONF_TRACKED_ENTITIES: updated_tracked,
                    CONF_CAST_MEMBERS: updated_cast,
                    CONF_DAILY_LLM_CAP: daily_cap,
                    CONF_GLOBAL_BANTER_COOLDOWN_MIN: global_cd,
                    CONF_PER_ENTITY_COOLDOWN_MIN: entity_cd,
                    CONF_BATCH_WINDOW_SEC: batch_sec,
                    CONF_LLM_TIMEOUT_SEC: llm_timeout_sec,
                }
            )
            hass.config_entries.async_update_entry(
                live_entry, title=house_name, options=new_options
            )
            refreshed_cfg = merge_entry_config(_live_entry())
            runtime_data.config = refreshed_cfg
            if isinstance(hass.data.get(DOMAIN), dict):
                hass.data[DOMAIN]["config"] = refreshed_cfg
            engine.update_config(refreshed_cfg)
            store.bump_revision()
            await store.async_save_now()
            store.notify_subscribers()
            return {
                "operating_mode": mode,
                "conversation_agent_id": agent_raw if mode == MODE_FULL else None,
                "tracked_count": len(updated_tracked),
            }

    async def _ws_update_person_privacy(
        payload: dict[str, Any],
        user: Any = None,
        is_admin: bool = False,
        **_kwargs: Any,
    ) -> dict[str, Any]:
        entity_id = str(payload.get("entity_id") or "").strip().lower()
        if not entity_id.startswith("person.") or "." not in entity_id:
            raise ValueError("Invalid person entity_id.")
        tier = str(payload.get("tier") or "").strip().lower()
        if tier not in PRIVACY_TIERS:
            raise ValueError(f"Invalid privacy tier '{tier}'.")

        caller_info = resolve_user_person_identity(hass, user)
        if not is_admin and caller_info.get("person_entity_id") != entity_id:
            raise Unauthorized

        async with setup_commit_lock:
            live_entry = _live_entry()
            cur_cfg = merge_entry_config(live_entry)
            existing_privacy = (
                dict(cur_cfg.get(CONF_PERSON_PRIVACY))
                if isinstance(cur_cfg.get(CONF_PERSON_PRIVACY), dict)
                else {}
            )
            if hass.states.get(entity_id) is None and entity_id not in existing_privacy:
                raise ValueError(f"Unknown person entity '{entity_id}'.")

            updated_privacy = dict(existing_privacy)
            for p_id, _ in async_discover_persons(hass):
                updated_privacy.setdefault(p_id, PRIVACY_DASHBOARD_ONLY)
            updated_privacy[entity_id] = tier

            new_options = dict(live_entry.options)
            new_options[CONF_PERSON_PRIVACY] = updated_privacy
            hass.config_entries.async_update_entry(live_entry, options=new_options)
            refreshed_cfg = merge_entry_config(_live_entry())
            runtime_data.config = refreshed_cfg
            if isinstance(hass.data.get(DOMAIN), dict):
                hass.data[DOMAIN]["config"] = refreshed_cfg
            engine.update_config(refreshed_cfg)
            store.bump_revision()
            await store.async_save_now()
            store.notify_subscribers()
            return {"entity_id": entity_id, "tier": tier}

    store.register_action_handler("prompt_banter", _ws_prompt_banter)
    store.register_action_handler("suggest_cast_entities", _ws_suggest_cast_entities)
    store.register_action_handler(
        "test_conversation_agent", _ws_test_conversation_agent
    )
    store.register_action_handler(
        "configure_chronicle_setup", _ws_configure_chronicle_setup
    )
    store.register_action_handler(
        "update_person_privacy", _ws_update_person_privacy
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
        store.bump_revision()
        store.schedule_debounced_save()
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


async def async_unload_entry(
    hass: HomeAssistant, entry: HomeChronicleConfigEntry
) -> bool:
    """Unload HomeChronicle platforms, listeners, schedulers, and flush `.storage`."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not unload_ok:
        return False

    domain_data = hass.data.pop(DOMAIN, None)
    runtime_data: HomeChronicleRuntimeData | None = getattr(entry, "runtime_data", None)

    midnight_unsub: CALLBACK_TYPE | None = (
        runtime_data.midnight_unsub
        if runtime_data is not None
        else (
            domain_data.get("midnight_unsub") if isinstance(domain_data, dict) else None
        )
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
