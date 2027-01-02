"""3-step initial Config Flow and menu-driven Options Flow for HomeChronicle Group Chat."""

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
from homeassistant.helpers import selector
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
    HUMAN_SENDER_ROLE,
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
    PERSONA_LABELS,
    PERSONA_OBSERVANT_HOME,
    PERSONA_OFF,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_TIERS,
)
from .discovery import (
    async_discover_persons,
    async_discover_tracked_entities,
    async_list_disallowed_entity_ids,
    async_list_selectable_entities,
    build_auto_cast_member,
    is_disallowed_cast_entity,
)

_HHMM_RE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")

_MODE_OPTION_LABELS: dict[str, str] = {
    MODE_LITE: "Built-in Local Banter (No AI or LLM needed)",
    MODE_FULL: "Assist or Local LLM Group Chat (Ollama, HA Assist, OpenAI, Gemini)",
}

_PRIVACY_OPTION_LABELS: dict[str, str] = {
    "dashboard_only": "Dashboard Only (Friendly household context, never roasted)",
    "roast_me": "Playful Banter Opt-In (Allow affectionate habit quips)",
    "ghost": "Ghost Quarantine (Never tracked or mentioned anywhere)",
}

_INTENT_ERROR_PHRASES: tuple[str, ...] = (
    "sorry, i couldn't understand",
    "sorry, i am not aware of any device",
    "unable to understand",
    "no intent matched",
)


def _mode_selector() -> Any:
    """Return a native SelectSelector for operating mode."""
    return selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                selector.SelectOptionDict(value=m, label=_MODE_OPTION_LABELS.get(m, m))
                for m in OPERATING_MODES
            ],
            mode=selector.SelectSelectorMode.DROPDOWN,
        )
    )


def _persona_selector(personas: list[str]) -> Any:
    """Return a native SelectSelector for House Voice choices."""
    return selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                selector.SelectOptionDict(value=p, label=PERSONA_LABELS.get(p, p))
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


def _cast_entity_selector(hass: HomeAssistant | None = None) -> Any:
    """Return HA's native searchable multi-entity picker excluding `person.*` & HomeChronicle internal entities."""
    if hass is not None:
        return selector.EntitySelector(
            selector.EntitySelectorConfig(
                multiple=True,
                exclude_entities=async_list_disallowed_entity_ids(hass),
            )
        )
    return selector.EntitySelector(
        selector.EntitySelectorConfig(multiple=True)
    )


def merge_entry_config(entry: ConfigEntry) -> dict[str, Any]:
    """Merge ConfigEntry `data` and `options` into a single runtime configuration dict."""
    merged = dict(entry.data)
    merged.update(entry.options)
    return merged


def _build_express_defaults(hass: HomeAssistant) -> dict[str, Any]:
    """Build complete local configuration for 1-click express setup."""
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
        CONF_NARRATOR_PERSONA: PERSONA_OBSERVANT_HOME,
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
    """Run a timeout-guarded probe against `conversation.process` and reject non-LLM intent pipelines."""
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
                    "text": "HomeChronicle group chat probe: reply with a short hello.",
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
    resp_type = ""
    if isinstance(resp, dict):
        inner = resp.get("response", resp)
        if isinstance(inner, dict):
            resp_type = str(inner.get("response_type") or "").strip().lower()
            speech = inner.get("speech")
            if isinstance(speech, dict):
                plain = speech.get("plain")
                if isinstance(plain, dict) and isinstance(plain.get("speech"), str):
                    sample = plain["speech"].strip()

    lower_sample = sample.lower()
    if resp_type == "error" or any(p in lower_sample for p in _INTENT_ERROR_PHRASES):
        return "non_generative_agent", sample[:160]

    return None, sample[:160]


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
                ent_part, rest_part = line.split(sep, 1)
                ent_clean = ent_part.strip()
                alias_clean = rest_part.split("|", 1)[0].strip()
                if ent_clean and alias_clean:
                    parsed_overrides[ent_clean] = alias_clean[:80]

    result: dict[str, str] = {}
    for raw_ent_id in selected_ids:
        ent_id = str(raw_ent_id or "").strip()
        if not ent_id or is_disallowed_cast_entity(ent_id):
            continue
        if ent_id in parsed_overrides:
            result[ent_id] = parsed_overrides[ent_id]
        elif ent_id in existing_map and existing_map[ent_id]:
            result[ent_id] = existing_map[ent_id]
        else:
            raw_lbl = selectable_labels.get(ent_id, ent_id)
            friendly = raw_lbl
            if " — " in friendly:
                friendly = friendly.split(" — ", 1)[0].strip()
            elif " (" in friendly:
                friendly = friendly.split(" (", 1)[0].strip()
            result[ent_id] = friendly or ent_id
    return result


