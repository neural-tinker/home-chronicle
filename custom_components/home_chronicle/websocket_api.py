"""WebSocket API for HomeChronicle companion Lovelace card (non-admin household sync)."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.components.websocket_api import ActiveConnection
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
import voluptuous as vol

from .const import (
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    DOMAIN,
)
from .notifications import is_quiet_hours_active
from .storage import HomeChronicleStoreManager


def _get_manager(hass: HomeAssistant) -> HomeChronicleStoreManager | None:
    domain_data = hass.data.get(DOMAIN)
    if not isinstance(domain_data, dict):
        return None
    return domain_data.get("manager")


def _is_quiet_now(hass: HomeAssistant) -> bool:
    domain_data = hass.data.get(DOMAIN)
    cfg = domain_data.get("config", {}) if isinstance(domain_data, dict) else {}
    return is_quiet_hours_active(
        str(cfg.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START),
        str(cfg.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END),
    )


@callback
def async_register_websocket_commands(hass: HomeAssistant) -> None:
    """Register HomeChronicle WebSocket commands (available to all authenticated users)."""
    websocket_api.async_register_command(hass, ws_get_state)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_mutate)
    websocket_api.async_register_command(hass, ws_chat_subscribe)
    websocket_api.async_register_command(hass, ws_chat_dismiss)
    websocket_api.async_register_command(hass, ws_chat_restore)
    websocket_api.async_register_command(hass, ws_household_users)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/get_state",
        vol.Optional("include_roasts", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_get_state(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return full HomeChronicle state snapshot for the caller."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    await manager.async_load()
    user_id = connection.user.id if connection.user else None
    is_admin = bool(connection.user and connection.user.is_admin)
    state = manager.get_state_for_user(
        user_id,
        is_admin=is_admin,
        include_roasts=bool(msg.get("include_roasts", True)),
        quiet_hours_active=_is_quiet_now(hass),
    )
    connection.send_result(msg["id"], state)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/subscribe",
        vol.Optional("include_roasts", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_subscribe(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Subscribe to real-time HomeChronicle household group-chat and cast updates."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    await manager.async_load()
    msg_id = msg["id"]
    user_id = connection.user.id if connection.user else None
    is_admin = bool(connection.user and connection.user.is_admin)
    include_roasts = bool(msg.get("include_roasts", True))

    @callback
    def _push_update() -> None:
        state = manager.get_state_for_user(
            user_id,
            is_admin=is_admin,
            include_roasts=include_roasts,
            quiet_hours_active=_is_quiet_now(hass),
        )
        connection.send_message(websocket_api.event_message(msg_id, state))

    connection.subscriptions[msg_id] = manager.async_subscribe(_push_update)
    connection.send_result(msg_id)
    _push_update()


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/chat/subscribe",
        vol.Optional("include_roasts", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_chat_subscribe(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Subscribe specifically to the 50-message `group_chat` ring buffer."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    await manager.async_load()
    msg_id = msg["id"]
    include_roasts = bool(msg.get("include_roasts", True))

    @callback
    def _push_chat() -> None:
        feed = manager.get_chat_feed_for_user(include_roasts=include_roasts)
        connection.send_message(
            websocket_api.event_message(
                msg_id,
                {
                    "revision": feed["revision"],
                    "messages": feed["group_chat"],
                },
            )
        )

    connection.subscriptions[msg_id] = manager.async_subscribe(_push_chat)
    connection.send_result(msg_id)
    _push_chat()


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/chat/dismiss",
        vol.Required("message_id"): str,
    }
)
@websocket_api.async_response
async def ws_chat_dismiss(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Dismiss a Group Chat message by `message_id`."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    try:
        state, meta = await manager.async_mutate(
            user=connection.user,
            action="dismiss_chat_message",
            payload={"message_id": msg["message_id"]},
        )
    except Unauthorized:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNAUTHORIZED,
            "You do not have permission for this action.",
        )
        return
    except (ValueError, TypeError) as err:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_INVALID_FORMAT,
            str(err),
        )
        return
    connection.send_result(msg["id"], {"state": state, "meta": meta})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/chat/restore",
        vol.Optional("message_id", default=""): str,
        vol.Optional("restore_all", default=False): bool,
    }
)
@websocket_api.async_response
async def ws_chat_restore(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Unhide a single Group Chat message by `message_id` or restore all hidden messages."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    try:
        state, meta = await manager.async_mutate(
            user=connection.user,
            action="restore_chat_message",
            payload={
                "message_id": msg.get("message_id", ""),
                "restore_all": bool(msg.get("restore_all", False)),
            },
        )
    except Unauthorized:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNAUTHORIZED,
            "You do not have permission for this action.",
        )
        return
    except (ValueError, TypeError) as err:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_INVALID_FORMAT,
            str(err),
        )
        return
    connection.send_result(msg["id"], {"state": state, "meta": meta})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/mutate",
        vol.Required("action"): str,
        vol.Optional("payload", default={}): dict,
        vol.Optional("op_id"): vol.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_mutate(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Execute an atomic mutation for any authorized household user."""
    manager = _get_manager(hass)
    if manager is None:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNKNOWN_COMMAND,
            "HomeChronicle integration is not loaded.",
        )
        return
    try:
        state, meta = await manager.async_mutate(
            user=connection.user,
            action=msg["action"],
            payload=msg.get("payload") or {},
            op_id=msg.get("op_id"),
        )
    except Unauthorized:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_UNAUTHORIZED,
            "You do not have permission for this action.",
        )
        return
    except KeyError as err:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_NOT_FOUND,
            str(err),
        )
        return
    except (ValueError, TypeError) as err:
        connection.send_error(
            msg["id"],
            websocket_api.ERR_INVALID_FORMAT,
            str(err),
        )
        return

    connection.send_result(msg["id"], {"state": state, "meta": meta})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/household_users",
    }
)
@websocket_api.async_response
async def ws_household_users(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return active non-system Home Assistant users."""
    users = await hass.auth.async_get_users()
    household = [
        {
            "id": u.id,
            "name": u.name or u.id,
            "is_admin": bool(u.is_admin),
        }
        for u in users
        if u.is_active and not u.system_generated
    ]
    connection.send_result(msg["id"], household)
