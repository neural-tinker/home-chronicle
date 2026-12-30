"""4-step initial Config Flow and menu-driven Options Flow for HomeChronicle."""

from __future__ import annotations

import asyncio
import json
import re
from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv, selector
import voluptuous as vol

from .const import (
    CARD_TITLE,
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
    CONF_NOTIFY_TARGET,
    CONF_OPERATING_MODE,
    CONF_PER_ENTITY_COOLDOWN_MIN,
    CONF_PERSON_PRIVACY,
    CONF_QUIET_HOURS_END,
    CONF_QUIET_HOURS_START,
    CONF_TRACKED_ENTITIES,
    DEFAULT_AUTO_CAST_APPLIANCES,
    DEFAULT_BATCH_WINDOW_SEC,
    DEFAULT_CHRONICLE_CHIME_IN,
    DEFAULT_CUSTOM_PERSONA_PROMPT,
    DEFAULT_DAILY_LLM_CAP,
    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
    DEFAULT_HOUSE_NAME,
    DEFAULT_LLM_TIMEOUT_SEC,
    DEFAULT_NARRATOR_PERSONA,
    DEFAULT_OPERATING_MODE,
    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
    DEFAULT_QUIET_HOURS_END,
    DEFAULT_QUIET_HOURS_START,
    DOMAIN,
    FULL_PERSONAS,
    LITE_PERSONAS,
    MAX_BATCH_WINDOW_SEC,
    MAX_CAST_MEMBERS,
    MAX_CUSTOM_PERSONA_CHARS,
    MAX_DAILY_LLM_CAP,
    MAX_GLOBAL_BANTER_COOLDOWN_MIN,
    MAX_LLM_TIMEOUT_SEC,
    MAX_PER_ENTITY_COOLDOWN_MIN,
    MIN_BATCH_WINDOW_SEC,
    MIN_DAILY_LLM_CAP,
    MIN_GLOBAL_BANTER_COOLDOWN_MIN,
    MIN_LLM_TIMEOUT_SEC,
    MIN_PER_ENTITY_COOLDOWN_MIN,
    MODE_FULL,
    MODE_LITE,
    OPERATING_MODES,
    PERSONA_HOME_NARRATOR,
    PERSONA_LABELS,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_TIERS,
)
from .discovery import (
    async_discover_persons,
    async_discover_tracked_entities,
    async_list_selectable_entities,
    build_auto_cast_member,
)

_HHMM_RE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")

_MODE_OPTION_LABELS: dict[str, str] = {
    MODE_LITE: "Built-in Local Storyteller (No AI or LLM needed)",
    MODE_FULL: "Assist or Local LLM Mode (Ollama, HA Assist, OpenAI, Gemini)",
}

_PRIVACY_OPTION_LABELS: dict[str, str] = {
    "dashboard_only": "Dashboard Only (Friendly household tracking, never roasted)",
    "roast_me": "Playful Banter Opt-In (Allow affectionate habit quips)",
    "ghost": "Ghost Quarantine (Never tracked or mentioned anywhere)",
}


def _mode_selector() -> Any:
    """Return a native SelectSelector for operating mode with descriptive labels."""
    return selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                selector.SelectOptionDict(
                    value=m, label=_MODE_OPTION_LABELS.get(m, m)
                )
                for m in OPERATING_MODES
            ],
            mode=selector.SelectSelectorMode.DROPDOWN,
        )
    )


def _persona_selector(personas: list[str]) -> Any:
    """Return a native SelectSelector for narrator persona choices."""
    return selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                selector.SelectOptionDict(
                    value=p, label=PERSONA_LABELS.get(p, p)
                )
                for p in personas
            ],
            mode=selector.SelectSelectorMode.DROPDOWN,
        )
    )


def _privacy_selector() -> Any:
    """Return a native SelectSelector for person privacy tiers."""
    return selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                selector.SelectOptionDict(
                    value=t, label=_PRIVACY_OPTION_LABELS.get(t, t)
                )
                for t in PRIVACY_TIERS
            ],
            mode=selector.SelectSelectorMode.DROPDOWN,
        )
    )


def _conversation_agent_selector() -> Any:
    """Return HA's native ConversationAgentSelector when available."""
    if hasattr(selector, "ConversationAgentSelector"):
        return selector.ConversationAgentSelector()
    return str


def merge_entry_config(entry: ConfigEntry) -> dict[str, Any]:
    """Merge ConfigEntry `data` and `options` into a single runtime configuration dict."""
    merged = dict(entry.data)
    merged.update(entry.options)
    return merged