def parse_cast_members_input(
    raw_cast: Any,
    tracked_entities: dict[str, str],
    existing_cast: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, str]], str | None]:
    """Parse up to `MAX_CAST_MEMBERS` cast overrides from structured objects, JSON, or `entity_id: Name | Persona | Rivals` lines."""
    if raw_cast is None or raw_cast == "" or raw_cast == []:
        return [], None

    existing_by_id: dict[str, dict[str, Any]] = {}
    if isinstance(existing_cast, list):
        for prev in existing_cast:
            if isinstance(prev, dict):
                prev_id = str(prev.get("entity_id") or "").strip()
                if prev_id and prev_id not in existing_by_id:
                    existing_by_id[prev_id] = prev

    parsed_from_text_lines = False
    items: list[dict[str, Any]] = []
    if isinstance(raw_cast, list):
        for elem in raw_cast:
            if not isinstance(elem, dict):
                return [], "invalid_cast_format"
            items.append(elem)
    elif isinstance(raw_cast, str):
        text = raw_cast.strip()
        if not text:
            return [], None
        if text.startswith("["):
            try:
                loaded = json.loads(text)
            except json.JSONDecodeError:
                return [], "invalid_cast_format"
            if not isinstance(loaded, list) or not all(
                isinstance(x, dict) for x in loaded
            ):
                return [], "invalid_cast_format"
            items = list(loaded)
        else:
            parsed_from_text_lines = True
            for line in text.splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                if ":" not in stripped:
                    return [], "invalid_cast_format"
                ent_part, detail_part = stripped.split(":", 1)
                ent_clean = ent_part.strip()
                if not ent_clean or "." not in ent_clean:
                    return [], "invalid_cast_format"
                segments = [seg.strip() for seg in detail_part.split("|", 2)]
                name_part = segments[0] if len(segments) >= 1 else ""
                persona_part = segments[1] if len(segments) >= 2 else ""
                rivals_part = segments[2] if len(segments) >= 3 else ""
                items.append(
                    {
                        "entity_id": ent_clean,
                        "name": name_part,
                        "persona": persona_part,
                        "rivals": rivals_part,
                    }
                )
    else:
        return [], "invalid_cast_format"

    normalized: list[dict[str, str]] = []
    seen_ids: set[str] = set()
    for raw_item in items:
        ent_id = str(raw_item.get("entity_id") or "").strip()
        if (
            not ent_id
            or "." not in ent_id
            or ent_id in seen_ids
            or is_disallowed_cast_entity(ent_id)
        ):
            continue
        if ent_id not in tracked_entities:
            continue
        seen_ids.add(ent_id)
        prev_entry = existing_by_id.get(ent_id, {}) if parsed_from_text_lines else {}
        auto_defaults = build_auto_cast_member(
            ent_id, tracked_entities.get(ent_id, "")
        )
        entry_out: dict[str, str] = {
            "entity_id": ent_id,
            "name": str(raw_item.get("name") or auto_defaults["name"]).strip()[:60],
        }
        raw_role = str(
            raw_item.get("role") or prev_entry.get("role") or ""
        ).strip()[:40]
        if raw_role.lower() in {HUMAN_SENDER_ROLE.lower(), "person"}:
            raw_role = str(prev_entry.get("role") or "").strip()[:40]
            if raw_role.lower() in {HUMAN_SENDER_ROLE.lower(), "person"}:
                raw_role = ""
        if raw_role:
            entry_out["role"] = raw_role
        raw_persona = str(raw_item.get("persona") or "").strip()[:200]
        if raw_persona:
            entry_out["persona"] = raw_persona
        raw_rivals = str(raw_item.get("rivals") or "").strip()[:160]
        if raw_rivals:
            entry_out["rivals"] = raw_rivals
        raw_avatar = str(
            raw_item.get("avatar") or prev_entry.get("avatar") or ""
        ).strip()[:60]
        if raw_avatar.startswith("mdi:"):
            entry_out["avatar"] = raw_avatar
        raw_accent = str(
            raw_item.get("accent_color") or prev_entry.get("accent_color") or ""
        ).strip()[:24]
        if raw_accent:
            entry_out["accent_color"] = raw_accent

        normalized.append(entry_out)
        if len(normalized) >= MAX_CAST_MEMBERS:
            break

    return normalized, None