def _build_express_defaults(hass: HomeAssistant) -> dict[str, Any]:
    """Build complete local Lite Mode configuration for 1-click express setup."""
    house_name = (
        str(hass.config.location_name or DEFAULT_HOUSE_NAME).strip()
        or DEFAULT_HOUSE_NAME
    )
    tracked = async_discover_tracked_entities(hass)
    persons = {
        ent_id: PRIVACY_DASHBOARD_ONLY
        for ent_id, _ in async_discover_persons(hass)
    }
    return {
        CONF_HOUSE_NAME: house_name,
        CONF_OPERATING_MODE: DEFAULT_OPERATING_MODE,
        CONF_CONVERSATION_AGENT_ID: None,
        CONF_NARRATOR_PERSONA: PERSONA_HOME_NARRATOR,
        CONF_CUSTOM_PERSONA_PROMPT: DEFAULT_CUSTOM_PERSONA_PROMPT,
        CONF_QUIET_HOURS_START: DEFAULT_QUIET_HOURS_START,
        CONF_QUIET_HOURS_END: DEFAULT_QUIET_HOURS_END,
        CONF_NOTIFY_TARGET: None,
        CONF_TRACKED_ENTITIES: tracked,
        CONF_PERSON_PRIVACY: persons,
        CONF_CAST_MEMBERS: [],
        CONF_AUTO_CAST_APPLIANCES: DEFAULT_AUTO_CAST_APPLIANCES,
        CONF_CHRONICLE_CHIME_IN: DEFAULT_CHRONICLE_CHIME_IN,
        CONF_DAILY_LLM_CAP: DEFAULT_DAILY_LLM_CAP,
        CONF_GLOBAL_BANTER_COOLDOWN_MIN: DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
        CONF_PER_ENTITY_COOLDOWN_MIN: DEFAULT_PER_ENTITY_COOLDOWN_MIN,
        CONF_BATCH_WINDOW_SEC: DEFAULT_BATCH_WINDOW_SEC,
        CONF_LLM_TIMEOUT_SEC: DEFAULT_LLM_TIMEOUT_SEC,
    }


async def async_validate_conversation_agent(
    hass: HomeAssistant, agent_id: str
) -> tuple[str | None, str]:
    """Run a quick timeout-guarded connectivity probe against `conversation.process`.

    Returns `(error_key_or_none, sample_reply_text)`.
    """
    cleaned = str(agent_id or "").strip()
    if not cleaned:
        return "agent_required", ""
    if not hass.services.has_service("conversation", "process"):
        return "cannot_connect_agent", ""
    try:
        resp = await asyncio.wait_for(
            hass.services.async_call(
                "conversation",
                "process",
                {
                    "text": "HomeChronicle connectivity check: reply with a short hello.",
                    "agent_id": cleaned,
                },
                blocking=True,
                return_response=True,
            ),
            timeout=5.0,
        )
    except Exception:
        return "cannot_connect_agent", ""

    sample = ""
    if isinstance(resp, dict):
        inner = resp.get("response", resp)
        if isinstance(inner, dict):
            speech = inner.get("speech")
            if isinstance(speech, dict):
                plain = speech.get("plain")
                if isinstance(plain, dict) and isinstance(plain.get("speech"), str):
                    sample = plain["speech"].strip()
    return None, sample[:160]


async def _async_validate_conversation_agent(
    hass: HomeAssistant, agent_id: str
) -> str | None:
    """Compatibility wrapper returning strictly `error_key | None`."""
    err, _ = await async_validate_conversation_agent(hass, agent_id)
    return err


def parse_aliases_text(
    raw_aliases: Any,
    selected_ids: list[str],
    existing_map: dict[str, str],
    selectable_labels: dict[str, str],
) -> dict[str, str]:
    """Build `entity_id -> friendly_alias` map from multi-select + optional alias overrides."""
    parsed_overrides: dict[str, str] = {}
    if isinstance(raw_aliases, dict):
        for k, v in raw_aliases.items():
            if isinstance(k, str) and isinstance(v, str) and v.strip():
                parsed_overrides[k.strip()] = v.strip()[:80]
    elif isinstance(raw_aliases, str) and raw_aliases.strip():
        text = raw_aliases.strip()
        if text.startswith("{"):
            try:
                loaded = json.loads(text)
                if isinstance(loaded, dict):
                    for k, v in loaded.items():
                        if isinstance(k, str) and isinstance(v, str) and v.strip():
                            parsed_overrides[k.strip()] = v.strip()[:80]
            except json.JSONDecodeError:
                pass
        if not parsed_overrides:
            for line in text.splitlines():
                if ":" not in line and "=" not in line:
                    continue
                sep = ":" if ":" in line else "="
                ent_part, alias_part = line.split(sep, 1)
                ent_clean = ent_part.strip()
                alias_clean = alias_part.strip()
                if ent_clean and alias_clean:
                    parsed_overrides[ent_clean] = alias_clean[:80]

    result: dict[str, str] = {}
    for ent_id in selected_ids:
        if ent_id in parsed_overrides:
            result[ent_id] = parsed_overrides[ent_id]
        elif ent_id in existing_map and existing_map[ent_id]:
            result[ent_id] = existing_map[ent_id]
        else:
            raw_lbl = selectable_labels.get(ent_id, ent_id)
            friendly = raw_lbl.split(" (", 1)[0].strip() if " (" in raw_lbl else raw_lbl
            result[ent_id] = friendly or ent_id
    return result