def format_cast_overrides_lines(
    cast_members: list[dict[str, Any]], tracked: dict[str, str]
) -> str:
    """Format custom cast entries strictly for active `tracked` entities as `entity_id: Name | Persona | Rivals` lines."""
    lines: list[str] = []
    for item in cast_members:
        if not isinstance(item, dict):
            continue
        eid = str(item.get("entity_id") or "").strip()
        if not eid or (tracked and eid not in tracked):
            continue
        nm = str(item.get("name") or tracked.get(eid) or eid).strip()
        persona = str(item.get("persona") or "").strip()
        rivals = str(item.get("rivals") or "").strip()
        if rivals:
            lines.append(f"{eid}: {nm} | {persona} | {rivals}")
        elif persona:
            lines.append(f"{eid}: {nm} | {persona}")
        else:
            lines.append(f"{eid}: {nm}")
    return "\n".join(lines)


class HomeChronicleConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle the 3-step HomeChronicle Group Chat onboarding flow (plus `{}` express setup)."""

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
        """Step 1: Household Name & Banter Engine (or 1-click Express Setup on empty `{}`)."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        default_house = (
            str(self.hass.config.location_name or DEFAULT_HOUSE_NAME).strip()
            or DEFAULT_HOUSE_NAME
        )
        errors: dict[str, str] = {}

        if user_input is not None:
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
            mode = (
                str(user_input.get(CONF_OPERATING_MODE) or MODE_LITE).strip().lower()
            )
            if mode not in OPERATING_MODES:
                mode = MODE_LITE

            agent_id_raw = str(
                user_input.get(CONF_CONVERSATION_AGENT_ID) or ""
            ).strip()
            agent_id: str | None = agent_id_raw or None

            if mode == MODE_FULL:
                err, _ = await async_validate_conversation_agent(
                    self.hass, agent_id_raw
                )
                if err in {"agent_required", "non_generative_agent"}:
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
                return await self.async_step_entities()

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
                    vol.Optional(
                        CONF_CONVERSATION_AGENT_ID
                    ): _conversation_agent_selector(),
                }
            ),
            suggested,
        )
        return self.async_show_form(
            step_id="user",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 2: Pick ~10-20 Group Chat Appliance Personalities (pre-populated via smart discovery)."""
        preselected = async_discover_tracked_entities(self.hass)
        selectable = async_list_selectable_entities(
            self.hass, include_existing=preselected
        )

        if user_input is not None:
            chosen_ids = user_input.get(CONF_TRACKED_ENTITIES)
            if isinstance(chosen_ids, dict):
                tracked_map = {
                    str(k).strip(): str(v)
                    for k, v in chosen_ids.items()
                    if str(k).strip() and not is_disallowed_cast_entity(str(k))
                }
            elif isinstance(chosen_ids, list):
                clean_ids = [
                    str(eid).strip()
                    for eid in chosen_ids
                    if str(eid).strip()
                    and "." in str(eid).strip()
                    and not is_disallowed_cast_entity(str(eid))
                ][:MAX_CAST_MEMBERS]
                tracked_map = parse_aliases_text(
                    None, clean_ids, preselected, selectable
                )
            else:
                tracked_map = dict(preselected)

            self._draft[CONF_TRACKED_ENTITIES] = tracked_map
            return await self.async_step_persona()

        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_TRACKED_ENTITIES): _cast_entity_selector(self.hass),
                }
            ),
            {CONF_TRACKED_ENTITIES: list(preselected.keys())},
        )
        return self.async_show_form(
            step_id="entities",
            data_schema=schema,
            description_placeholders={
                "discovered_count": str(len(preselected)),
            },
        )

    async def async_step_persona(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step 3: House Narrator Voice, Quiet Hours & Household `person.*` Privacy."""
        mode = self._draft.get(CONF_OPERATING_MODE, MODE_LITE)
        allowed_personas = list(FULL_PERSONAS if mode == MODE_FULL else LITE_PERSONAS)
        persons = async_discover_persons(self.hass)
        errors: dict[str, str] = {}

        if user_input is not None:
            persona = str(
                user_input.get(CONF_NARRATOR_PERSONA) or PERSONA_OBSERVANT_HOME
            ).strip()
            if mode == MODE_LITE or persona not in allowed_personas:
                persona = PERSONA_OBSERVANT_HOME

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

            if not errors:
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

                notify_raw = str(user_input.get(CONF_NOTIFY_TARGET) or "").strip()
                final_data = {
                    CONF_HOUSE_NAME: self._draft.get(
                        CONF_HOUSE_NAME, DEFAULT_HOUSE_NAME
                    ),
                    CONF_OPERATING_MODE: mode,
                    CONF_CONVERSATION_AGENT_ID: self._draft.get(
                        CONF_CONVERSATION_AGENT_ID
                    ),
                    CONF_NARRATOR_PERSONA: persona,
                    CONF_CUSTOM_PERSONA_PROMPT: (
                        custom_prompt if mode == MODE_FULL else ""
                    ),
                    CONF_CHRONICLE_CHIME_IN: bool(
                        user_input.get(
                            CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN
                        )
                    ),
                    CONF_QUIET_HOURS_START: q_start,
                    CONF_QUIET_HOURS_END: q_end,
                    CONF_NOTIFY_TARGET: notify_raw or None,
                    CONF_TRACKED_ENTITIES: self._draft.get(CONF_TRACKED_ENTITIES, {}),
                    CONF_PERSON_PRIVACY: person_privacy,
                    CONF_CAST_MEMBERS: [],
                    CONF_AUTO_CAST_APPLIANCES: DEFAULT_AUTO_CAST_APPLIANCES,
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

        schema_dict: dict[Any, Any] = {
            vol.Optional(
                CONF_NARRATOR_PERSONA, default=PERSONA_OBSERVANT_HOME
            ): _persona_selector(allowed_personas),
            vol.Optional(
                CONF_CHRONICLE_CHIME_IN, default=DEFAULT_CHRONICLE_CHIME_IN
            ): bool,
        }
        if mode == MODE_FULL:
            schema_dict[vol.Optional(CONF_CUSTOM_PERSONA_PROMPT, default="")] = str
        schema_dict[
            vol.Optional(CONF_QUIET_HOURS_START, default=DEFAULT_QUIET_HOURS_START)
        ] = str
        schema_dict[
            vol.Optional(CONF_QUIET_HOURS_END, default=DEFAULT_QUIET_HOURS_END)
        ] = str
        schema_dict[vol.Optional(CONF_NOTIFY_TARGET, default="")] = str
        for ent_id, _friendly in persons:
            schema_dict[
                vol.Optional(ent_id, default=PRIVACY_DASHBOARD_ONLY)
            ] = _privacy_selector()

        return self.async_show_form(
            step_id="persona",
            data_schema=vol.Schema(schema_dict),
            errors=errors,
        )


class HomeChronicleOptionsFlow(OptionsFlow):
    """Menu-driven Options Flow for HomeChronicle Group Chat."""

    def __init__(self, config_entry: ConfigEntry) -> None:
        """Initialize with active `ConfigEntry`."""
        self._entry = config_entry

    def _live_entry(self) -> ConfigEntry:
        """Resolve the latest registered `ConfigEntry` so card mutations are never overwritten by stale snapshots."""
        if getattr(self, "hass", None) is not None:
            live = self.hass.config_entries.async_get_entry(self._entry.entry_id)
            if live is not None:
                return live
        return self._entry

    def _current(self) -> dict[str, Any]:
        return merge_entry_config(self._live_entry())

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the 4-option HomeChronicle Group Chat configuration menu."""
        del user_input
        menu = [
            "cast_entities",
            "ai_setup",
            "privacy_quiet_hours",
            "rate_limits",
        ]
        return self.async_show_menu(step_id="init", menu_options=menu)

    async def async_step_cast_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Select ~10-20 Group Chat Appliance Personalities and optional nickname/persona lines."""
        live_entry = self._live_entry()
        current = merge_entry_config(live_entry)
        existing_tracked = (
            {
                str(k).strip(): str(v)
                for k, v in current.get(CONF_TRACKED_ENTITIES, {}).items()
                if str(k).strip() and not is_disallowed_cast_entity(str(k))
            }
            if isinstance(current.get(CONF_TRACKED_ENTITIES), dict)
            else {}
        )
        existing_cast = (
            list(current.get(CONF_CAST_MEMBERS))
            if isinstance(current.get(CONF_CAST_MEMBERS), list)
            else []
        )
        selectable = async_list_selectable_entities(
            self.hass, include_existing=existing_tracked
        )
        errors: dict[str, str] = {}

        if user_input is not None:
            is_reset = bool(user_input.get("reset_to_auto_discovered"))
            if is_reset:
                updated_tracked = async_discover_tracked_entities(self.hass)
                parsed_cast: list[dict[str, str]] = []
                err: str | None = None
            else:
                raw_selected = user_input.get(CONF_TRACKED_ENTITIES)
                selected_list = (
                    [
                        str(x).strip()
                        for x in raw_selected
                        if str(x).strip()
                        and "." in str(x).strip()
                        and not is_disallowed_cast_entity(str(x))
                    ][:MAX_CAST_MEMBERS]
                    if isinstance(raw_selected, list)
                    else list(existing_tracked.keys())
                )
                has_explicit_cast_list = CONF_CAST_MEMBERS in user_input
                has_text_overrides = "cast_overrides_text" in user_input
                if has_explicit_cast_list:
                    raw_overrides: Any = user_input.get(CONF_CAST_MEMBERS)
                elif has_text_overrides:
                    raw_overrides = user_input.get("cast_overrides_text", "")
                else:
                    raw_overrides = existing_cast

                updated_tracked = parse_aliases_text(
                    raw_overrides if isinstance(raw_overrides, str) else None,
                    selected_list,
                    existing_tracked,
                    selectable,
                )
                parsed_cast, err = parse_cast_members_input(
                    raw_overrides,
                    updated_tracked,
                    existing_cast=existing_cast if not has_explicit_cast_list else None,
                )
                if not err and not has_explicit_cast_list:
                    seen_cast_ids = {item["entity_id"] for item in parsed_cast}
                    for prev in existing_cast:
                        if not isinstance(prev, dict):
                            continue
                        prev_id = str(prev.get("entity_id") or "").strip()
                        if (
                            not prev_id
                            or prev_id in seen_cast_ids
                            or prev_id not in updated_tracked
                            or len(parsed_cast) >= MAX_CAST_MEMBERS
                        ):
                            continue
                        prev_role = str(prev.get("role") or "").strip()[:40]
                        if prev_role.lower() in {
                            HUMAN_SENDER_ROLE.lower(),
                            "person",
                        }:
                            prev_role = ""
                        prev_avatar = str(prev.get("avatar") or "").strip()[:60]
                        if not prev_avatar.startswith("mdi:"):
                            prev_avatar = ""
                        prev_accent = str(prev.get("accent_color") or "").strip()[:24]
                        if not (prev_role or prev_avatar or prev_accent):
                            continue
                        preserved: dict[str, str] = {
                            "entity_id": prev_id,
                            "name": str(
                                prev.get("name")
                                or updated_tracked.get(prev_id)
                                or prev_id
                            ).strip()[:60],
                        }
                        if prev_role:
                            preserved["role"] = prev_role
                        if prev_avatar:
                            preserved["avatar"] = prev_avatar
                        if prev_accent:
                            preserved["accent_color"] = prev_accent
                        parsed_cast.append(preserved)
                        seen_cast_ids.add(prev_id)

            if err:
                errors["cast_overrides_text"] = err
            else:
                new_options = dict(live_entry.options)
                new_options.update(
                    {
                        CONF_TRACKED_ENTITIES: updated_tracked,
                        CONF_CAST_MEMBERS: parsed_cast,
                        CONF_AUTO_CAST_APPLIANCES: bool(
                            user_input.get(
                                CONF_AUTO_CAST_APPLIANCES,
                                current.get(
                                    CONF_AUTO_CAST_APPLIANCES,
                                    DEFAULT_AUTO_CAST_APPLIANCES,
                                ),
                            )
                        ),
                        CONF_CHRONICLE_CHIME_IN: bool(
                            user_input.get(
                                CONF_CHRONICLE_CHIME_IN,
                                current.get(
                                    CONF_CHRONICLE_CHIME_IN,
                                    DEFAULT_CHRONICLE_CHIME_IN,
                                ),
                            )
                        ),
                    }
                )
                return self.async_create_entry(title="", data=new_options)

        overrides_default = format_cast_overrides_lines(existing_cast, existing_tracked)
        suggested = {
            CONF_TRACKED_ENTITIES: list(existing_tracked.keys()),
            "reset_to_auto_discovered": False,
            CONF_AUTO_CAST_APPLIANCES: bool(
                current.get(CONF_AUTO_CAST_APPLIANCES, DEFAULT_AUTO_CAST_APPLIANCES)
            ),
            CONF_CHRONICLE_CHIME_IN: bool(
                current.get(CONF_CHRONICLE_CHIME_IN, DEFAULT_CHRONICLE_CHIME_IN)
            ),
            "cast_overrides_text": overrides_default,
        }
        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_TRACKED_ENTITIES): _cast_entity_selector(self.hass),
                    vol.Optional("reset_to_auto_discovered"): bool,
                    vol.Optional(CONF_AUTO_CAST_APPLIANCES): bool,
                    vol.Optional(CONF_CHRONICLE_CHIME_IN): bool,
                    vol.Optional("cast_overrides_text"): selector.TextSelector(
                        selector.TextSelectorConfig(multiline=True)
                    ),
                }
            ),
            suggested,
        )
        return self.async_show_form(
            step_id="cast_entities",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_ai_setup(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Connect a Local LLM (Ollama) or Home Assistant Assist agent and pick House Voice."""
        live_entry = self._live_entry()
        current = merge_entry_config(live_entry)
        errors: dict[str, str] = {}

        if user_input is not None:
            house_name = (
                str(
                    user_input.get(
                        CONF_HOUSE_NAME,
                        current.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME,
                    )
                ).strip()[:60]
                or DEFAULT_HOUSE_NAME
            )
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
                err, _ = await async_validate_conversation_agent(self.hass, agent_raw)
                if err in {"agent_required", "non_generative_agent"}:
                    errors[CONF_CONVERSATION_AGENT_ID] = err
                elif err:
                    errors["base"] = err

            persona = str(
                user_input.get(
                    CONF_NARRATOR_PERSONA,
                    current.get(CONF_NARRATOR_PERSONA, PERSONA_OBSERVANT_HOME),
                )
            ).strip()
            valid_personas = (
                {PERSONA_OFF, *FULL_PERSONAS}
                if mode == MODE_FULL
                else {PERSONA_OFF, PERSONA_OBSERVANT_HOME}
            )
            if persona not in valid_personas:
                persona = PERSONA_OBSERVANT_HOME

            custom_prompt = str(
                user_input.get(
                    CONF_CUSTOM_PERSONA_PROMPT,
                    current.get(CONF_CUSTOM_PERSONA_PROMPT, ""),
                )
            ).strip()
            if len(custom_prompt) > MAX_CUSTOM_PERSONA_CHARS:
                errors[CONF_CUSTOM_PERSONA_PROMPT] = "prompt_too_long"

            if not errors:
                if (
                    self.hass.config_entries.async_get_entry(live_entry.entry_id)
                    is not None
                    and getattr(live_entry, "title", "") != house_name
                ):
                    self.hass.config_entries.async_update_entry(
                        live_entry, title=house_name
                    )
                    live_entry = self._live_entry()
                new_options = dict(live_entry.options)
                new_options.update(
                    {
                        CONF_HOUSE_NAME: house_name,
                        CONF_OPERATING_MODE: mode,
                        CONF_CONVERSATION_AGENT_ID: (
                            agent_raw if mode == MODE_FULL else None
                        ),
                        CONF_NARRATOR_PERSONA: persona,
                        CONF_CUSTOM_PERSONA_PROMPT: (
                            custom_prompt if mode == MODE_FULL else ""
                        ),
                    }
                )
                return self.async_create_entry(title="", data=new_options)

        suggested: dict[str, Any] = {
            CONF_HOUSE_NAME: str(current.get(CONF_HOUSE_NAME) or DEFAULT_HOUSE_NAME),
            CONF_OPERATING_MODE: current.get(
                CONF_OPERATING_MODE, DEFAULT_OPERATING_MODE
            ),
            CONF_NARRATOR_PERSONA: current.get(
                CONF_NARRATOR_PERSONA, PERSONA_OBSERVANT_HOME
            ),
            CONF_CUSTOM_PERSONA_PROMPT: str(
                current.get(CONF_CUSTOM_PERSONA_PROMPT) or ""
            ),
        }
        cur_agent = str(current.get(CONF_CONVERSATION_AGENT_ID) or "").strip()
        if cur_agent:
            suggested[CONF_CONVERSATION_AGENT_ID] = cur_agent

        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_HOUSE_NAME): str,
                    vol.Optional(CONF_OPERATING_MODE): _mode_selector(),
                    vol.Optional(
                        CONF_CONVERSATION_AGENT_ID
                    ): _conversation_agent_selector(),
                    vol.Optional(CONF_NARRATOR_PERSONA): _persona_selector(
                        [PERSONA_OFF, *FULL_PERSONAS]
                    ),
                    vol.Optional(CONF_CUSTOM_PERSONA_PROMPT): str,
                }
            ),
            suggested,
        )
        return self.async_show_form(
            step_id="ai_setup",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_privacy_quiet_hours(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure overnight Quiet Hours, optional notify target, and `person.*` privacy tiers."""
        live_entry = self._live_entry()
        current = merge_entry_config(live_entry)
        persons = async_discover_persons(self.hass)
        existing_privacy = (
            dict(current.get(CONF_PERSON_PRIVACY))
            if isinstance(current.get(CONF_PERSON_PRIVACY), dict)
            else {}
        )
        errors: dict[str, str] = {}

        if user_input is not None:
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

                notify_clean = str(
                    user_input.get(
                        CONF_NOTIFY_TARGET,
                        current.get(CONF_NOTIFY_TARGET) or "",
                    )
                    or ""
                ).strip()
                new_options = dict(live_entry.options)
                new_options.update(
                    {
                        CONF_QUIET_HOURS_START: q_start,
                        CONF_QUIET_HOURS_END: q_end,
                        CONF_NOTIFY_TARGET: notify_clean or None,
                        CONF_PERSON_PRIVACY: updated_privacy,
                    }
                )
                return self.async_create_entry(title="", data=new_options)

        fields: dict[Any, Any] = {
            vol.Optional(CONF_QUIET_HOURS_START): str,
            vol.Optional(CONF_QUIET_HOURS_END): str,
            vol.Optional(CONF_NOTIFY_TARGET): str,
        }
        suggested: dict[str, Any] = {
            CONF_QUIET_HOURS_START: str(
                current.get(CONF_QUIET_HOURS_START) or DEFAULT_QUIET_HOURS_START
            ),
            CONF_QUIET_HOURS_END: str(
                current.get(CONF_QUIET_HOURS_END) or DEFAULT_QUIET_HOURS_END
            ),
            CONF_NOTIFY_TARGET: str(current.get(CONF_NOTIFY_TARGET) or ""),
        }
        for ent_id, _ in persons:
            fields[vol.Optional(ent_id)] = _privacy_selector()
            suggested[ent_id] = existing_privacy.get(ent_id, PRIVACY_DASHBOARD_ONLY)

        schema = self.add_suggested_values_to_schema(vol.Schema(fields), suggested)
        return self.async_show_form(
            step_id="privacy_quiet_hours",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_rate_limits(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Adjust daily LLM budget cap, banter/entity cooldowns, batch window, and timeout."""
        live_entry = self._live_entry()
        current = merge_entry_config(live_entry)

        def _clamped_option_int(
            key: str, default: int, min_val: int, max_val: int
        ) -> int:
            raw_val = (
                user_input.get(key)
                if user_input is not None and key in user_input
                else current.get(key, default)
            )
            try:
                parsed = int(round(float(raw_val)))
            except (TypeError, ValueError):
                parsed = int(current.get(key) or default)
            return max(min_val, min(max_val, parsed))

        if user_input is not None:
            new_options = dict(live_entry.options)
            new_options.update(
                {
                    CONF_DAILY_LLM_CAP: _clamped_option_int(
                        CONF_DAILY_LLM_CAP,
                        DEFAULT_DAILY_LLM_CAP,
                        MIN_DAILY_LLM_CAP,
                        MAX_DAILY_LLM_CAP,
                    ),
                    CONF_GLOBAL_BANTER_COOLDOWN_MIN: _clamped_option_int(
                        CONF_GLOBAL_BANTER_COOLDOWN_MIN,
                        DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN,
                        MIN_GLOBAL_BANTER_COOLDOWN_MIN,
                        MAX_GLOBAL_BANTER_COOLDOWN_MIN,
                    ),
                    CONF_PER_ENTITY_COOLDOWN_MIN: _clamped_option_int(
                        CONF_PER_ENTITY_COOLDOWN_MIN,
                        DEFAULT_PER_ENTITY_COOLDOWN_MIN,
                        MIN_PER_ENTITY_COOLDOWN_MIN,
                        MAX_PER_ENTITY_COOLDOWN_MIN,
                    ),
                    CONF_BATCH_WINDOW_SEC: _clamped_option_int(
                        CONF_BATCH_WINDOW_SEC,
                        DEFAULT_BATCH_WINDOW_SEC,
                        MIN_BATCH_WINDOW_SEC,
                        MAX_BATCH_WINDOW_SEC,
                    ),
                    CONF_LLM_TIMEOUT_SEC: _clamped_option_int(
                        CONF_LLM_TIMEOUT_SEC,
                        DEFAULT_LLM_TIMEOUT_SEC,
                        MIN_LLM_TIMEOUT_SEC,
                        MAX_LLM_TIMEOUT_SEC,
                    ),
                }
            )
            return self.async_create_entry(title="", data=new_options)

        def _int_box_selector(min_val: int, max_val: int) -> Any:
            return selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=min_val,
                    max=max_val,
                    step=1,
                    mode=selector.NumberSelectorMode.BOX,
                )
            )

        suggested = {
            CONF_DAILY_LLM_CAP: int(
                current.get(CONF_DAILY_LLM_CAP) or DEFAULT_DAILY_LLM_CAP
            ),
            CONF_GLOBAL_BANTER_COOLDOWN_MIN: int(
                current.get(CONF_GLOBAL_BANTER_COOLDOWN_MIN)
                or DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN
            ),
            CONF_PER_ENTITY_COOLDOWN_MIN: int(
                current.get(CONF_PER_ENTITY_COOLDOWN_MIN)
                or DEFAULT_PER_ENTITY_COOLDOWN_MIN
            ),
            CONF_BATCH_WINDOW_SEC: int(
                current.get(CONF_BATCH_WINDOW_SEC) or DEFAULT_BATCH_WINDOW_SEC
            ),
            CONF_LLM_TIMEOUT_SEC: int(
                current.get(CONF_LLM_TIMEOUT_SEC) or DEFAULT_LLM_TIMEOUT_SEC
            ),
        }
        schema = self.add_suggested_values_to_schema(
            vol.Schema(
                {
                    vol.Optional(CONF_DAILY_LLM_CAP): _int_box_selector(
                        MIN_DAILY_LLM_CAP, MAX_DAILY_LLM_CAP
                    ),
                    vol.Optional(
                        CONF_GLOBAL_BANTER_COOLDOWN_MIN
                    ): _int_box_selector(
                        MIN_GLOBAL_BANTER_COOLDOWN_MIN, MAX_GLOBAL_BANTER_COOLDOWN_MIN
                    ),
                    vol.Optional(CONF_PER_ENTITY_COOLDOWN_MIN): _int_box_selector(
                        MIN_PER_ENTITY_COOLDOWN_MIN, MAX_PER_ENTITY_COOLDOWN_MIN
                    ),
                    vol.Optional(CONF_BATCH_WINDOW_SEC): _int_box_selector(
                        MIN_BATCH_WINDOW_SEC, MAX_BATCH_WINDOW_SEC
                    ),
                    vol.Optional(CONF_LLM_TIMEOUT_SEC): _int_box_selector(
                        MIN_LLM_TIMEOUT_SEC, MAX_LLM_TIMEOUT_SEC
                    ),
                }
            ),
            suggested,
        )
        return self.async_show_form(step_id="rate_limits", data_schema=schema)