_parse_aliases_text = parse_aliases_text


def _parse_cast_members_input(
    raw_cast: Any, tracked_entities: dict[str, str]
) -> tuple[list[dict[str, str]], str | None]:
    """Validate and normalize up to `MAX_CAST_MEMBERS` cast member definitions."""
    if raw_cast is None or raw_cast == "" or raw_cast == []:
        return [], None

    items: Any = raw_cast
    if isinstance(raw_cast, str):
        text = raw_cast.strip()
        if not text:
            return [], None
        try:
            items = json.loads(text)
        except json.JSONDecodeError:
            return [], "invalid_cast_json"

    if not isinstance(items, list):
        return [], "invalid_cast_json"

    normalized: list[dict[str, str]] = []
    seen_ids: set[str] = set()
    for raw_item in items:
        if not isinstance(raw_item, dict):
            return [], "invalid_cast_json"
        ent_id = str(raw_item.get("entity_id") or "").strip()
        if not ent_id or "." not in ent_id or ent_id in seen_ids:
            continue
        seen_ids.add(ent_id)
        auto_defaults = build_auto_cast_member(
            ent_id, tracked_entities.get(ent_id, "")
        )
        normalized.append(
            {
                "entity_id": ent_id,
                "name": str(raw_item.get("name") or auto_defaults["name"]).strip()[:60],
                "persona": str(
                    raw_item.get("persona") or auto_defaults["persona"]
                ).strip()[:200],
                "avatar": str(
                    raw_item.get("avatar") or auto_defaults["avatar"]
                ).strip()[:60],
                "accent_color": str(
                    raw_item.get("accent_color") or auto_defaults["accent_color"]
                ).strip()[:24],
            }
        )
        if len(normalized) >= MAX_CAST_MEMBERS:
            break

    return normalized, None


class HomeChronicleConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle the 4-step HomeChronicle onboarding flow (plus zero-input express setup)."""

    VERSION = 1

    def __init__(self) -> None:
        """Initialize draft wizard state across steps."""
        self._draft: dict[str, Any] = {}

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> HomeChronicleOptionsFlow:
        """Return the menu-driven Options Flow handler."""
        return HomeChronicleOptionsFlow(config_entry)

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 1: Mode & AI Engine (or 1-click Express Setup when empty `{}` is posted)."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        default_house = (
            str(self.hass.config.location_name or DEFAULT_HOUSE_NAME).strip()
            or DEFAULT_HOUSE_NAME
        )
        errors: dict[str, str] = {}

        if user_input is not None:
            # Zero-key `{}` API call -> instant Express Lite onboarding
            if len(user_input) == 0:
                express_data = _build_express_defaults(self.hass)
                return self.async_create_entry(
                    title=express_data[CONF_HOUSE_NAME] or CARD_TITLE,
                    data=express_data,
                )

            house_name = (
                str(user_input.get(CONF_HOUSE_NAME) or default_house).strip()
                or default_house
            )
            mode = str(user_input.get(CONF_OPERATING_MODE) or MODE_LITE).strip().lower()
            if mode not in OPERATING_MODES:
                mode = MODE_LITE

            agent_id_raw = str(user_input.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
            agent_id: str | None = agent_id_raw or None

            if mode == MODE_FULL:
                err = await _async_validate_conversation_agent(
                    self.hass, agent_id_raw
                )
                if err == "agent_required":
                    errors[CONF_CONVERSATION_AGENT_ID] = err
                elif err:
                    errors["base"] = err
            else:
                agent_id = None

            if not errors:
                self._draft.update(
                    {
                        CONF_HOUSE_NAME: house_name,
                        CONF_OPERATING_MODE: mode,
                        CONF_CONVERSATION_AGENT_ID: agent_id,
                    }
                )
                return await self.async_step_persona()

        suggested: dict[str, Any] = {
            CONF_HOUSE_NAME: self._draft.get(CONF_HOUSE_NAME, default_house),
            CONF_OPERATING_MODE: self._draft.get(
                CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE
            ),
        }
        draft_agent = str(self._draft.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        if draft_agent:
            suggested[CONF_CONVERSATION_AGENT_ID] = draft_agent

        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_HOUSE_NAME): str,
                    vol.Optional(CONF_OPERATING_MODE): _mode_selector(),
                    vol.Optional(CONF_CONVERSATION_AGENT_ID): _conversation_agent_selector(),
                }
            ),
            suggested,
        )
        return self.async_show_form(
            step_id="user",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_persona(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 2: Narrator Voice, Quiet Hours & Optional Notification Target."""
        mode = self._draft.get(CONF_OPERATING_MODE, MODE_LITE)
        allowed_personas = list(FULL_PERSONAS if mode == MODE_FULL else LITE_PERSONAS)
        errors: dict[str, str] = {}

        if user_input is not None:
            persona = str(
                user_input.get(CONF_NARRATOR_PERSONA) or PERSONA_HOME_NARRATOR
            ).strip()
            if mode == MODE_LITE or persona not in allowed_personas:
                persona = PERSONA_HOME_NARRATOR

            custom_prompt = str(
                user_input.get(CONF_CUSTOM_PERSONA_PROMPT) or ""
            ).strip()
            if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
                errors[CONF_CUSTOM_PERSONA_PROMPT] = "prompt_too_long"

            q_start = str(
                user_input.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START
            ).strip()
            q_end = str(
                user_input.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END
            ).strip()
            if not _HHMM_RE.match(q_start):
                errors[CONF_QUIET_HOURS_START] = "invalid_time_format"
            if not _HHMM_RE.match(q_end):
                errors[CONF_QUIET_HOURS_END] = "invalid_time_format"

            notify_raw = str(user_input.get(CONF_NOTIFY_TARGET) or "").strip()

            if not errors:
                self._draft.update(
                    {
                        CONF_NARRATOR_PERSONA: persona,
                        CONF_CUSTOM_PERSONA_PROMPT: custom_prompt
                        if mode == MODE_FULL
                        else "",
                        CONF_QUIET_HOURS_START: q_start,
                        CONF_QUIET_HOURS_END: q_end,
                        CONF_NOTIFY_TARGET: notify_raw or None,
                    }
                )
                return await self.async_step_entities()

        schema_dict: dict[Any, Any] = {
            vol.Optional(
                CONF_NARRATOR_PERSONA, default=PERSONA_HOME_NARRATOR
            ): _persona_selector(allowed_personas),
            vol.Optional(
                CONF_QUIET_HOURS_START, default=DEFAULT_QUIET_HOURS_START
            ): str,
            vol.Optional(
                CONF_QUIET_HOURS_END, default=DEFAULT_QUIET_HOURS_END
            ): str,
            vol.Optional(CONF_NOTIFY_TARGET, default=""): str,
        }
        if mode == MODE_FULL:
            schema_dict[
                vol.Optional(CONF_CUSTOM_PERSONA_PROMPT, default="")
            ] = str

        return self.async_show_form(
            step_id="persona",
            data_schema=vol.Schema(schema_dict),
            errors=errors,
        )

    async def async_step_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 3: Smart Entity Review (pre-checked top-20 priority entities)."""
        preselected = async_discover_tracked_entities(self.hass)
        selectable = async_list_selectable_entities(
            self.hass, include_existing=preselected
        )

        if user_input is not None:
            chosen_ids = user_input.get(CONF_TRACKED_ENTITIES)
            if isinstance(chosen_ids, dict):
                tracked_map = {str(k): str(v) for k, v in chosen_ids.items()}
            elif isinstance(chosen_ids, list):
                tracked_map = _parse_aliases_text(
                    None, [str(eid) for eid in chosen_ids], preselected, selectable
                )
            else:
                tracked_map = dict(preselected)

            self._draft[CONF_TRACKED_ENTITIES] = tracked_map
            return await self.async_step_roster()

        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_TRACKED_ENTITIES,
                    default=list(preselected.keys()),
                ): cv.multi_select(selectable),
            }
        )
        return self.async_show_form(step_id="entities", data_schema=schema)

    async def async_step_roster(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 4: Household Roster & `person.*` 3-Tier Privacy Selection."""
        persons = async_discover_persons(self.hass)

        if user_input is not None:
            person_privacy: dict[str, str] = {}
            explicit_map = user_input.get(CONF_PERSON_PRIVACY)
            if isinstance(explicit_map, dict):
                for ent_id, tier in explicit_map.items():
                    if str(ent_id).startswith("person.") and tier in PRIVACY_TIERS:
                        person_privacy[str(ent_id)] = str(tier)
            for ent_id, _ in persons:
                if ent_id in user_input and user_input[ent_id] in PRIVACY_TIERS:
                    person_privacy[ent_id] = str(user_input[ent_id])
                else:
                    person_privacy.setdefault(ent_id, PRIVACY_DASHBOARD_ONLY)

            final_data = {
                CONF_HOUSE_NAME: self._draft.get(CONF_HOUSE_NAME, DEFAULT_HOUSE_NAME),
                CONF_OPERATING_MODE: self._draft.get(
                    CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE
                ),
                CONF_CONVERSATION_AGENT_ID: self._draft.get(CONF_CONVERSATION_AGENT_ID),
                CONF_NARRATOR_PERSONA: self._draft.get(
                    CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR
                ),
                CONF_CUSTOM_PERSONA_PROMPT: self._draft.get(
                    CONF_CUSTOM_PERSONA_PROMPT, DEFAULT_CUSTOM_PERSONA_PROMPT
                ),
                CONF_QUIET_HOURS_START: self._draft.get(
                    CONF_QUIET_HOURS_START, DEFAULT_QUIET_HOURS_START
                ),
                CONF_QUIET_HOURS_END: self._draft.get(
                    CONF_QUIET_HOURS_END, DEFAULT_QUIET_HOURS_END
                ),
                CONF_NOTIFY_TARGET: self._draft.get(CONF_NOTIFY_TARGET),
                CONF_TRACKED_ENTITIES: self._draft.get(CONF_TRACKED_ENTITIES, {}),
                CONF_PERSON_PRIVACY: person_privacy,
                CONF_CAST_MEMBERS: [],
                CONF_AUTO_CAST_APPLIANCES: DEFAULT_AUTO_CAST_APPLIANCES,
                CONF_CHRONICLE_CHIME_IN: DEFAULT_CHRONICLE_CHIME_IN,
                CONF_DAILY_LLM_CAP: DEFAULT_DAILY_LLM_CAP,
                CONF_GLOBAL_BANTER_COOLDOWN_MIN: DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
                CONF_PER_ENTITY_COOLDOWN_MIN: DEFAULT_PER_ENTITY_COOLDOWN_MIN,
                CONF_BATCH_WINDOW_SEC: DEFAULT_BATCH_WINDOW_SEC,
                CONF_LLM_TIMEOUT_SEC: DEFAULT_LLM_TIMEOUT_SEC,
            }
            return self.async_create_entry(
                title=str(final_data[CONF_HOUSE_NAME] or CARD_TITLE),
                data=final_data,
            )

        roster_fields: dict[Any, Any] = {}
        for ent_id, _friendly in persons:
            roster_fields[
                vol.Optional(ent_id, default=PRIVACY_DASHBOARD_ONLY)
            ] = _privacy_selector()

        return self.async_show_form(
            step_id="roster",
            data_schema=vol.Schema(roster_fields),
        )


class HomeChronicleOptionsFlow(OptionsFlow):
    """Menu-driven Options Flow for HomeChronicle."""

    def __init__(self, config_entry: ConfigEntry) -> None:
        """Initialize with active `ConfigEntry`."""
        self._entry = config_entry

    def _current(self) -> dict[str, Any]:
        return merge_entry_config(self._entry)

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the 5-option HomeChronicle management menu with AI Setup first."""
        menu = [
            "ai_setup",
            "entities_aliases",
            "cast_personas",
            "narrator_privacy",
            "rate_limits",
        ]
        return self.async_show_menu(step_id="init", menu_options=menu)

    async def async_step_ai_setup(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Dedicated step to connect a Local LLM (Ollama) or Home Assistant Assist agent."""
        current = self._current()
        errors: dict[str, str] = {}

        if user_input is not None:
            mode = str(
                user_input.get(
                    CONF_OPERATING_MODE,
                    current.get(CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE),
                )
            ).strip()
            if mode not in OPERATING_MODES:
                mode = MODE_LITE

            agent_raw = str(
                user_input.get(
                    CONF_CONVERSATION_AGENT_ID,
                    current.get(CONF_CONVERSATION_AGENT_ID) or "",
                )
            ).strip()
            if mode == MODE_FULL:
                err = await _async_validate_conversation_agent(self.hass, agent_raw)
                if err == "agent_required":
                    errors[CONF_CONVERSATION_AGENT_ID] = err
                elif err:
                    errors["base"] = err

            persona = str(
                user_input.get(
                    CONF_NARRATOR_PERSONA,
                    current.get(CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR),
                )
            ).strip()
            if mode == MODE_LITE or persona not in FULL_PERSONAS:
                persona = PERSONA_HOME_NARRATOR

            custom_prompt = str(
                user_input.get(
                    CONF_CUSTOM_PERSONA_PROMPT,
                    current.get(CONF_CUSTOM_PERSONA_PROMPT, ""),
                )
            ).strip()
            if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
                errors[CONF_CUSTOM_PERSONA_PROMPT] = "prompt_too_long"

            if not errors:
                new_options = dict(self._entry.options)
                new_options.update(
                    {
                        CONF_OPERATING_MODE: mode,
                        CONF_CONVERSATION_AGENT_ID: (
                            agent_raw if mode == MODE_FULL else None
                        ),
                        CONF_NARRATOR_PERSONA: persona,
                        CONF_CUSTOM_PERSONA_PROMPT: (
                            custom_prompt if mode == MODE_FULL else ""
                        ),
                        CONF_AUTO_CAST_APPLIANCES: bool(
                            user_input.get(
                                CONF_AUTO_CAST_APPLIANCES,
                                current.get(
                                    CONF_AUTO_CAST_APPLIANCES,
                                    DEFAULT_AUTO_CAST_APPLIANCES,
                                ),
                            )
                        ),
                    }
                )
                return self.async_create_entry(title="", data=new_options)

        suggested: dict[str, Any] = {
            CONF_OPERATING_MODE: current.get(
                CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE
            ),
            CONF_NARRATOR_PERSONA: current.get(
                CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR
            ),
            CONF_CUSTOM_PERSONA_PROMPT: str(
                current.get(CONF_CUSTOM_PERSONA_PROMPT) or ""
            ),
            CONF_AUTO_CAST_APPLIANCES: bool(
                current.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
            ),
        }
        cur_agent = str(current.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        if cur_agent:
            suggested[CONF_CONVERSATION_AGENT_ID] = cur_agent

        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_OPERATING_MODE): _mode_selector(),
                    vol.Optional(
                        CONF_CONVERSATION_AGENT_ID
                    ): _conversation_agent_selector(),
                    vol.Optional(CONF_NARRATOR_PERSONA): _persona_selector(
                        list(FULL_PERSONAS)
                    ),
                    vol.Optional(CONF_CUSTOM_PERSONA_PROMPT): str,
                    vol.Optional(CONF_AUTO_CAST_APPLIANCES): bool,
                }
            ),
            suggested,
        )
        return self.async_show_form(
            step_id="ai_setup",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_entities_aliases(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Manage tracked entities and assign friendly lore aliases."""
        current = self._current()
        existing_tracked = (
            dict(current.get(CONF_TRACKED_ENTITIES))
            if isinstance(current.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        selectable = async_list_selectable_entities(
            self.hass, include_existing=existing_tracked
        )

        if user_input is not None:
            raw_selected = user_input.get(CONF_TRACKED_ENTITIES)
            if isinstance(raw_selected, dict):
                updated_tracked = {str(k): str(v) for k, v in raw_selected.items()}
            else:
                selected_list = (
                    [str(x) for x in raw_selected]
                    if isinstance(raw_selected, list)
                    else list(existing_tracked.keys())
                )
                updated_tracked = _parse_aliases_text(
                    user_input.get("aliases_text"),
                    selected_list,
                    existing_tracked,
                    selectable,
                )

            new_options = dict(self._entry.options)
            new_options[CONF_TRACKED_ENTITIES] = updated_tracked
            return self.async_create_entry(title="", data=new_options)

        aliases_lines = "\n".join(
            f"{eid}: {alias}" for eid, alias in sorted(existing_tracked.items())
        )
        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_TRACKED_ENTITIES,
                    default=list(existing_tracked.keys()),
                ): cv.multi_select(selectable),
                vol.Optional("aliases_text", default=aliases_lines): str,
            }
        )
        return self.async_show_form(step_id="entities_aliases", data_schema=schema)

    async def async_step_cast_personas(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure automatic or custom Cast Member appliance personas and `chronicle_chime_in`."""
        current = self._current()
        tracked = (
            dict(current.get(CONF_TRACKED_ENTITIES))
            if isinstance(current.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        existing_cast = (
            list(current.get(CONF_CAST_MEMBERS))
            if isinstance(current.get(CONF_CAST_MEMBERS), list)
            else []
        )
        errors: dict[str, str] = {}

        if user_input is not None:
            raw_cast = (
                user_input.get(CONF_CAST_MEMBERS)
                if CONF_CAST_MEMBERS in user_input
                else user_input.get("cast_members_json", "")
            )
            parsed_cast, err = _parse_cast_members_input(raw_cast, tracked)
            if err:
                errors["cast_members_json"] = err
            else:
                new_options = dict(self._entry.options)
                new_options[CONF_CAST_MEMBERS] = parsed_cast
                new_options[CONF_AUTO_CAST_APPLIANCES] = bool(
                    user_input.get(
                        CONF_AUTO_CAST_APPLIANCES,
                        current.get(
                            CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES
                        ),
                    )
                )
                new_options[CONF_CHRONICLE_CHIME_IN] = bool(
                    user_input.get(
                        CONF_CHRONICLE_CHIME_IN,
                        current.get(
                            CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN
                        ),
                    )
                )
                return self.async_create_entry(title="", data=new_options)

        default_json = json.dumps(existing_cast, indent=2) if existing_cast else ""
        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_AUTO_CAST_APPLIANCES,
                    default=bool(
                        current.get(
                            CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES
                        )
                    ),
                ): bool,
                vol.Optional(
                    CONF_CHRONICLE_CHIME_IN,
                    default=bool(
                        current.get(
                            CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN
                        )
                    ),
                ): bool,
                vol.Optional("cast_members_json", default=default_json): str,
            }
        )
        return self.async_show_form(
            step_id="cast_personas",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_narrator_privacy(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure operating mode, persona, custom prompt, Quiet Hours, notify target, and privacy tiers."""
        current = self._current()
        persons = async_discover_persons(self.hass)
        existing_privacy = (
            dict(current.get(CONF_PERSON_PRIVACY))
            if isinstance(current.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        errors: dict[str, str] = {}

        if user_input is not None:
            mode = str(
                user_input.get(
                    CONF_OPERATING_MODE,
                    current.get(CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE),
                )
            ).strip()
            if mode not in OPERATING_MODES:
                mode = MODE_LITE

            agent_raw = str(
                user_input.get(
                    CONF_CONVERSATION_AGENT_ID,
                    current.get(CONF_CONVERSATION_AGENT_ID) or "",
                )
            ).strip()
            if mode == MODE_FULL:
                err = await _async_validate_conversation_agent(self.hass, agent_raw)
                if err == "agent_required":
                    errors[CONF_CONVERSATION_AGENT_ID] = err
                elif err:
                    errors["base"] = err

            persona = str(
                user_input.get(
                    CONF_NARRATOR_PERSONA,
                    current.get(CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR),
                )
            ).strip()
            if mode == MODE_LITE or persona not in FULL_PERSONAS:
                persona = PERSONA_HOME_NARRATOR

            custom_prompt = str(
                user_input.get(
                    CONF_CUSTOM_PERSONA_PROMPT,
                    current.get(CONF_CUSTOM_PERSONA_PROMPT, ""),
                )
            ).strip()
            if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
                errors[CONF_CUSTOM_PERSONA_PROMPT] = "prompt_too_long"

            q_start = str(
                user_input.get(
                    CONF_QUIET_HOURS_START,
                    current.get(CONF_QUIET_HOURS_START, DEFAULT_QUIET_HOURS_START),
                )
            ).strip()
            q_end = str(
                user_input.get(
                    CONF_QUIET_HOURS_END,
                    current.get(CONF_QUIET_HOURS_END, DEFAULT_QUIET_HOURS_END),
                )
            ).strip()
            if not _HHMM_RE.match(q_start):
                errors[CONF_QUIET_HOURS_START] = "invalid_time_format"
            if not _HHMM_RE.match(q_end):
                errors[CONF_QUIET_HOURS_END] = "invalid_time_format"

            if not errors:
                updated_privacy = dict(existing_privacy)
                if isinstance(user_input.get(CONF_PERSON_PRIVACY), dict):
                    for k, v in user_input[CONF_PERSON_PRIVACY].items():
                        if str(k).startswith("person.") and v in PRIVACY_TIERS:
                            updated_privacy[str(k)] = str(v)
                for ent_id, _ in persons:
                    if ent_id in user_input and user_input[ent_id] in PRIVACY_TIERS:
                        updated_privacy[ent_id] = str(user_input[ent_id])

                notify_clean = str(user_input.get(CONF_NOTIFY_TARGET) or "").strip()
                new_options = dict(self._entry.options)
                new_options.update(
                    {
                        CONF_OPERATING_MODE: mode,
                        CONF_CONVERSATION_AGENT_ID: (
                            agent_raw if mode == MODE_FULL else None
                        ),
                        CONF_NARRATOR_PERSONA: persona,
                        CONF_CUSTOM_PERSONA_PROMPT: (
                            custom_prompt if mode == MODE_FULL else ""
                        ),
                        CONF_QUIET_HOURS_START: q_start,
                        CONF_QUIET_HOURS_END: q_end,
                        CONF_NOTIFY_TARGET: notify_clean or None,
                        CONF_PERSON_PRIVACY: updated_privacy,
                    }
                )
                return self.async_create_entry(title="", data=new_options)

        fields: dict[Any, Any] = {
            vol.Optional(
                CONF_OPERATING_MODE,
                default=current.get(CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE),
            ): _mode_selector(),
            vol.Optional(CONF_CONVERSATION_AGENT_ID): _conversation_agent_selector(),
            vol.Optional(
                CONF_NARRATOR_PERSONA,
                default=current.get(CONF_NARRATOR_PERSONA, PERSONA_HOME_NARRATOR),
            ): _persona_selector(list(FULL_PERSONAS)),
            vol.Optional(
                CONF_CUSTOM_PERSONA_PROMPT,
                default=str(current.get(CONF_CUSTOM_PERSONA_PROMPT) or ""),
            ): str,
            vol.Optional(
                CONF_QUIET_HOURS_START,
                default=str(
                    current.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START
                ),
            ): str,
            vol.Optional(
                CONF_QUIET_HOURS_END,
                default=str(
                    current.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END
                ),
            ): str,
            vol.Optional(
                CONF_NOTIFY_TARGET,
                default=str(current.get(CONF_NOTIFY_TARGET) or ""),
            ): str,
        }
        for ent_id, _ in persons:
            fields[
                vol.Optional(
                    ent_id,
                    default=existing_privacy.get(ent_id, PRIVACY_DASHBOARD_ONLY),
                )
            ] = _privacy_selector()

        suggested_np: dict[str, Any] = {}
        cur_agent = str(current.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        if cur_agent:
            suggested_np[CONF_CONVERSATION_AGENT_ID] = cur_agent

        schema = self.add_suggested_values_to_schema(
            vol.Schema(fields),
            suggested_np,
        )

        return self.async_show_form(
            step_id="narrator_privacy",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_rate_limits(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Adjust daily LLM budget cap, banter/entity cooldowns, batch window, and timeout."""
        current = self._current()

        if user_input is not None:
            new_options = dict(self._entry.options)
            new_options.update(
                {
                    CONF_DAILY_LLM_CAP: max(
                        MIN_DAILY_LLM_CAP,
                        min(
                            MAX_DAILY_LLM_CAP,
                            int(
                                user_input.get(
                                    CONF_DAILY_LLM_CAP, DEFAULT_DAILY_LLM_CAP
                                )
                            ),
                        ),
                    ),
                    CONF_GLOBAL_BANTER_COOLDOWN_MIN: max(
                        MIN_GLOBAL_BANTER_COOLDOWN_MIN,
                        min(
                            MAX_GLOBAL_BANTER_COOLDOWN_MIN,
                            int(
                                user_input.get(
                                    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
                                    DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
                                )
                            ),
                        ),
                    ),
                    CONF_PER_ENTITY_COOLDOWN_MIN: max(
                        MIN_PER_ENTITY_COOLDOWN_MIN,
                        min(
                            MAX_PER_ENTITY_COOLDOWN_MIN,
                            int(
                                user_input.get(
                                    CONF_PER_ENTITY_COOLDOWN_MIN,
                                    DEFAULT_PER_ENTITY_COOLDOWN_MIN,
                                )
                            ),
                        ),
                    ),
                    CONF_BATCH_WINDOW_SEC: max(
                        MIN_BATCH_WINDOW_SEC,
                        min(
                            MAX_BATCH_WINDOW_SEC,
                            int(
                                user_input.get(
                                    CONF_BATCH_WINDOW_SEC, DEFAULT_BATCH_WINDOW_SEC
                                )
                            ),
                        ),
                    ),
                    CONF_LLM_TIMEOUT_SEC: max(
                        MIN_LLM_TIMEOUT_SEC,
                        min(
                            MAX_LLM_TIMEOUT_SEC,
                            int(
                                user_input.get(
                                    CONF_LLM_TIMEOUT_SEC, DEFAULT_LLM_TIMEOUT_SEC
                                )
                            ),
                        ),
                    ),
                }
            )
            return self.async_create_entry(title="", data=new_options)

        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_DAILY_LLM_CAP,
                    default=int(
                        current.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP
                    ),
                ): vol.All(
                    vol.Coerce(int),
                    vol.Range(min=MIN_DAILY_LLM_CAP, max=MAX_DAILY_LLM_CAP),
                ),
                vol.Optional(
                    CONF_GLOBAL_BANTER_COOLDOWN_MIN,
                    default=int(
                        current.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                        or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
                    ),
                ): vol.All(
                    vol.Coerce(int),
                    vol.Range(
                        min=MIN_GLOBAL_BANTER_COOLDOWN_MIN,
                        max=MAX_GLOBAL_BANTER_COOLDOWN_MIN,
                    ),
                ),
                vol.Optional(
                    CONF_PER_ENTITY_COOLDOWN_MIN,
                    default=int(
                        current.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                        or DEFAULT_PER_ENTITY_COOLDOWN_MIN
                    ),
                ): vol.All(
                    vol.Coerce(int),
                    vol.Range(
                        min=MIN_PER_ENTITY_COOLDOWN_MIN,
                        max=MAX_PER_ENTITY_COOLDOWN_MIN,
                    ),
                ),
                vol.Optional(
                    CONF_BATCH_WINDOW_SEC,
                    default=int(
                        current.get(CONF_BATCH_WINDOW_SEC)
                        or DEFAULT_BATCH_WINDOW_SEC
                    ),
                ): vol.All(
                    vol.Coerce(int),
                    vol.Range(min=MIN_BATCH_WINDOW_SEC, max=MAX_BATCH_WINDOW_SEC),
                ),
                vol.Optional(
                    CONF_LLM_TIMEOUT_SEC,
                    default=int(
                        current.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
                    ),
                ): vol.All(
                    vol.Coerce(int),
                    vol.Range(min=MIN_LLM_TIMEOUT_SEC, max=MAX_LLM_TIMEOUT_SEC),
                ),
            }
        )
        return self.async_show_form(step_id="rate_limits", data_schema=schema)
