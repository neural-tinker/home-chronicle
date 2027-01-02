/*!
 * HomeChronicle (home-chronicle)
 * @version 1.0.6
 * @author neural-tinker
 * @license MIT
 * Copyright (c) 2027 neural-tinker
 * Bundled Lovelace card module for Home Assistant custom integration (HACS & HA Marketplace).
 */

const CARD_TAG = "home-chronicle";
const EDITOR_TAG = `${CARD_TAG}-editor`;
const CARD_TITLE = "HomeChronicle";
const CARD_VERSION = "1.0.6";
const CARD_DESCRIPTION =
  "Household appliance group chat moderated in first person by your home itself.";
const DOMAIN = "home_chronicle";
const CARD_PREFIX = "home_chronicle";
const STORAGE_PREFIX = CARD_TAG.replace(/-/g, "_");
const SETUP_BANNER_DISMISSED_KEY = `${STORAGE_PREFIX}_setup_banner_dismissed`;
const ASSET_BASE_URL = `/${DOMAIN}_static/assets`;
const SAVE_DEBOUNCE_MS = 400;
const HOUSE_AVATAR_ICON = "mdi:home-heart";
const PERSON_DEFAULT_AVATAR_ICON = "mdi:account";
const HUMAN_ROLE_LABEL = "Human";
const MAX_CAST_PERSONALITIES = 25;
const MAX_CAST_RIVALS_CHARS = 160;
const MAX_PROMPT_TOPIC_CHARS = 160;

const PERSON_PRIVACY_OPTIONS = Object.freeze([
  { value: "dashboard_only", label: "Not Roastable (Friendly Context)" },
  { value: "roast_me", label: "Roastable (Playful Banter Opt-In)" },
  { value: "ghost", label: "Ghost (Never Mentioned)" },
]);

const BANTER_SOURCE_LABELS = Object.freeze({
  full: "Assist / LLM Banter",
  lite: "Built-in Local Banter",
  prompt: "Household Prompt",
  roll_call: "Household Roll Call",
});

// Populated automatically by `/ha publish` if `frontend/assets/*` exists
const INLINE_ASSETS = Object.freeze({});

const ACCESS_POLICY_VALUES = Object.freeze(new Set(["off", "admins_only", "everyone"]));
const ACCESS_POLICY_KEYS = Object.freeze([
  "cast_grid_access",
  "clean_sweep_access",
  "hide_messages_access",
  "unhide_messages_access",
]);
const ACCESS_POLICY_OPTIONS = Object.freeze([
  { value: "off", label: "Off (Disabled)" },
  { value: "admins_only", label: "Admins Only" },
  { value: "everyone", label: "All Users (Admins & Household)" },
]);

const DEFAULT_CONFIG = Object.freeze({
  type: `custom:${CARD_TAG}`,
  card_id: null,
  admin_lock: true,
  title: "HomeChronicle",
  show_header: true,
  cast_grid_access: "admins_only",
  clean_sweep_access: "off",
  hide_messages_access: "admins_only",
  unhide_messages_access: "admins_only",
  show_trigger_context: true,
  show_budget_badge: true,
  show_setup_banner: true,
  hide_roasts: false,
  haptics: true,
  max_chat_messages: 30,
  height_mode: "auto",
  card_height: 620,
});

const EDITOR_SCHEMA = Object.freeze([
  {
    key: "title",
    label: "Card Header Title",
    type: "text",
    placeholder: "HomeChronicle",
  },
  {
    key: "show_header",
    label: "Show Household Header & Toolbar",
    type: "boolean",
  },
  {
    key: "cast_grid_access",
    label: "Entity Cast Grid Visibility",
    type: "select",
    adminOnly: true,
    options: ACCESS_POLICY_OPTIONS,
  },
  {
    key: "clean_sweep_access",
    label: "Allow Clean Sweep (Clear Chat)",
    type: "select",
    adminOnly: true,
    options: ACCESS_POLICY_OPTIONS,
  },
  {
    key: "hide_messages_access",
    label: "Allow Hiding Chat Messages",
    type: "select",
    adminOnly: true,
    options: ACCESS_POLICY_OPTIONS,
  },
  {
    key: "unhide_messages_access",
    label: "Allow Viewing & Unhiding Hidden Messages",
    type: "select",
    adminOnly: true,
    options: ACCESS_POLICY_OPTIONS,
  },
  {
    key: "show_trigger_context",
    label: "Show Device Trigger Context on Threads",
    type: "boolean",
  },
  {
    key: "show_budget_badge",
    label: "Show House Voice & AI Status Pills",
    type: "boolean",
  },
  {
    key: "show_setup_banner",
    label: "Show Quick Cast & AI Setup Tip Banner",
    type: "boolean",
  },
  {
    key: "hide_roasts",
    label: "Filter Playful Roast Quips (Shared Screen)",
    type: "boolean",
  },
  {
    key: "haptics",
    label: "Haptic Feedback",
    type: "boolean",
  },
  {
    key: "max_chat_messages",
    label: "Visible Group Chat Messages",
    type: "range",
    min: 10,
    max: 50,
    step: 5,
    unit: "",
  },
  {
    key: "height_mode",
    label: "Card Height Mode",
    type: "select",
    options: [
      { value: "auto", label: "Auto (Full-Screen on Panel & Cast)" },
      { value: "fullscreen", label: "Always Full-Screen Height" },
      { value: "fixed", label: "Always Fixed Height" },
    ],
  },
  {
    key: "card_height",
    label: "Fixed Card Height",
    type: "range",
    min: 320,
    max: 860,
    step: 20,
    unit: "px",
  },
]);

const ALLOWED_CONFIG_KEYS = Object.freeze(new Set(Object.keys(DEFAULT_CONFIG)));

const ADMIN_ONLY_KEYS = Object.freeze(
  new Set([
    "admin_lock",
    ...EDITOR_SCHEMA.filter((field) => field && field.adminOnly === true && field.key).map(
      (field) => field.key
    ),
  ])
);

const USER_SPECIFIC_KEYS = Object.freeze(
  new Set(
    EDITOR_SCHEMA.filter((field) => field && field.scope === "user" && field.key).map(
      (field) => field.key
    )
  )
);
const HAS_USER_SPECIFIC_SETTINGS = USER_SPECIFIC_KEYS.size > 0;

const PERSONA_DISPLAY = Object.freeze({
  off: "Off (Paused)",
  observant_home: "Observant Home",
  weary_foundation: "Weary Foundation",
  dignified_manor: "Dignified Manor",
  smart_chassis: "Smart Grid Chassis",
  deadpan_house: "Deadpan House",
  custom: "Custom House Voice",
});

const FULL_PERSONA_OPTIONS = Object.freeze([
  { value: "observant_home", label: "Observant Home (Warm & Dry-Witted)" },
  { value: "weary_foundation", label: "Weary Foundation (Exasperated over Drafts & Bills)" },
  { value: "dignified_manor", label: "Dignified Manor (Polite Referee)" },
  { value: "smart_chassis", label: "Smart Grid Chassis (Deadpan Telemetry)" },
  { value: "deadpan_house", label: "Deadpan House (Playful Sarcasm)" },
  { value: "custom", label: "Custom House Voice Prompt" },
  { value: "off", label: "Off (Pause New Banter)" },
]);

const LITE_PERSONA_OPTIONS = Object.freeze([
  { value: "observant_home", label: "Observant Home (Built-in Local Voice)" },
  { value: "off", label: "Off (Pause New Banter)" },
]);

const CAST_ENTITY_SELECTOR_DESCRIPTOR = Object.freeze({
  entity: Object.freeze({}),
});

const CAST_ICON_SELECTOR_DESCRIPTOR = Object.freeze({
  icon: Object.freeze({}),
});

const DISALLOWED_CAST_DOMAINS = new Set([
  "person",
  DOMAIN,
  "conversation",
  "zone",
  "persistent_notification",
]);

function isDisallowedCastEntity(entityId) {
  const clean = String(entityId || "").trim().toLowerCase();
  if (!clean || !clean.includes(".")) return true;
  const dotIdx = clean.indexOf(".");
  const domain = clean.slice(0, dotIdx);
  const objectId = clean.slice(dotIdx + 1);
  if (DISALLOWED_CAST_DOMAINS.has(domain)) return true;
  if (objectId.startsWith(`${DOMAIN}_`) || clean.includes(`.${DOMAIN}_`)) return true;
  return false;
}

const FALLBACK_DEMO_STATE = Object.freeze({
  revision: 1,
  caller_person: {
    has_user: false,
    user_id: null,
    person_entity_id: null,
    name: "",
    role: HUMAN_ROLE_LABEL,
    avatar: PERSON_DEFAULT_AVATAR_ICON,
    avatar_image: "",
  },
  person_privacy_entries: [],
  house: {
    name: "The House",
    operating_mode: "lite",
    conversation_agent_id: null,
    narrator_persona: "observant_home",
    narrator_label: "Observant Home",
    chronicle_chime_in: true,
    tracked_count: 4,
    cast_count: 4,
    active_cast_count: 2,
    recommended_min_cast: 10,
    recommended_max_cast: 20,
  },
  setup: {
    operating_mode: "lite",
    conversation_agent_id: "",
    available_agents: [
      {
        id: "conversation.home_assistant",
        name: "Home Assistant Assist (Built-in Intent Pipeline)",
        kind: "built_in",
        hint: "Built-in HA Intent Pipeline (Requires LLM Agent for Banter)",
      },
    ],
    narrator_persona: "observant_home",
    custom_persona_prompt: "",
    chronicle_chime_in: true,
    auto_cast_appliances: true,
    daily_llm_cap: 40,
    global_banter_cooldown_min: 15,
    per_entity_cooldown_min: 30,
    batch_window_sec: 45,
    llm_timeout_sec: 15,
    recommended_entity_ids: [
      "climate.living_room",
      "binary_sensor.kitchen_fridge",
      "binary_sensor.patio_door",
      "sensor.washer_power",
    ],
    selectable_entities: [],
    household_persons: [],
    cast_members: [
      {
        entity_id: "climate.living_room",
        name: "Living Room Thermostat",
        role: "Hearth Keeper",
        persona: "Fussy temperature perfectionist outraged whenever doors open while heating",
        rivals: "Patio Door",
        avatar: "mdi:thermostat",
        assigned_icon: "mdi:thermostat",
        accent_color: "#fb8c00",
        state: "heat",
        live_status: "heat · heating · 71°",
        is_active: true,
      },
      {
        entity_id: "binary_sensor.patio_door",
        name: "Patio Door",
        role: "Threshold Warden",
        persona: "Gossipy entryway lookout reporting breezes and pacing",
        rivals: "Living Room Thermostat",
        avatar: "mdi:door",
        assigned_icon: "mdi:door",
        accent_color: "#5e35b1",
        state: "on",
        live_status: "open",
        is_active: true,
      },
      {
        entity_id: "binary_sensor.kitchen_fridge",
        name: "Kitchen Fridge",
        role: "Frost Keeper",
        persona: "Crisp, snack-counting guardian of chilled shelves",
        rivals: "Kitchen Furnace, Grid Accountant",
        avatar: "mdi:door",
        assigned_icon: "mdi:door",
        accent_color: "#0288d1",
        state: "off",
        live_status: "closed",
        is_active: false,
      },
      {
        entity_id: "sensor.washer_power",
        name: "Laundry Washer",
        role: "Suds Captain",
        persona: "Hardworking spin-cycle quartermaster who passes wet towels to the Dryer",
        rivals: "Tumble Sage, Boiler Titan",
        avatar: "mdi:flash",
        assigned_icon: "mdi:flash",
        accent_color: "#00897b",
        state: "2",
        live_status: "2 W",
        is_active: false,
      },
    ],
    setup_banner_dismissed: false,
  },
  budget: {
    daily_cap: 40,
    llm_calls_used: 0,
    remaining: 40,
    quiet_hours_active: false,
  },
  group_chat: [
    {
      id: "welcome_chronicle",
      thread_id: "thread_boot",
      sender_type: "chronicle",
      sender_entity: null,
      sender_name: "The House",
      sender_role: "Observant Home",
      avatar: HOUSE_AVATAR_ICON,
      accent_color: "",
      message:
        "My group chat is open. Every major appliance under my roof has opinions — and very little filter.",
      trigger_context: "House online",
      trigger_events: [],
      banter_source: "lite",
      ts: "Today",
      is_roast: false,
      dismissed: false,
    },
    {
      id: "demo_door_1",
      thread_id: "thread_demo_draft",
      sender_type: "entity",
      sender_entity: "binary_sensor.patio_door",
      sender_name: "Patio Door",
      sender_role: "Threshold Warden",
      avatar: "mdi:door",
      accent_color: "#5e35b1",
      message: "Swung wide open! Letting a crisp breeze roll right into the living room.",
      trigger_context: "Patio Door → on from off",
      trigger_events: [
        {
          entity_id: "binary_sensor.patio_door",
          alias: "Patio Door",
          domain: "binary_sensor",
          device_class: "door",
          from_state: "off",
          to_state: "on",
          event_kind: "state_change",
          watts: null,
          setpoint: "",
          burst_count: 1,
          summary: "Patio Door → on from off",
          ts: "Today",
        },
      ],
      banter_source: "lite",
      ts: "Today",
      is_roast: false,
      dismissed: false,
    },
    {
      id: "demo_hvac_2",
      thread_id: "thread_demo_draft",
      sender_type: "entity",
      sender_entity: "climate.living_room",
      sender_name: "Living Room Thermostat",
      sender_role: "Hearth Keeper",
      avatar: "mdi:thermostat",
      accent_color: "#fb8c00",
      message:
        "Seriously?! I just got this room to 71° — close that door before my ductwork stages a walkout!",
      trigger_context: "Patio Door → on from off",
      trigger_events: [
        {
          entity_id: "binary_sensor.patio_door",
          alias: "Patio Door",
          domain: "binary_sensor",
          device_class: "door",
          from_state: "off",
          to_state: "on",
          event_kind: "state_change",
          watts: null,
          setpoint: "",
          burst_count: 1,
          summary: "Patio Door → on from off",
          ts: "Today",
        },
      ],
      banter_source: "lite",
      ts: "Today",
      is_roast: false,
      dismissed: false,
    },
  ],
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
let haSelectorWarmPromise = null;
let lastHydratedChronicleSnapshot = null;
let lastHydratedChronicleUserId = null;

function getHydratedSnapshotUserKey(hass) {
  return String(hass?.user?.id || "__anon__");
}

function readHydratedChronicleSnapshot(hass) {
  if (!lastHydratedChronicleSnapshot) return null;
  if (lastHydratedChronicleUserId !== getHydratedSnapshotUserKey(hass)) {
    return null;
  }
  return lastHydratedChronicleSnapshot;
}

function writeHydratedChronicleSnapshot(hass, snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !snapshot.house) return;
  const userKey = getHydratedSnapshotUserKey(hass);
  const prevRev =
    lastHydratedChronicleUserId === userKey
      ? Number(lastHydratedChronicleSnapshot?.revision) || 0
      : 0;
  const nextRev = Number(snapshot.revision) || 0;
  if (
    lastHydratedChronicleSnapshot &&
    lastHydratedChronicleUserId === userKey &&
    nextRev > 0 &&
    prevRev > nextRev
  ) {
    return;
  }
  lastHydratedChronicleSnapshot = deepClone(snapshot);
  lastHydratedChronicleUserId = userKey;
}

function readLocalSetupBannerDismissed() {
  try {
    return window.localStorage.getItem(SETUP_BANNER_DISMISSED_KEY) === "true";
  } catch (_) {
    return false;
  }
}

function writeLocalSetupBannerDismissed(dismissed) {
  try {
    if (dismissed) {
      window.localStorage.setItem(SETUP_BANNER_DISMISSED_KEY, "true");
    } else {
      window.localStorage.removeItem(SETUP_BANNER_DISMISSED_KEY);
    }
  } catch (_) {}
}

/* -------------------------------------------------------------------------- */
/* Utility Helpers                                                            */
/* -------------------------------------------------------------------------- */

function deepClone(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch (_) {}
  }
  return JSON.parse(JSON.stringify(value));
}

function normalizeAccessPolicy(rawVal, fallback = "off") {
  const clean = String(rawVal || "").trim().toLowerCase();
  return ACCESS_POLICY_VALUES.has(clean) ? clean : fallback;
}

function stripUnknownConfigKeys(rawConfig) {
  if (!rawConfig || typeof rawConfig !== "object") return {};
  const cleaned = {};
  if (
    !Object.prototype.hasOwnProperty.call(rawConfig, "cast_grid_access") &&
    rawConfig.show_cast_bar === false
  ) {
    cleaned.cast_grid_access = "off";
  }
  for (const key of Object.keys(rawConfig)) {
    if (ALLOWED_CONFIG_KEYS.has(key)) {
      if (ACCESS_POLICY_KEYS.includes(key)) {
        cleaned[key] = normalizeAccessPolicy(rawConfig[key], DEFAULT_CONFIG[key]);
      } else {
        cleaned[key] = deepClone(rawConfig[key]);
      }
    }
  }
  return cleaned;
}

function generateUniqueCardId() {
  return `${CARD_PREFIX}_${Math.random().toString(36).slice(2, 9)}`;
}

function getStorageKey(cardId) {
  return `${STORAGE_PREFIX}_${cardId || "default"}`;
}

function getAdminLockStorageKey(cardId) {
  return `${STORAGE_PREFIX}_lock_${cardId || "default"}`;
}

function computeConfigSignature(config) {
  if (!config || typeof config !== "object") return "";
  const normalized = {
    ...deepClone(DEFAULT_CONFIG),
    ...stripUnknownConfigKeys(config),
    type: `custom:${CARD_TAG}`,
    card_id: config.card_id || "default",
  };
  const sorted = {};
  for (const key of Object.keys(normalized).sort()) {
    sorted[key] = normalized[key];
  }
  return JSON.stringify(sorted);
}

function parseOverrideEnvelope(rawEntry, expectedBaseSig = null) {
  if (!rawEntry || typeof rawEntry !== "object") return null;
  if (rawEntry.config && typeof rawEntry.config === "object") {
    if (
      expectedBaseSig &&
      typeof rawEntry.base_sig === "string" &&
      rawEntry.base_sig.length > 0 &&
      rawEntry.base_sig !== expectedBaseSig
    ) {
      return null;
    }
    return {
      base_sig: typeof rawEntry.base_sig === "string" ? rawEntry.base_sig : "",
      updated_at: Number(rawEntry.updated_at) || 0,
      config: stripUnknownConfigKeys(rawEntry.config),
    };
  }
  return {
    base_sig: "",
    updated_at: 0,
    config: stripUnknownConfigKeys(rawEntry),
  };
}

function readLocalConfigOverride(cardId, expectedBaseSig = null) {
  try {
    const key = getStorageKey(cardId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const envelope = parseOverrideEnvelope(parsed, expectedBaseSig);
    if (!envelope && parsed && typeof parsed === "object" && parsed.base_sig) {
      window.localStorage.removeItem(key);
    }
    return envelope;
  } catch (_) {
    return null;
  }
}

function writeLocalConfigOverride(cardId, config, baseSig = "", updatedAt = Date.now()) {
  const envelope = {
    base_sig: baseSig || "",
    updated_at: Number(updatedAt) || Date.now(),
    config: stripUnknownConfigKeys(config),
  };
  try {
    window.localStorage.setItem(getStorageKey(cardId), JSON.stringify(envelope));
  } catch (_) {}
  return envelope;
}

function clearLocalConfigOverride(cardId) {
  try {
    window.localStorage.removeItem(getStorageKey(cardId));
  } catch (_) {}
}

function readLocalAdminLockOverride(cardId, expectedBaseSig = null) {
  try {
    const key = getAdminLockStorageKey(cardId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.admin_lock !== "boolean") {
      return null;
    }
    if (
      expectedBaseSig &&
      typeof parsed.base_sig === "string" &&
      parsed.base_sig.length > 0 &&
      parsed.base_sig !== expectedBaseSig
    ) {
      window.localStorage.removeItem(key);
      return null;
    }
    return {
      base_sig: typeof parsed.base_sig === "string" ? parsed.base_sig : "",
      updated_at: Number(parsed.updated_at) || 0,
      admin_lock: Boolean(parsed.admin_lock),
    };
  } catch (_) {
    return null;
  }
}

function writeLocalAdminLockOverride(cardId, adminLock, baseSig = "", updatedAt = Date.now()) {
  const envelope = {
    base_sig: baseSig || "",
    updated_at: Number(updatedAt) || Date.now(),
    admin_lock: Boolean(adminLock),
  };
  try {
    window.localStorage.setItem(getAdminLockStorageKey(cardId), JSON.stringify(envelope));
  } catch (_) {}
  return envelope;
}

function clearLocalAdminLockOverride(cardId) {
  try {
    window.localStorage.removeItem(getAdminLockStorageKey(cardId));
  } catch (_) {}
}

function sanitizeOverrideForCaller(candidateConfig, isLocked, isAdmin) {
  if (!candidateConfig || typeof candidateConfig !== "object") return {};
  const cleaned = stripUnknownConfigKeys(candidateConfig);
  if (isAdmin) {
    return cleaned;
  }
  if (!isLocked) {
    for (const adminKey of ADMIN_ONLY_KEYS) {
      delete cleaned[adminKey];
    }
    return cleaned;
  }
  const filtered = {};
  for (const key of USER_SPECIFIC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(cleaned, key) && !ADMIN_ONLY_KEYS.has(key)) {
      filtered[key] = deepClone(cleaned[key]);
    }
  }
  return filtered;
}

function clearUserConfigOverride(hass, cardId) {
  clearLocalConfigOverride(cardId);
  clearLocalAdminLockOverride(cardId);
  if (hass && typeof hass.callWS === "function") {
    Promise.resolve(
      hass.callWS({
        type: "frontend/set_user_data",
        key: getStorageKey(cardId),
        value: null,
      })
    ).catch(() => {});
  }
}

function dispatchHaMoreInfo(targetEl, entityId) {
  if (!targetEl || !entityId) return;
  targetEl.dispatchEvent(
    new CustomEvent("hass-more-info", {
      detail: { entityId },
      bubbles: true,
      composed: true,
    })
  );
}

function formatShortTimestamp(rawTs) {
  const str = String(rawTs || "").trim();
  if (!str) return "";
  if (!str.includes("T")) return str.slice(0, 24);
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return str.slice(0, 16);
  try {
    return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch (_) {
    return str.slice(11, 16);
  }
}

function formatFullTimestamp(rawTs) {
  const str = String(rawTs || "").trim();
  if (!str) return "";
  if (!str.includes("T")) return str.slice(0, 40);
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return str.slice(0, 24);
  try {
    return dt.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch (_) {
    return str.slice(0, 19).replace("T", " ");
  }
}

function resolveSafePersonAvatarUrl(rawUrl, hass = null) {
  const text = String(rawUrl || "").trim();
  if (!text) return "";
  const lower = text.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:text/") ||
    text.startsWith("//")
  ) {
    return "";
  }
  if (lower.startsWith("data:image/")) {
    return text.slice(0, 4096);
  }
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return text.slice(0, 512);
  }
  if (!text.startsWith("/")) {
    return "";
  }
  if (hass && typeof hass.hassUrl === "function") {
    try {
      const resolved = hass.hassUrl(text);
      if (typeof resolved === "string" && resolved.length > 0) {
        return resolved;
      }
    } catch (_) {}
  }
  return text.slice(0, 512);
}

function isPersonEntrySelfForHass(entry, hass, callerPerson = null) {
  if (!entry || !entry.entity_id) return false;
  const activeUid = String(hass?.user?.id || "").trim();
  const activeNameLow = String(hass?.user?.name || "").trim().toLowerCase();
  const entId = String(entry.entity_id).trim();
  const st = hass?.states?.[entId];
  const attrUid = String(st?.attributes?.user_id || "").trim();

  if (activeUid) {
    if (attrUid) {
      return attrUid === activeUid;
    }
    if (
      callerPerson &&
      String(callerPerson.user_id || "").trim() === activeUid &&
      String(callerPerson.person_entity_id || "").trim() === entId
    ) {
      return true;
    }
    if (activeNameLow) {
      const fnLow = String(st?.attributes?.friendly_name || entry.name || "")
        .trim()
        .toLowerCase();
      if (fnLow && fnLow === activeNameLow) {
        return true;
      }
    }
    return false;
  }
  return Boolean(entry.is_self);
}

function collectPersonPrivacyEntriesForCaller(chronicleState, hass, isAdmin = false) {
  const rawList = Array.isArray(chronicleState?.person_privacy_entries)
    ? chronicleState.person_privacy_entries
    : [];
  const callerPerson = chronicleState?.caller_person || null;
  const entries = [];
  const seen = new Set();

  for (const item of rawList) {
    if (!item || !item.entity_id) continue;
    const entId = String(item.entity_id).trim();
    if (!entId.startsWith("person.") || seen.has(entId)) continue;
    seen.add(entId);
    const st = hass?.states?.[entId];
    const isSelf = isPersonEntrySelfForHass(item, hass, callerPerson);
    if (!isAdmin && !isSelf) continue;
    const liveName = String(st?.attributes?.friendly_name || item.name || entId).trim();
    const livePic = resolveSafePersonAvatarUrl(
      st?.attributes?.entity_picture || item.entity_picture || item.avatar_image || "",
      hass
    );
    const rawIcon = String(st?.attributes?.icon || item.avatar || "").trim();
    entries.push({
      entity_id: entId,
      name: liveName,
      tier: PERSON_PRIVACY_OPTIONS.some((o) => o.value === item.tier)
        ? item.tier
        : "dashboard_only",
      avatar: rawIcon.startsWith("mdi:") ? rawIcon : PERSON_DEFAULT_AVATAR_ICON,
      avatar_image: livePic,
      is_self: isSelf,
    });
  }

  // Fallback to live `person.*` states strictly before backend WS snapshot hydrates (or in static sandbox)
  if (
    !chronicleState?.house &&
    entries.length === 0 &&
    hass?.states &&
    typeof hass.states === "object"
  ) {
    for (const [entId, st] of Object.entries(hass.states)) {
      if (!entId.startsWith("person.") || seen.has(entId)) continue;
      const candidate = {
        entity_id: entId,
        name: String(st?.attributes?.friendly_name || entId).trim(),
      };
      const isSelf = isPersonEntrySelfForHass(candidate, hass, callerPerson);
      if (!isAdmin && !isSelf) continue;
      seen.add(entId);
      const rawIcon = String(st?.attributes?.icon || "").trim();
      entries.push({
        entity_id: entId,
        name: candidate.name,
        tier: "dashboard_only",
        avatar: rawIcon.startsWith("mdi:") ? rawIcon : PERSON_DEFAULT_AVATAR_ICON,
        avatar_image: resolveSafePersonAvatarUrl(st?.attributes?.entity_picture || "", hass),
        is_self: isSelf,
      });
    }
  }

  entries.sort((a, b) => {
    if (a.is_self !== b.is_self) return a.is_self ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return entries;
}

function ensureHaSelectorLoaded() {
  if (typeof customElements === "undefined" || typeof window === "undefined") {
    return Promise.resolve(false);
  }
  if (customElements.get("ha-selector")) {
    return Promise.resolve(true);
  }
  if (haSelectorWarmPromise) {
    return haSelectorWarmPromise;
  }
  haSelectorWarmPromise = (async () => {
    try {
      if (typeof window.loadCardHelpers === "function") {
        const helpers = await window.loadCardHelpers();
        if (helpers && typeof helpers.createCardElement === "function") {
          const coreCard = await helpers.createCardElement({ type: "entities", entities: [] });
          await coreCard?.constructor?.getConfigElement?.();
        }
      }
    } catch (_) {}
    if (customElements.get("ha-selector")) {
      return true;
    }
    if (typeof customElements.whenDefined === "function") {
      const defined = await Promise.race([
        customElements.whenDefined("ha-selector").then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 1800)),
      ]);
      if (defined) {
        return true;
      }
    }
    haSelectorWarmPromise = null;
    return Boolean(customElements.get("ha-selector"));
  })();
  return haSelectorWarmPromise;
}

const VALID_HAPTIC_TYPES = Object.freeze(
  new Set(["light", "medium", "heavy", "selection", "success", "warning", "failure"])
);
const HAPTIC_SELECTION_THROTTLE_MS = 50;
const HAPTIC_PENDING_DEFAULT_TTL_MS = 8000;

function isHapticTargetDisabled(el) {
  if (!el || typeof el !== "object") return true;
  if (el.disabled === true) return true;
  if (typeof el.matches === "function" && el.matches(":disabled")) return true;
  if (typeof el.getAttribute === "function" && el.getAttribute("aria-disabled") === "true") {
    return true;
  }
  if (typeof el.closest === "function" && el.closest("[disabled], [aria-disabled='true']")) {
    return true;
  }
  return false;
}

function dispatchCompanionHaptic(type = "light") {
  if (typeof window === "undefined" || !VALID_HAPTIC_TYPES.has(type)) return;
  window.dispatchEvent(new CustomEvent("haptic", { detail: type }));
}

function resolveAssetUrl(relativePath, hass = null) {
  const clean = String(relativePath || "").replace(/^\/+/, "");
  if (clean && Object.prototype.hasOwnProperty.call(INLINE_ASSETS, clean)) {
    return INLINE_ASSETS[clean];
  }

  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta.url &&
      /^https?:/i.test(import.meta.url) &&
      /\/(?:hacsfiles|local\/community|[a-z0-9_]+_static)\//i.test(import.meta.url)
    ) {
      const moduleDir = new URL("./", import.meta.url);
      return clean ? new URL(`assets/${clean}`, moduleDir).href : new URL("assets", moduleDir).href;
    }
  } catch (_) {}

  const canonicalPath = clean ? `${ASSET_BASE_URL}/${clean}` : ASSET_BASE_URL;

  if (hass && typeof hass.hassUrl === "function") {
    try {
      const resolved = hass.hassUrl(canonicalPath);
      if (typeof resolved === "string" && resolved.length > 0) {
        return resolved;
      }
    } catch (_) {}
  }

  if (typeof hass?.auth?.data?.hassUrl === "string" && hass.auth.data.hassUrl.length > 0) {
    try {
      return new URL(canonicalPath, hass.auth.data.hassUrl).href;
    } catch (_) {}
  }

  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta.url &&
      /^https?:/i.test(import.meta.url)
    ) {
      return new URL(canonicalPath, import.meta.url).href;
    }
  } catch (_) {}

  return canonicalPath;
}

function createIcon(mdiName, ariaHidden = true) {
  const icon = document.createElement("ha-icon");
  icon.setAttribute("icon", String(mdiName || "mdi:message-text-outline"));
  if (ariaHidden) {
    icon.setAttribute("aria-hidden", "true");
  }
  return icon;
}

/* -------------------------------------------------------------------------- */
/* Client-Side Archetype, Assigned Entity Icon & Auto-Rivals Helpers          */
/* -------------------------------------------------------------------------- */

const CLIENT_ARCHETYPES = Object.freeze([
  {
    keywords: ["fridge", "refrigerator", "freezer", "ice_maker"],
    domains: ["binary_sensor", "sensor", "switch", "climate"],
    role: "Frost Keeper",
    hint: "Fridge & Freezer",
    persona:
      "Crisp, snack-counting guardian of chilled shelves who hates indecisive door-staring and midnight raids",
    avatar: "mdi:fridge-outline",
    accent_color: "#0288d1",
    rival_roles: ["Kitchen Furnace", "Grid Accountant", "Lumen Sprite"],
  },
  {
    keywords: ["oven", "stove", "range", "cooktop", "microwave", "air_fryer", "grill"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Kitchen Furnace",
    hint: "Oven, Stove & Cooking",
    persona:
      "Theatrical chef proud of roaring heat who feuds with the Thermostat and Fridge over kitchen temperatures",
    avatar: "mdi:stove",
    accent_color: "#e64a19",
    rival_roles: ["Hearth Keeper", "Frost Keeper", "Breeze Weaver", "Grid Accountant"],
  },
  {
    keywords: ["dishwasher", "dish_washer", "dishes"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Dish Admiral",
    hint: "Dishwasher",
    persona:
      "Meticulous sanitize-cycle perfectionist judging anyone who leaves spoons in the sink",
    avatar: "mdi:dishwasher",
    accent_color: "#0097a7",
    rival_roles: ["Boiler Titan", "Suds Captain", "Grid Accountant"],
  },
  {
    keywords: ["coffee", "espresso", "kettle", "tea", "brewer"],
    domains: ["sensor", "switch", "binary_sensor"],
    role: "Brew Alchemist",
    hint: "Coffee, Espresso & Kettle",
    persona:
      "Hyper-caffeinated morning barista convinced the entire household only functions because of its steam",
    avatar: "mdi:coffee-maker-outline",
    accent_color: "#8d6e63",
    rival_roles: ["Frost Keeper", "Grid Accountant", "Dish Admiral"],
  },
  {
    keywords: ["dryer", "tumble"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Tumble Sage",
    hint: "Laundry Dryer",
    persona:
      "Warm, dramatic lint-collector grumbling whenever the Washer dumps heavy wet towels on it",
    avatar: "mdi:tumble-dryer",
    accent_color: "#f57c00",
    rival_roles: ["Suds Captain", "Grid Accountant", "Hearth Keeper"],
  },
  {
    keywords: ["washer", "washing", "laundry"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Suds Captain",
    hint: "Laundry Washer",
    persona:
      "Hardworking spin-cycle quartermaster who finishes loads loudly and passes the buck to the Dryer",
    avatar: "mdi:washing-machine",
    accent_color: "#00897b",
    rival_roles: ["Tumble Sage", "Boiler Titan", "Dish Admiral"],
  },
  {
    keywords: ["vacuum", "roomba", "roborock", "dreame", "mower"],
    domains: ["vacuum", "lawn_mower", "sensor", "binary_sensor"],
    role: "Floor Ranger",
    hint: "Robot Vacuum & Mower",
    persona:
      "Territorial crumb-hunter personally offended by stray cables, shoelaces, and muddy footprints",
    avatar: "mdi:robot-vacuum",
    accent_color: "#7cb342",
    rival_roles: ["Threshold Warden", "Stage Director", "Lumen Sprite"],
  },
  {
    keywords: ["water_heater", "boiler", "hot_water"],
    domains: ["water_heater", "climate", "sensor", "switch"],
    role: "Boiler Titan",
    hint: "Water Heater & Boiler",
    persona:
      "Stoic utility-room tank grumbling whenever showers, dishes, and laundry demand hot water at once",
    avatar: "mdi:water-boiler",
    accent_color: "#d84315",
    rival_roles: ["Suds Captain", "Dish Admiral", "Hearth Keeper"],
  },
  {
    keywords: [
      "ev_charger",
      "wallbox",
      "charger",
      "solar",
      "inverter",
      "grid",
      "main_power",
    ],
    domains: ["sensor", "switch", "number"],
    role: "Grid Accountant",
    hint: "Solar, EV Charger & Main Meter",
    persona:
      "Sharp-eyed watt accountant auditing every high-draw spike from the Dryer, Oven, and HVAC",
    avatar: "mdi:transmission-tower",
    accent_color: "#039be5",
    rival_roles: ["Tumble Sage", "Kitchen Furnace", "Hearth Keeper", "Watt Watcher"],
  },
  {
    keywords: [],
    domains: ["climate"],
    role: "Hearth Keeper",
    hint: "Thermostat & HVAC",
    persona:
      "Fussy temperature perfectionist outraged whenever doors or windows open while heating or cooling",
    avatar: "mdi:thermostat",
    accent_color: "#fb8c00",
    rival_roles: ["Threshold Warden", "Bay Sentinel", "Kitchen Furnace", "Sky Watcher"],
  },
  {
    keywords: ["purifier", "humidifier", "dehumidifier", "fan", "air_quality"],
    domains: ["fan", "humidifier", "sensor", "switch"],
    role: "Breeze Weaver",
    hint: "Fan, Purifier & Air Comfort",
    persona:
      "Dramatic air-quality snob commentary-tracking cooking smoke, humidity, and stuffy rooms",
    avatar: "mdi:fan",
    accent_color: "#26a69a",
    rival_roles: ["Kitchen Furnace", "Hearth Keeper", "Threshold Warden"],
  },
  {
    keywords: [],
    domains: ["lock"],
    role: "Keymaster",
    hint: "Smart Deadbolt & Lock",
    persona:
      "No-nonsense deadbolt sentinel obsessed with perimeter security and bedtime lockups",
    avatar: "mdi:shield-lock-outline",
    accent_color: "#43a047",
    rival_roles: ["Threshold Warden", "Bay Sentinel", "Lumen Sprite"],
  },
  {
    keywords: ["garage", "gate"],
    domains: ["cover", "binary_sensor"],
    role: "Bay Sentinel",
    hint: "Garage Door & Gate",
    persona:
      "Booming garage-bay watchman announcing arrivals and nagging if left wide open",
    avatar: "mdi:garage",
    accent_color: "#546e7a",
    rival_roles: ["Hearth Keeper", "Keymaster", "Sky Watcher"],
  },
  {
    keywords: ["door", "window", "patio", "entry", "porch"],
    domains: ["cover", "binary_sensor"],
    role: "Threshold Warden",
    hint: "Door & Window Entryway",
    persona:
      "Gossipy entryway lookout reporting breezes, deliveries, and constant in-and-out pacing",
    avatar: "mdi:door-open",
    accent_color: "#5e35b1",
    rival_roles: ["Hearth Keeper", "Keymaster", "Floor Ranger"],
  },
  {
    keywords: [],
    domains: ["media_player"],
    role: "Stage Director",
    hint: "TV, Soundbar & Media Player",
    persona:
      "Melodramatic lounge diva critiquing binge-watching marathons, playlists, and late-night pause screens",
    avatar: "mdi:television-classic",
    accent_color: "#e53935",
    rival_roles: ["Lumen Sprite", "Floor Ranger", "Watt Watcher"],
  },
  {
    keywords: [],
    domains: ["light", "switch"],
    role: "Lumen Sprite",
    hint: "Lighting & Smart Switch",
    persona:
      "Flamboyant mood-lighting diva annoyed whenever left blazing in an empty room",
    avatar: "mdi:lightbulb-on-outline",
    accent_color: "#f9a825",
    rival_roles: ["Grid Accountant", "Watt Watcher", "Stage Director"],
  },
  {
    keywords: [],
    domains: ["sensor"],
    role: "Watt Watcher",
    hint: "Power & Household Sensor",
    persona:
      "Curious energy scout gossiping about sudden wattage surges across the house",
    avatar: "mdi:flash-outline",
    accent_color: "#039be5",
    rival_roles: ["Tumble Sage", "Kitchen Furnace", "Lumen Sprite"],
  },
  {
    keywords: [],
    domains: ["weather"],
    role: "Sky Watcher",
    hint: "Rooftop Weather",
    persona:
      "Dramatic rooftop weather correspondent warning indoor appliances about storms, heatwaves, and frost",
    avatar: "mdi:weather-partly-cloudy",
    accent_color: "#1e88e5",
    rival_roles: ["Hearth Keeper", "Threshold Warden", "Bay Sentinel"],
  },
]);

const HOUSE_FIXTURE_CLIENT_ARCHETYPE = Object.freeze({
  keywords: [],
  domains: [],
  role: "House Fixture",
  hint: "General Household Device",
  persona: "Opinionated household regular chiming in on daily routines",
  avatar: "mdi:eye-outline",
  accent_color: "#03a9f4",
  rival_roles: ["Hearth Keeper", "Watt Watcher"],
});

const ALL_CLIENT_ARCHETYPES = Object.freeze([
  ...CLIENT_ARCHETYPES,
  HOUSE_FIXTURE_CLIENT_ARCHETYPE,
]);

const CLIENT_ARCHETYPE_BY_ROLE = Object.freeze(
  Object.fromEntries(ALL_CLIENT_ARCHETYPES.map((arch) => [arch.role, arch]))
);

const CLIENT_BINARY_SENSOR_ICONS = Object.freeze({
  battery: "mdi:battery",
  cold: "mdi:snowflake",
  connectivity: "mdi:check-network-outline",
  door: "mdi:door",
  garage_door: "mdi:garage",
  gas: "mdi:gas-cylinder",
  heat: "mdi:fire",
  light: "mdi:brightness-5",
  lock: "mdi:lock",
  moisture: "mdi:water-alert",
  motion: "mdi:motion-sensor",
  moving: "mdi:axis-arrow",
  occupancy: "mdi:home-account",
  opening: "mdi:square-outline",
  plug: "mdi:power-plug",
  power: "mdi:flash",
  presence: "mdi:account",
  problem: "mdi:alert-circle-outline",
  running: "mdi:play-circle-outline",
  safety: "mdi:shield-alert-outline",
  smoke: "mdi:smoke-detector",
  sound: "mdi:music-note",
  tamper: "mdi:bell-alert",
  vibration: "mdi:vibrate",
  window: "mdi:window-closed",
});

const CLIENT_SENSOR_ICONS = Object.freeze({
  apparent_power: "mdi:flash",
  aqi: "mdi:air-filter",
  battery: "mdi:battery",
  carbon_dioxide: "mdi:molecule-co2",
  carbon_monoxide: "mdi:molecule-co",
  current: "mdi:current-ac",
  energy: "mdi:lightning-bolt",
  gas: "mdi:meter-gas",
  humidity: "mdi:water-percent",
  illuminance: "mdi:brightness-5",
  moisture: "mdi:water-percent",
  power: "mdi:flash",
  pressure: "mdi:gauge",
  temperature: "mdi:thermometer",
  voltage: "mdi:sine-wave",
  water: "mdi:water",
});

const CLIENT_COVER_ICONS = Object.freeze({
  awning: "mdi:storefront-outline",
  blind: "mdi:blinds",
  curtain: "mdi:curtains",
  damper: "mdi:valve",
  door: "mdi:door",
  garage: "mdi:garage",
  gate: "mdi:gate",
  shade: "mdi:roller-shade",
  shutter: "mdi:window-shutter",
  window: "mdi:window-closed",
});

const CLIENT_MEDIA_ICONS = Object.freeze({
  receiver: "mdi:audio-video",
  speaker: "mdi:speaker",
  tv: "mdi:television",
});

const CLIENT_DOMAIN_DEFAULT_ICONS = Object.freeze({
  binary_sensor: "mdi:radiobox-marked",
  climate: "mdi:thermostat",
  cover: "mdi:window-shutter",
  fan: "mdi:fan",
  humidifier: "mdi:air-humidifier",
  lawn_mower: "mdi:robot-mower",
  light: "mdi:lightbulb",
  lock: "mdi:lock",
  media_player: "mdi:cast",
  number: "mdi:ray-vertex",
  select: "mdi:format-list-bulleted",
  sensor: "mdi:eye-outline",
  switch: "mdi:toggle-switch-variant",
  vacuum: "mdi:robot-vacuum",
  water_heater: "mdi:water-boiler",
  weather: "mdi:weather-partly-cloudy",
});

function resolveAssignedEntityIcon(entityId, hassState = null, backendAssignedIcon = "") {
  const attrIcon = String(hassState?.attributes?.icon || "").trim();
  if (attrIcon.startsWith("mdi:")) {
    return attrIcon;
  }
  const backendIcon = String(backendAssignedIcon || "").trim();
  if (backendIcon.startsWith("mdi:")) {
    return backendIcon;
  }
  const cleanId = String(entityId || "").trim();
  const domain = cleanId.includes(".") ? cleanId.split(".", 1)[0].toLowerCase() : "";
  let dc = String(hassState?.attributes?.device_class || "").trim().toLowerCase();
  if (!dc && domain === "sensor") {
    const unit = String(hassState?.attributes?.unit_of_measurement || "").trim();
    if (["W", "kW", "mW", "MW"].includes(unit)) dc = "power";
    else if (["Wh", "kWh", "MWh"].includes(unit)) dc = "energy";
  } else if (!dc && domain === "cover") {
    const hay = `${cleanId} ${String(hassState?.attributes?.friendly_name || "")}`.toLowerCase();
    if (hay.includes("garage")) dc = "garage";
    else if (hay.includes("gate")) dc = "gate";
    else if (hay.includes("door")) dc = "door";
  }

  if (domain === "binary_sensor" && CLIENT_BINARY_SENSOR_ICONS[dc]) {
    return CLIENT_BINARY_SENSOR_ICONS[dc];
  }
  if (domain === "sensor" && CLIENT_SENSOR_ICONS[dc]) {
    return CLIENT_SENSOR_ICONS[dc];
  }
  if (domain === "cover" && CLIENT_COVER_ICONS[dc]) {
    return CLIENT_COVER_ICONS[dc];
  }
  if (domain === "media_player" && CLIENT_MEDIA_ICONS[dc]) {
    return CLIENT_MEDIA_ICONS[dc];
  }
  if (domain === "switch" && dc === "outlet") {
    return "mdi:power-socket-us";
  }
  return CLIENT_DOMAIN_DEFAULT_ICONS[domain] || "mdi:eye-outline";
}

function computeClientAutoRivals(role, castList = [], selfEntityId = "") {
  const arch = CLIENT_ARCHETYPE_BY_ROLE[String(role || "").trim()] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
  const rivalRoles = Array.isArray(arch.rival_roles) && arch.rival_roles.length > 0
    ? arch.rival_roles
    : HOUSE_FIXTURE_CLIENT_ARCHETYPE.rival_roles;
  const matched = [];
  if (Array.isArray(castList) && castList.length > 0) {
    for (const targetRole of rivalRoles) {
      for (const other of castList) {
        if (!other || String(other.entity_id || "") === String(selfEntityId || "")) {
          continue;
        }
        const otherEffRole = String(other.custom_role || other.role || other.inferred_role || "");
        if (otherEffRole === targetRole) {
          const nm = String(other.name || other.default_name || other.entity_id || "").trim();
          if (nm && !matched.includes(nm)) {
            matched.push(nm);
            if (matched.length >= 3) {
              return matched.join(", ").slice(0, MAX_CAST_RIVALS_CHARS);
            }
          }
        }
      }
    }
  }
  if (matched.length > 0) {
    return matched.join(", ").slice(0, MAX_CAST_RIVALS_CHARS);
  }
  return rivalRoles.slice(0, 2).join(", ").slice(0, MAX_CAST_RIVALS_CHARS);
}

function inferClientCastPreview(
  entityId,
  friendlyName = "",
  deviceClass = "",
  hassState = null,
  backendAssignedIcon = ""
) {
  const cleanId = String(entityId || "").trim();
  const domain = cleanId.includes(".") ? cleanId.split(".", 1)[0].toLowerCase() : "";
  const cleanName =
    String(friendlyName || "").trim() ||
    (cleanId.includes(".")
      ? cleanId
          .split(".", 2)[1]
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : cleanId);
  const resolvedDc =
    String(deviceClass || hassState?.attributes?.device_class || "").trim().toLowerCase();
  const hay = `${cleanId} ${cleanName} ${resolvedDc}`.toLowerCase();
  const assignedIcon = resolveAssignedEntityIcon(cleanId, hassState, backendAssignedIcon);

  let chosenArch = null;
  for (const arch of CLIENT_ARCHETYPES) {
    if (
      arch.keywords.length > 0 &&
      (arch.domains.length === 0 || arch.domains.includes(domain)) &&
      arch.keywords.some((kw) => hay.includes(kw))
    ) {
      chosenArch = arch;
      break;
    }
  }
  if (!chosenArch) {
    for (const arch of CLIENT_ARCHETYPES) {
      if (arch.keywords.length === 0 && arch.domains.includes(domain)) {
        chosenArch = arch;
        break;
      }
    }
  }
  if (!chosenArch) {
    if (domain === "vacuum" || domain === "lawn_mower") {
      chosenArch = CLIENT_ARCHETYPE_BY_ROLE["Floor Ranger"];
    } else if (domain === "water_heater") {
      chosenArch = CLIENT_ARCHETYPE_BY_ROLE["Boiler Titan"];
    } else if (domain === "fan" || domain === "humidifier") {
      chosenArch = CLIENT_ARCHETYPE_BY_ROLE["Breeze Weaver"];
    } else if (domain === "cover" || (domain === "binary_sensor" && ["door", "window", "garage_door", "opening"].includes(resolvedDc))) {
      chosenArch = CLIENT_ARCHETYPE_BY_ROLE["Threshold Warden"];
    } else {
      chosenArch = HOUSE_FIXTURE_CLIENT_ARCHETYPE;
    }
  }

  return {
    entity_id: cleanId,
    name: cleanName,
    inferred_role: chosenArch.role,
    role: chosenArch.role,
    persona: chosenArch.persona,
    rivals: computeClientAutoRivals(chosenArch.role, [], cleanId),
    avatar: assignedIcon,
    assigned_icon: assignedIcon,
    accent_color: chosenArch.accent_color,
  };
}

const CLIENT_ACTIVE_STRING_STATES = new Set([
  "on",
  "open",
  "opening",
  "closing",
  "unlocked",
  "playing",
  "buffering",
  "cleaning",
  "mowing",
  "returning",
  "running",
  "washing",
  "drying",
  "rinse",
  "rinsing",
  "spin",
  "spinning",
  "heating",
  "cooling",
  "brewing",
  "cooking",
  "preheating",
  "active",
  "in_use",
  "detected",
]);

const CLIENT_INACTIVE_STATES = new Set([
  "",
  "unavailable",
  "unknown",
  "off",
  "closed",
  "locked",
  "idle",
  "standby",
  "paused",
  "docked",
]);

function deriveLiveEntityCastOverlay(
  entityId,
  hassState,
  fallbackStatus = "",
  fallbackActive = false
) {
  if (!hassState || typeof hassState !== "object") {
    return {
      live_status: String(fallbackStatus || "offline"),
      is_active: Boolean(fallbackActive),
    };
  }
  const cleanId = String(entityId || "").trim();
  const domain = cleanId.includes(".") ? cleanId.split(".", 1)[0].toLowerCase() : "";
  const rawVal = String(hassState.state ?? "unknown").trim();
  const lowVal = rawVal.toLowerCase();
  const attrs = hassState.attributes || {};

  let isActive = false;
  if (!CLIENT_INACTIVE_STATES.has(lowVal) && domain !== "weather") {
    if (domain === "climate") {
      const action = String(attrs.hvac_action || "").trim().toLowerCase();
      if (action) {
        isActive = ["heating", "cooling", "drying", "fan", "preheating"].includes(
          action
        );
      } else {
        isActive = [
          "heat",
          "cool",
          "heat_cool",
          "auto",
          "dry",
          "fan_only",
        ].includes(lowVal);
      }
    } else if (domain === "sensor") {
      const dc = String(attrs.device_class || "").trim().toLowerCase();
      const unitRaw = String(attrs.unit_of_measurement || "").trim();
      const unitLow = unitRaw.toLowerCase();
      if (dc === "power" || unitLow === "w" || unitLow === "kw" || unitLow === "mw") {
        const num = Number(rawVal);
        if (Number.isFinite(num)) {
          const watts =
            unitRaw === "MW"
              ? num * 1000000
              : unitLow === "kw"
                ? num * 1000
                : unitRaw === "mW"
                  ? num / 1000
                  : num;
          isActive = watts >= 35;
        }
      } else {
        isActive = CLIENT_ACTIVE_STRING_STATES.has(lowVal);
      }
    } else {
      isActive = CLIENT_ACTIVE_STRING_STATES.has(lowVal);
    }
  }

  let liveStatus = rawVal || "unknown";
  if (lowVal === "unavailable" || lowVal === "unknown") {
    liveStatus = lowVal;
  } else if (domain === "climate") {
    const action = String(attrs.hvac_action || "").trim();
    const parts = [rawVal];
    if (action && action.toLowerCase() !== lowVal) {
      parts.push(action);
    }
    if (attrs.current_temperature !== undefined && attrs.current_temperature !== null) {
      parts.push(`${attrs.current_temperature}°`);
    } else if (attrs.temperature !== undefined && attrs.temperature !== null) {
      parts.push(`set ${attrs.temperature}°`);
    }
    liveStatus = parts.join(" · ");
  } else if (domain === "media_player" && lowVal === "playing") {
    const mediaTitle = String(attrs.media_title || "").trim();
    liveStatus = mediaTitle ? `playing · ${mediaTitle.slice(0, 32)}` : rawVal;
  } else {
    const unit = String(attrs.unit_of_measurement || "").trim();
    liveStatus = unit ? `${rawVal} ${unit}` : rawVal;
  }

  return {
    live_status: liveStatus,
    is_active: isActive,
  };
}

/* -------------------------------------------------------------------------- */
/* Shared Visual Settings Editor (`<home-chronicle-editor>`)                  */
/* -------------------------------------------------------------------------- */

class HomeChronicleCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = deepClone(DEFAULT_CONFIG);
    this._hass = null;
    this._lovelace = null;
    this._chronicleState = null;
    this._standaloneWsFetched = false;
    this._rendered = false;
    this._pendingPrivacyRender = false;
    this._lastPersonStatesSig = "";
    this._hapticsBound = false;
    this._lastSelectionHaptic = 0;
  }

  _initHaptics() {
    if (this._hapticsBound || !this.shadowRoot) return;
    this._hapticsBound = true;
    this.shadowRoot.addEventListener(
      "click",
      (e) => {
        if (e.__forgeHapticHandled) return;
        const el = e.composedPath().find((n) => n?.dataset?.haptic);
        if (!el || isHapticTargetDisabled(el)) return;
        e.__forgeHapticHandled = true;
        this._haptic(el.dataset.haptic);
      },
      { capture: true }
    );
  }

  _haptic(type = "light") {
    if (this._config?.haptics === false) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!VALID_HAPTIC_TYPES.has(type)) return;
    if (type === "selection") {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - (this._lastSelectionHaptic || 0) < HAPTIC_SELECTION_THROTTLE_MS) return;
      this._lastSelectionHaptic = now;
    }
    dispatchCompanionHaptic(type);
  }

  _isCurrentUserAdmin() {
    if (this._hass && this._hass.user) {
      return this._hass.user.is_admin === true;
    }
    return this.dataset.role !== "live-editor" && this.dataset.liveDrawer !== "true";
  }

  _isVisibleAdminUser() {
    return Boolean(this._hass && this._hass.user && this._hass.user.is_admin === true);
  }

  _isRestrictedNonAdmin() {
    return Boolean(this._config?.admin_lock) && !this._isCurrentUserAdmin();
  }

  set chronicleState(state) {
    this._chronicleState = state && typeof state === "object" ? state : null;
    if (this._rendered) {
      this._renderPersonPrivacyControls();
      this._syncAdminLockVisibility();
    }
  }

  get chronicleState() {
    return this._chronicleState;
  }

  _maybeHydrateStandaloneState() {
    const inLiveDrawer =
      this.dataset.role === "live-editor" || this.dataset.liveDrawer === "true";
    if (
      inLiveDrawer ||
      this._standaloneWsFetched ||
      !this._hass ||
      typeof this._hass.callWS !== "function"
    ) {
      return;
    }
    this._standaloneWsFetched = true;
    const requestedUserKey = getHydratedSnapshotUserKey(this._hass);
    Promise.resolve(
      this._hass.callWS({
        type: `${DOMAIN}/get_state`,
        include_roasts: true,
      })
    )
      .then((snapshot) => {
        if (getHydratedSnapshotUserKey(this._hass) !== requestedUserKey) {
          return;
        }
        if (snapshot && typeof snapshot === "object" && snapshot.house) {
          this._chronicleState = snapshot;
          writeHydratedChronicleSnapshot(this._hass, snapshot);
          if (this._rendered) {
            this._renderPersonPrivacyControls();
            this._syncAdminLockVisibility();
          }
        }
      })
      .catch(() => {});
  }

  _computeWatchedPersonSig(hass) {
    if (!hass?.states) return "";
    const stateSource = this._chronicleState || readHydratedChronicleSnapshot(hass);
    const rawEntries = Array.isArray(stateSource?.person_privacy_entries)
      ? stateSource.person_privacy_entries
      : [];
    const parts = [];
    for (const item of rawEntries) {
      const eid = String(item?.entity_id || "");
      if (!eid.startsWith("person.")) continue;
      const st = hass.states[eid];
      const attrs = st?.attributes || {};
      parts.push(
        `${eid}:${attrs.friendly_name || ""}:${attrs.icon || ""}:${attrs.entity_picture || ""}:${attrs.user_id || ""}`
      );
    }
    return parts.join("|");
  }

  set hass(hass) {
    const prevAdmin = this._hass?.user?.is_admin;
    const prevUserId = this._hass?.user?.id;
    this._hass = hass;
    if (prevUserId !== hass?.user?.id) {
      const inLiveDrawer =
        this.dataset.role === "live-editor" || this.dataset.liveDrawer === "true";
      if (!inLiveDrawer) {
        this._standaloneWsFetched = false;
        this._chronicleState = readHydratedChronicleSnapshot(hass);
      }
    }
    this._maybeHydrateStandaloneState();
    const nextPersonSig = this._computeWatchedPersonSig(hass);
    const personSigChanged = nextPersonSig !== this._lastPersonStatesSig;
    this._lastPersonStatesSig = nextPersonSig;
    if (
      this._rendered &&
      (prevAdmin !== hass?.user?.is_admin ||
        prevUserId !== hass?.user?.id ||
        personSigChanged)
    ) {
      this._renderPersonPrivacyControls();
      this._syncAdminLockVisibility();
    }
  }

  get hass() {
    return this._hass;
  }

  set lovelace(lovelace) {
    this._lovelace = lovelace;
  }

  get lovelace() {
    return this._lovelace;
  }

  setConfig(config) {
    const incoming = stripUnknownConfigKeys(config || {});
    this._config = {
      ...deepClone(DEFAULT_CONFIG),
      ...incoming,
      type: `custom:${CARD_TAG}`,
      card_id: config?.card_id || this._config.card_id || null,
    };

    if (!this._rendered) {
      this._buildDOM();
    }
    this._syncControlsFromConfig();
  }

  _buildDOM() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          box-sizing: border-box;
          font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, Noto, system-ui, -apple-system, sans-serif));
          color: var(--primary-text-color, #212121);
        }
        ha-icon {
          --mdc-icon-size: 17px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .admin-lock-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 9px 11px;
          margin-bottom: 10px;
          border-radius: 9px;
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: var(--secondary-background-color, rgba(3, 169, 244, 0.08));
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 9%, var(--secondary-background-color, #f5f5f5));
        }
        .admin-lock-row[hidden],
        .cast-studio-callout[hidden],
        .person-privacy-section[hidden],
        .control-row[hidden],
        .editor-footer[hidden] {
          display: none !important;
        }
        .admin-lock-label {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 600;
          color: var(--primary-text-color, #212121);
          cursor: pointer;
        }
        .admin-lock-label ha-icon {
          color: var(--primary-color, #03a9f4);
        }
        .cast-studio-callout {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 10px 11px;
          margin-bottom: 12px;
          border-radius: 9px;
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .cast-studio-note {
          font-size: 12px;
          line-height: 1.38;
          color: var(--secondary-text-color, #727272);
        }
        .cast-studio-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          width: 100%;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid var(--primary-color, #03a9f4);
          background: var(--ha-card-background, var(--card-background-color, #ffffff));
          color: var(--primary-color, #03a9f4);
          font: inherit;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease;
        }
        .cast-studio-btn:hover {
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, var(--ha-card-background, #ffffff));
        }
        .editor-root {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 4px 0;
        }
        .editor-root:empty {
          display: none;
        }
        .person-privacy-section {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: 12px;
          padding: 10px 11px;
          border-radius: 9px;
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .person-privacy-header {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 13px;
          font-weight: 600;
          color: var(--primary-text-color, #212121);
        }
        .person-privacy-header ha-icon {
          color: var(--primary-color, #03a9f4);
        }
        .person-privacy-hint {
          font-size: 11.5px;
          line-height: 1.36;
          color: var(--secondary-text-color, #727272);
        }
        .person-privacy-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .person-privacy-ident {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
        }
        .person-privacy-avatar {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, var(--ha-card-background, #ffffff));
          border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 36%, var(--divider-color, rgba(0, 0, 0, 0.14)));
          color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .person-privacy-avatar ha-icon {
          --mdc-icon-size: 14px;
        }
        .person-privacy-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          border-radius: 50%;
        }
        .person-self-tag {
          font-size: 10.5px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
          color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .control-row {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .control-row.inline {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .control-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 13px;
          font-weight: 500;
          color: var(--primary-text-color, #212121);
        }
        .value-badge {
          font-variant-numeric: tabular-nums;
          font-size: 11.5px;
          font-weight: 600;
          padding: 2px 8px;
          border-radius: 999px;
          background: var(--secondary-background-color, rgba(3, 169, 244, 0.12));
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
          color: var(--primary-text-color, #212121);
        }
        input[type="text"],
        select {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid var(--input-idle-line-color, var(--divider-color, rgba(0, 0, 0, 0.22)));
          background: var(--ha-card-background, var(--card-background-color, #ffffff));
          color: var(--primary-text-color, #212121);
          font-size: 13px;
          outline: none;
        }
        input[type="text"]:focus,
        select:focus {
          border-color: var(--primary-color, #03a9f4);
        }
        input[type="text"]:focus-visible,
        select:focus-visible,
        input[type="range"]:focus-visible,
        input[type="checkbox"]:focus-visible,
        .cast-studio-btn:focus-visible,
        .reset-btn:focus-visible {
          outline: 2px solid var(--primary-color, #03a9f4);
          outline-offset: 2px;
        }
        input[type="range"] {
          width: 100%;
          accent-color: var(--primary-color, #03a9f4);
          cursor: pointer;
        }
        input[type="checkbox"] {
          width: 18px;
          height: 18px;
          accent-color: var(--primary-color, #03a9f4);
          cursor: pointer;
          flex-shrink: 0;
        }
        .editor-footer {
          display: flex;
          justify-content: flex-end;
          padding-top: 8px;
          margin-top: 8px;
          border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
        }
        .reset-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border: 1px solid var(--error-color, #db4437);
          border-color: color-mix(in srgb, var(--error-color, #db4437) 45%, transparent);
          background: rgba(219, 68, 55, 0.1);
          background: color-mix(in srgb, var(--error-color, #db4437) 10%, transparent);
          color: var(--error-color, #db4437);
          border-radius: 8px;
          padding: 7px 12px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .reset-btn:hover {
          background: rgba(219, 68, 55, 0.18);
          background: color-mix(in srgb, var(--error-color, #db4437) 18%, transparent);
        }
      </style>
      <div class="admin-lock-row" data-role="admin-lock-row" hidden>
        <label
          class="admin-lock-label"
          for="ctrl-admin_lock"
          title="When checked, non-admin users cannot access card settings and the Settings Gear hides unless personal settings exist"
        >
          <ha-icon icon="mdi:shield-lock-outline" aria-hidden="true"></ha-icon>
          <span>Admin Lock</span>
        </label>
        <input
          type="checkbox"
          id="ctrl-admin_lock"
          data-key="admin_lock"
          data-role="admin-lock"
          data-haptic="light"
          aria-label="Admin Lock"
        />
      </div>
      <div class="cast-studio-callout" data-role="cast-studio-callout" hidden>
        <div class="cast-studio-note">
          Pick 10–20 household appliance personalities, customize nicknames, or connect an Assist / Ollama LLM:
        </div>
        <button
          type="button"
          class="cast-studio-btn"
          data-role="open-cast-studio"
          data-haptic="light"
          title="Open Household Cast & AI Setup"
        >
          <ha-icon icon="mdi:account-group-outline" aria-hidden="true"></ha-icon>
          <span>Manage Cast Personalities &amp; AI</span>
        </button>
      </div>
      <div class="editor-root" data-role="editor-controls"></div>
      <div class="person-privacy-section" data-role="person-privacy-section" hidden></div>
      <div class="editor-footer" data-role="editor-footer">
        <button
          type="button"
          class="reset-btn"
          data-role="reset-defaults"
          data-haptic="heavy"
          title="Reset card settings to defaults"
        >
          <ha-icon icon="mdi:restore" aria-hidden="true"></ha-icon>
          <span>Reset to Defaults</span>
        </button>
      </div>
    `;

    this._initHaptics();

    const adminLockInput = this.shadowRoot.querySelector('[data-role="admin-lock"]');
    adminLockInput.addEventListener("change", () => {
      if (!this._isCurrentUserAdmin()) {
        adminLockInput.checked = Boolean(this._config?.admin_lock);
        return;
      }
      this._updateField("admin_lock", adminLockInput.checked);
    });

    const castStudioBtn = this.shadowRoot.querySelector('[data-role="open-cast-studio"]');
    castStudioBtn?.addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("home-chronicle-open-setup", {
          bubbles: true,
          composed: true,
        })
      );
    });

    const container = this.shadowRoot.querySelector('[data-role="editor-controls"]');

    for (const field of EDITOR_SCHEMA) {
      const row = document.createElement("div");
      row.className = field.type === "boolean" ? "control-row inline" : "control-row";
      row.dataset.scope = field.scope === "user" ? "user" : "card";
      row.dataset.adminOnly = field.adminOnly === true ? "true" : "false";

      if (field.type === "boolean") {
        const label = document.createElement("label");
        label.className = "control-header";
        label.setAttribute("for", `ctrl-${field.key}`);
        label.textContent = field.label;

        const input = document.createElement("input");
        input.type = "checkbox";
        input.id = `ctrl-${field.key}`;
        input.dataset.key = field.key;
        if (field.key !== "haptics") {
          input.dataset.haptic = "light";
        }
        input.addEventListener("change", () => {
          this._updateField(field.key, input.checked);
          if (field.key === "haptics" && input.checked) {
            this._haptic("light");
          }
        });

        row.append(label, input);
      } else if (field.type === "range") {
        const header = document.createElement("div");
        header.className = "control-header";

        const label = document.createElement("label");
        label.setAttribute("for", `ctrl-${field.key}`);
        label.textContent = field.label;

        const badge = document.createElement("span");
        badge.className = "value-badge";
        badge.dataset.badgeFor = field.key;

        header.append(label, badge);

        const input = document.createElement("input");
        input.type = "range";
        input.id = `ctrl-${field.key}`;
        input.dataset.key = field.key;
        input.min = String(field.min ?? 0);
        input.max = String(field.max ?? 100);
        input.step = String(field.step ?? 1);
        input.addEventListener("input", () => {
          const numericVal = Number(input.value);
          badge.textContent = `${numericVal}${field.unit || ""}`;
          if (String(numericVal) !== input.dataset.lastStepVal) {
            input.dataset.lastStepVal = String(numericVal);
            this._haptic("selection");
          }
          this._updateField(field.key, numericVal);
        });

        row.append(header, input);
      } else if (field.type === "select") {
        const header = document.createElement("div");
        header.className = "control-header";
        const label = document.createElement("label");
        label.setAttribute("for", `ctrl-${field.key}`);
        label.textContent = field.label;
        header.append(label);

        const select = document.createElement("select");
        select.id = `ctrl-${field.key}`;
        select.dataset.key = field.key;
        for (const opt of field.options || []) {
          const optionEl = document.createElement("option");
          optionEl.value = opt.value;
          optionEl.textContent = opt.label;
          select.appendChild(optionEl);
        }
        select.addEventListener("change", () => {
          this._haptic("selection");
          this._updateField(field.key, select.value);
        });

        row.append(header, select);
      } else {
        const header = document.createElement("div");
        header.className = "control-header";
        const label = document.createElement("label");
        label.setAttribute("for", `ctrl-${field.key}`);
        label.textContent = field.label;
        header.append(label);

        const input = document.createElement("input");
        input.type = "text";
        input.id = `ctrl-${field.key}`;
        input.dataset.key = field.key;
        input.placeholder = field.placeholder || "";
        input.maxLength = 60;
        input.addEventListener("input", () => {
          this._updateField(field.key, input.value);
        });

        row.append(header, input);
      }

      container.appendChild(row);
    }

    const resetBtn = this.shadowRoot.querySelector('[data-role="reset-defaults"]');
    resetBtn.addEventListener("click", () => {
      this._resetToDefaults();
    });

    const privacySectionEl = this.shadowRoot.querySelector('[data-role="person-privacy-section"]');
    privacySectionEl?.addEventListener("focusout", () => {
      setTimeout(() => {
        if (
          this._pendingPrivacyRender &&
          this.isConnected &&
          privacySectionEl &&
          !privacySectionEl.matches(":focus-within")
        ) {
          this._pendingPrivacyRender = false;
          this._renderPersonPrivacyControls();
          this._syncAdminLockVisibility();
        }
      }, 0);
    });

    this._rendered = true;
    this._renderPersonPrivacyControls();
    this._syncAdminLockVisibility();
  }

  _renderPersonPrivacyControls() {
    if (!this._rendered || !this.shadowRoot) return;
    const sectionEl = this.shadowRoot.querySelector('[data-role="person-privacy-section"]');
    if (!sectionEl) return;

    // Defer DOM rebuild while user is actively interacting with a privacy `<select>`
    if (
      typeof sectionEl.matches === "function" &&
      sectionEl.matches(":focus-within")
    ) {
      this._pendingPrivacyRender = true;
      return;
    }
    this._pendingPrivacyRender = false;

    const isAdminCaller = this._isCurrentUserAdmin();
    const stateSource = this._chronicleState || readHydratedChronicleSnapshot(this._hass);
    const entries = collectPersonPrivacyEntriesForCaller(
      stateSource,
      this._hass,
      isAdminCaller
    );

    sectionEl.replaceChildren();
    if (entries.length === 0) {
      sectionEl.hidden = true;
      return;
    }

    const header = document.createElement("div");
    header.className = "person-privacy-header";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = "Banter & Roast Privacy";
    header.append(createIcon("mdi:account-heart-outline"), titleSpan);

    const hint = document.createElement("div");
    hint.className = "person-privacy-hint";
    hint.textContent = isAdminCaller
      ? "Set whether appliances may playfully roast household members, mention them only as friendly context, or ghost-quarantine them:"
      : "Choose whether appliances may include you in playful roast banter:";

    const listWrap = document.createElement("div");
    listWrap.className = "person-privacy-list";

    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "control-row person-privacy-row";
      row.dataset.scope = entry.is_self ? "user" : "card";
      row.dataset.adminOnly = entry.is_self ? "false" : "true";
      row.dataset.personEntityId = entry.entity_id;

      const ctrlId = `ctrl-privacy-${entry.entity_id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      const rowHeader = document.createElement("div");
      rowHeader.className = "control-header";

      const ident = document.createElement("div");
      ident.className = "person-privacy-ident";

      const avatarBox = document.createElement("span");
      avatarBox.className = "person-privacy-avatar";
      if (entry.avatar_image) {
        const img = document.createElement("img");
        img.className = "person-privacy-avatar-img";
        img.src = entry.avatar_image;
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("error", () => {
          avatarBox.replaceChildren(createIcon(entry.avatar));
        });
        avatarBox.appendChild(img);
      } else {
        avatarBox.appendChild(createIcon(entry.avatar));
      }

      const label = document.createElement("label");
      label.setAttribute("for", ctrlId);
      label.textContent = entry.name;
      ident.append(avatarBox, label);

      if (entry.is_self) {
        const youTag = document.createElement("span");
        youTag.className = "person-self-tag";
        youTag.textContent = "You";
        ident.appendChild(youTag);
      }

      rowHeader.appendChild(ident);

      const select = document.createElement("select");
      select.id = ctrlId;
      select.dataset.personPrivacyId = entry.entity_id;
      select.dataset.scope = entry.is_self ? "user" : "card";
      for (const opt of PERSON_PRIVACY_OPTIONS) {
        const optionEl = document.createElement("option");
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        select.appendChild(optionEl);
      }
      select.value = entry.tier;

      let prevVal = entry.tier;
      select.addEventListener("change", async () => {
        const nextTier = select.value;
        this._haptic("selection");
        const ok = await this._persistPersonPrivacyTier(entry.entity_id, nextTier);
        if (!ok) {
          select.value = prevVal;
          this._haptic("failure");
        } else {
          prevVal = nextTier;
        }
      });

      row.append(rowHeader, select);
      listWrap.appendChild(row);
    }

    sectionEl.append(header, hint, listWrap);
    sectionEl.hidden = false;
  }

  async _persistPersonPrivacyTier(entityId, tier) {
    if (!this._hass || typeof this._hass.callWS !== "function") {
      return false;
    }
    try {
      const res = await this._hass.callWS({
        type: `${DOMAIN}/mutate`,
        action: "update_person_privacy",
        payload: { entity_id: entityId, tier },
        op_id: `privacy_${entityId}_${Date.now()}`,
      });
      if (res && res.state && res.state.house) {
        this._chronicleState = res.state;
        writeHydratedChronicleSnapshot(this._hass, res.state);
        this.dispatchEvent(
          new CustomEvent("home-chronicle-privacy-updated", {
            detail: { state: res.state },
            bubbles: true,
            composed: true,
          })
        );
      }
      this._haptic("success");
      return true;
    } catch (_) {
      return false;
    }
  }

  _syncAdminLockVisibility() {
    if (!this._rendered || !this.shadowRoot) return;
    const isAdminVisible = this._isVisibleAdminUser();
    const isAdminCaller = this._isCurrentUserAdmin();
    const adminLockRow = this.shadowRoot.querySelector('[data-role="admin-lock-row"]');
    if (adminLockRow) {
      adminLockRow.hidden = !isAdminVisible;
    }
    const castCallout = this.shadowRoot.querySelector('[data-role="cast-studio-callout"]');
    if (castCallout) {
      const inLiveDrawer =
        this.dataset.role === "live-editor" || this.dataset.liveDrawer === "true";
      castCallout.hidden = !isAdminVisible || !inLiveDrawer;
    }
    const restrictToUserOnly = this._isRestrictedNonAdmin();
    const editorRoot = this.shadowRoot.querySelector('[data-role="editor-controls"]');
    for (const row of this.shadowRoot.querySelectorAll(".control-row")) {
      if (row.dataset.adminOnly === "true" && !isAdminCaller) {
        row.hidden = true;
      } else {
        row.hidden = restrictToUserOnly && row.dataset.scope !== "user";
      }
    }
    if (editorRoot) {
      const hasVisibleSchemaRow = Array.from(
        editorRoot.querySelectorAll(".control-row")
      ).some((r) => !r.hidden);
      editorRoot.style.display = hasVisibleSchemaRow ? "" : "none";
    }
    const privacySection = this.shadowRoot.querySelector(
      '[data-role="person-privacy-section"]'
    );
    if (privacySection) {
      const visiblePrivacyRows = Array.from(
        privacySection.querySelectorAll(".person-privacy-row")
      ).some((r) => !r.hidden);
      privacySection.hidden = !visiblePrivacyRows;
      privacySection.style.marginTop = restrictToUserOnly ? "0" : "";
    }
    const footer = this.shadowRoot.querySelector('[data-role="editor-footer"]');
    if (footer) {
      footer.hidden = restrictToUserOnly;
    }
  }

  _syncControlsFromConfig() {
    if (!this._rendered) return;

    const adminLockInput = this.shadowRoot.querySelector('[data-role="admin-lock"]');
    if (adminLockInput) {
      adminLockInput.checked = Boolean(this._config.admin_lock ?? DEFAULT_CONFIG.admin_lock);
    }
    this._syncAdminLockVisibility();

    for (const field of EDITOR_SCHEMA) {
      const control = this.shadowRoot.querySelector(`[data-key="${field.key}"]`);
      if (!control) continue;

      const val = this._config[field.key] ?? DEFAULT_CONFIG[field.key];
      if (field.type === "boolean") {
        control.checked = Boolean(val);
      } else {
        if (this.shadowRoot.activeElement !== control) {
          control.value = String(val ?? "");
        }
        if (field.type === "range") {
          control.dataset.lastStepVal = String(val ?? "");
        }
      }

      const badge = this.shadowRoot.querySelector(`[data-badge-for="${field.key}"]`);
      if (badge) {
        badge.textContent =
          field.type === "range" ? `${val}${field.unit || ""}` : String(val ?? "");
      }
    }
  }

  _updateField(key, value) {
    if (ADMIN_ONLY_KEYS.has(key) && !this._isCurrentUserAdmin()) {
      return;
    }
    if (this._isRestrictedNonAdmin() && !USER_SPECIFIC_KEYS.has(key)) {
      return;
    }
    const normalizedVal = ACCESS_POLICY_KEYS.includes(key)
      ? normalizeAccessPolicy(value, DEFAULT_CONFIG[key])
      : value;
    const nextConfig = {
      ...deepClone(this._config),
      [key]: normalizedVal,
      type: `custom:${CARD_TAG}`,
    };
    this._config = nextConfig;
    if (key === "admin_lock") {
      this._syncAdminLockVisibility();
    }
    this._emitConfigChanged(nextConfig);
  }

  _resetToDefaults() {
    if (this._isRestrictedNonAdmin()) {
      return;
    }
    const isAdmin = this._isCurrentUserAdmin();
    const preservedCardId = this._config?.card_id || generateUniqueCardId();
    const resetConfig = {
      ...deepClone(DEFAULT_CONFIG),
      type: `custom:${CARD_TAG}`,
      card_id: preservedCardId,
    };
    if (!isAdmin) {
      for (const adminKey of ADMIN_ONLY_KEYS) {
        if (Object.prototype.hasOwnProperty.call(this._config, adminKey)) {
          resetConfig[adminKey] = this._config[adminKey];
        }
      }
    }
    this._config = resetConfig;
    this._syncControlsFromConfig();
    this._emitConfigChanged(resetConfig, { resetToDefaults: true });
  }

  _emitConfigChanged(updatedConfig, meta = {}) {
    if (this.dataset.role !== "live-editor" && this.dataset.liveDrawer !== "true") {
      clearUserConfigOverride(this._hass, updatedConfig.card_id || "default");
      if (
        this._hass?.user?.is_admin === true &&
        typeof this._hass.callWS === "function"
      ) {
        const globalPayload = {
          reset_admin_lock_override: true,
          reset_access_policies_override: true,
          is_reset_to_defaults: Boolean(meta?.resetToDefaults),
          admin_lock: Boolean(updatedConfig.admin_lock),
        };
        for (const pKey of ACCESS_POLICY_KEYS) {
          globalPayload[pKey] = normalizeAccessPolicy(
            updatedConfig[pKey],
            DEFAULT_CONFIG[pKey]
          );
        }
        Promise.resolve(
          this._hass.callWS({
            type: `${DOMAIN}/mutate`,
            action: "update_global_settings",
            payload: globalPayload,
            op_id: `editor_lock_${Date.now()}`,
          })
        ).catch(() => {});
      }
    }

    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: {
          config: deepClone(updatedConfig),
          resetToDefaults: Boolean(meta?.resetToDefaults),
        },
        bubbles: true,
        composed: true,
      })
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Main Single-View Group Chat Card (`<home-chronicle>`)                      */
/* -------------------------------------------------------------------------- */

class HomeChronicleCard extends HTMLElement {
  static generateCardId() {
    return generateUniqueCardId();
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TAG);
  }

  static getStubConfig() {
    return {
      ...deepClone(DEFAULT_CONFIG),
      card_id: HomeChronicleCard.generateCardId(),
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = deepClone(DEFAULT_CONFIG);
    this._baseConfig = deepClone(DEFAULT_CONFIG);
    this._baseSig = "";
    this._localOverrideUpdatedAt = 0;
    this._hydratedUserDataKey = null;
    this._hydratingUserDataKey = null;
    this._hass = null;
    this._isPanel = false;
    this._editPreview = false;
    this._pickerPreviewMode = false;
    this._drawerOpen = false;
    this._domBuilt = false;
    this._hapticsBound = false;
    this._lastSelectionHaptic = 0;
    this._pendingHaptics = new Map();
    this._saveDebounceTimer = null;
    this._postLayoutTimer = null;
    this._wsUnsub = null;
    this._wsSubscribing = false;
    this._wsFetchedOnce = false;
    this._backendHydrated = false;
    this._wsHydrationSettled = false;
    this._chronicleState = null;
    this._statusBannerText = "";
    this._statusBannerTone = "info";
    this._statusBannerUndoLabel = "";
    this._statusBannerUndoFn = null;
    this._statusBannerTimer = null;
    this._localBannerDismissed = readLocalSetupBannerDismissed();
    this._setupSubmitting = false;
    this._promptBanterInFlight = false;
    this._setupDraftCast = [];
    this._editingCastIndex = -1;
    this._editingCastCustomAvatar = "";
    this._suggestModalCandidates = [];
    this._suggestModalChecked = new Set();
    this._waitingForHaSelectorDef = false;
    this._lastRenderedStateSig = "";
    this._lastChatHeadId = "";
    this._stickToTop = true;
    this._initialScrollDone = false;
    this._castExpanded = false;
    this._showHiddenMessages = false;
    this._pendingAdminLockValue = null;
    this._pendingAccessPolicies = null;
    this._explicitBasePolicyKeys = new Set();
    this._syncedBasePolicySig = "";
    this._pointerInteracting = false;
    this._pendingSubscribedRender = false;

    this._boundWindowResize = () => this._handleViewportEnvironmentChange();
    this._boundWindowPointerEnd = () => {
      if (!this._pointerInteracting) return;
      this._pointerInteracting = false;
      if (this._pendingSubscribedRender) {
        this._pendingSubscribedRender = false;
        if (this.isConnected && !this._pickerPreviewMode) {
          this._renderContent();
        }
      }
    };
    this._resolveAssetUrl = (relPath) => resolveAssetUrl(relPath, this._hass);
  }

  _isCurrentUserAdmin() {
    return Boolean(this._hass && this._hass.user && this._hass.user.is_admin === true);
  }

  _resolveEffectiveAccessPolicy(policyKey) {
    const fallback = DEFAULT_CONFIG[policyKey] || "off";
    const inEditDialog = this._editPreview || (this.isConnected && this._isInsideEditDialog());
    if (inEditDialog) {
      return normalizeAccessPolicy(this._baseConfig?.[policyKey], fallback);
    }
    const cardId = this._config?.card_id || "default";
    if (
      cardId !== "__forge_admin_lock_probe" &&
      this._pendingAccessPolicies &&
      typeof this._pendingAccessPolicies[policyKey] === "string"
    ) {
      return normalizeAccessPolicy(this._pendingAccessPolicies[policyKey], fallback);
    }
    const remoteGlobal = this._chronicleState?.global_settings;
    if (
      cardId !== "__forge_admin_lock_probe" &&
      this._backendHydrated &&
      remoteGlobal &&
      typeof remoteGlobal[policyKey] === "string"
    ) {
      return normalizeAccessPolicy(remoteGlobal[policyKey], fallback);
    }
    return normalizeAccessPolicy(this._config?.[policyKey], fallback);
  }

  _canCurrentUserAccess(policyKey) {
    const policy = this._resolveEffectiveAccessPolicy(policyKey);
    if (policy === "off") return false;
    const isAdmin = this._isCurrentUserAdmin();
    if (policy === "admins_only") return isAdmin;
    if (policy === "everyone") {
      const adminCtrlOnly = Boolean(
        this._chronicleState?.global_settings?.admin_control_only
      );
      return isAdmin || !adminCtrlOnly;
    }
    return false;
  }

  _isInsideHomeAssistantContext() {
    if (!this.isConnected) return false;
    let node = this;
    let hops = 0;
    while (node && hops < 40) {
      if (node.tagName === "HOME-ASSISTANT") return true;
      if (node.parentElement) {
        node = node.parentElement;
      } else {
        const root = node.getRootNode?.();
        node = root && root.host ? root.host : null;
      }
      hops += 1;
    }
    return false;
  }

  _canMountHaSelector() {
    if (typeof customElements === "undefined" || !this.isConnected) {
      return false;
    }
    const SelectorCtor = customElements.get("ha-selector");
    if (!SelectorCtor) {
      return false;
    }
    if (SelectorCtor.isForgeSandboxShim === true) {
      return true;
    }
    return typeof this._hass?.localize === "function" && this._isInsideHomeAssistantContext();
  }

  _teardownModalHaSelectors(scopeRoot = null) {
    const root = scopeRoot || this.shadowRoot;
    for (const slotEl of root?.querySelectorAll?.("[data-picker-slot-for]") || []) {
      if (slotEl._forgeFlushTimer) {
        clearTimeout(slotEl._forgeFlushTimer);
        slotEl._forgeFlushTimer = null;
      }
      const sel = slotEl.querySelector("ha-selector");
      if (sel) {
        sel.remove();
      }
      delete slotEl.dataset.pickerMode;
      delete slotEl.dataset.domainSig;
      delete slotEl.dataset.pendingHassSync;
    }
  }

  _resolveEffectiveAdminLock(cardId, inEditDialog = false) {
    if (inEditDialog) {
      return Boolean(this._baseConfig?.admin_lock ?? DEFAULT_CONFIG.admin_lock);
    }
    if (
      typeof this._pendingAdminLockValue === "boolean" &&
      cardId !== "__forge_admin_lock_probe"
    ) {
      return this._pendingAdminLockValue;
    }
    const remoteGlobal = this._chronicleState?.global_settings;
    if (
      cardId !== "__forge_admin_lock_probe" &&
      remoteGlobal &&
      remoteGlobal.admin_lock_overridden === true &&
      typeof remoteGlobal.admin_lock === "boolean"
    ) {
      return Boolean(remoteGlobal.admin_lock);
    }
    const lockEnv = readLocalAdminLockOverride(cardId, this._baseSig);
    if (lockEnv) {
      return Boolean(lockEnv.admin_lock);
    }
    return Boolean(this._baseConfig?.admin_lock ?? DEFAULT_CONFIG.admin_lock);
  }

  set isPanel(value) {
    const next = Boolean(value);
    if (this._isPanel !== next) {
      this._isPanel = next;
      if (this.isConnected && !this._pickerPreviewMode) {
        this._applyConfigToView();
      }
    }
  }

  get isPanel() {
    return this._isPanel;
  }

  set preview(value) {
    const next = Boolean(value);
    if (this._editPreview !== next) {
      this._editPreview = next;
      if (this.isConnected && !this._pickerPreviewMode) {
        this._handleViewportEnvironmentChange();
      }
    }
  }

  get preview() {
    return this._editPreview;
  }

  setConfig(config) {
    if (!config || typeof config !== "object") {
      throw new Error(`${CARD_TITLE}: Invalid configuration provided.`);
    }

    const explicitPolicies = new Set();
    for (const pKey of ACCESS_POLICY_KEYS) {
      if (
        Object.prototype.hasOwnProperty.call(config, pKey) &&
        config[pKey] !== undefined &&
        config[pKey] !== null
      ) {
        explicitPolicies.add(pKey);
      }
    }
    if (
      !explicitPolicies.has("cast_grid_access") &&
      Object.prototype.hasOwnProperty.call(config, "show_cast_bar") &&
      config.show_cast_bar === false
    ) {
      explicitPolicies.add("cast_grid_access");
    }
    this._explicitBasePolicyKeys = explicitPolicies;

    const clonedIncoming = stripUnknownConfigKeys(config);
    const resolvedCardId = config.card_id || this._config?.card_id || "default";

    this._baseConfig = {
      ...deepClone(DEFAULT_CONFIG),
      ...clonedIncoming,
      type: `custom:${CARD_TAG}`,
      card_id: resolvedCardId,
    };
    const nextBaseSig = computeConfigSignature(this._baseConfig);
    if (this._baseSig && this._baseSig !== nextBaseSig) {
      this._hydratedUserDataKey = null;
      this._syncedBasePolicySig = "";
    }
    this._baseSig = nextBaseSig;

    const inEditDialog = this._editPreview || (this.isConnected && this._isInsideEditDialog());
    const effectiveLock = this._resolveEffectiveAdminLock(resolvedCardId, inEditDialog);
    const localEnv = inEditDialog
      ? null
      : readLocalConfigOverride(resolvedCardId, this._baseSig);
    this._localOverrideUpdatedAt = localEnv ? localEnv.updated_at : 0;
    const isAdmin = inEditDialog || this._isCurrentUserAdmin();
    const safeOverride = sanitizeOverrideForCaller(
      localEnv?.config || {},
      effectiveLock,
      isAdmin
    );

    this._config = {
      ...deepClone(this._baseConfig),
      ...safeOverride,
      admin_lock:
        isAdmin && typeof safeOverride.admin_lock === "boolean"
          ? safeOverride.admin_lock
          : effectiveLock,
      type: `custom:${CARD_TAG}`,
      card_id: resolvedCardId,
    };
    for (const pKey of ACCESS_POLICY_KEYS) {
      this._config[pKey] = this._resolveEffectiveAccessPolicy(pKey);
    }

    if (!this._domBuilt) {
      this._buildShadowDOM();
    }

    if (this.isConnected) {
      this._pickerPreviewMode = this._isInsideCardPicker();
      this.dataset.pickerPreview = String(this._pickerPreviewMode);
      if (this._pickerPreviewMode) {
        this._applyPickerPreviewMode();
      } else {
        this._applyConfigToView();
        this._hydrateUserConfigFromHass();
        this._ensureBackendSubscription();
      }
    }

    const liveEditor = this.shadowRoot.querySelector('[data-role="live-editor"]');
    if (liveEditor && typeof liveEditor.setConfig === "function") {
      liveEditor.setConfig(this._config);
    }
  }

  _resolveLiveCastMembers(setup) {
    const rawList = Array.isArray(setup?.cast_members) ? setup.cast_members : [];
    const states = this._hass?.states;
    if (!states || typeof states !== "object") {
      return rawList;
    }
    const hasAnyHassStates = Object.keys(states).length > 0;
    return rawList.map((member) => {
      if (!member || !member.entity_id) {
        return member;
      }
      const eid = String(member.entity_id);
      const st = states[eid];
      if (!st && !hasAnyHassStates) {
        return member;
      }
      const overlay = deriveLiveEntityCastOverlay(
        eid,
        st || null,
        member.live_status,
        member.is_active
      );
      const customAvatar = String(member.custom_avatar || "").trim();
      const liveAssignedIcon = st
        ? resolveAssignedEntityIcon(eid, st, member.assigned_icon)
        : String(member.assigned_icon || member.avatar || "mdi:eye-outline");
      const resolvedAvatar = customAvatar.startsWith("mdi:")
        ? customAvatar
        : liveAssignedIcon;
      return {
        ...member,
        avatar: resolvedAvatar,
        assigned_icon: liveAssignedIcon,
        live_status: overlay.live_status,
        is_active: overlay.is_active,
      };
    });
  }

  _getWatchedEntityIds() {
    const baseIds = [
      `sensor.${DOMAIN}_llm_budget_remaining`,
      `select.${DOMAIN}_narrator_persona`,
      `switch.${DOMAIN}_notifications_enabled`,
    ];
    const castList = Array.isArray(this._chronicleState?.setup?.cast_members)
      ? this._chronicleState.setup.cast_members
      : [];
    const trackedMap = this._chronicleState?.setup?.tracked_entities;
    const privacyList = Array.isArray(this._chronicleState?.person_privacy_entries)
      ? this._chronicleState.person_privacy_entries
      : [];
    const chatList = Array.isArray(this._chronicleState?.group_chat)
      ? this._chronicleState.group_chat
      : [];
    const seen = new Set(baseIds);
    const addId = (raw) => {
      const eid = String(raw || "").trim();
      if (eid && !seen.has(eid)) {
        seen.add(eid);
        baseIds.push(eid);
      }
    };
    for (const item of castList) {
      addId(item?.entity_id);
    }
    if (trackedMap && typeof trackedMap === "object") {
      for (const rawKey of Object.keys(trackedMap)) {
        addId(rawKey);
      }
    }
    for (const p of privacyList) {
      addId(p?.entity_id);
    }
    for (const msg of chatList) {
      if (msg?.sender_type === "person" && msg?.sender_entity) {
        addId(msg.sender_entity);
      }
    }
    return baseIds;
  }

  set hass(hass) {
    const prevHass = this._hass;
    this._hass = hass;
    const liveEditor = this.shadowRoot?.querySelector('[data-role="live-editor"]');
    if (liveEditor) {
      liveEditor.hass = hass;
    }
    if (!this.isConnected || this._pickerPreviewMode) {
      return;
    }

    const setupDlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    if (setupDlg && setupDlg.open) {
      this._syncSetupEntityPickerHass();
    }
    const castMemberDlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    if (castMemberDlg && castMemberDlg.open) {
      this._syncCastMemberIconPickerHass();
    }

    const watchedIds = this._getWatchedEntityIds();
    const watchedChanged = watchedIds.some(
      (entityId) => prevHass?.states?.[entityId] !== hass?.states?.[entityId]
    );
    if (watchedChanged) {
      if (!this._backendHydrated) {
        this._renderContent();
      } else {
        const nextSig = this._computeVisibleRenderSignature(
          this._resolveEffectiveState()
        );
        if (nextSig !== this._lastRenderedStateSig) {
          if (this._pointerInteracting) {
            this._pendingSubscribedRender = true;
          } else {
            this._renderContent();
          }
        }
      }
    }

    const userIdChanged = Boolean(prevHass && prevHass.user?.id !== hass?.user?.id);
    const userOrRoleChanged =
      !prevHass ||
      userIdChanged ||
      prevHass.user?.is_admin !== hass?.user?.is_admin;
    if (userOrRoleChanged) {
      if (userIdChanged) {
        const cachedForUser = readHydratedChronicleSnapshot(hass);
        this._chronicleState = cachedForUser ? deepClone(cachedForUser) : null;
        this._backendHydrated = Boolean(this._chronicleState);
        this._wsHydrationSettled = Boolean(this._chronicleState);
      }
      const inEditDialog = this._editPreview || this._isInsideEditDialog();
      const cardId = this._config?.card_id || "default";
      const effectiveLock = this._resolveEffectiveAdminLock(cardId, inEditDialog);
      if (!inEditDialog && effectiveLock && !this._isCurrentUserAdmin()) {
        const localEnv = readLocalConfigOverride(cardId, this._baseSig);
        const safeOverride = sanitizeOverrideForCaller(localEnv?.config || {}, true, false);
        this._config = {
          ...deepClone(this._baseConfig),
          ...safeOverride,
          admin_lock: true,
          type: `custom:${CARD_TAG}`,
          card_id: cardId,
        };
        for (const pKey of ACCESS_POLICY_KEYS) {
          this._config[pKey] = this._resolveEffectiveAccessPolicy(pKey);
        }
        this._applyConfigToView();
      } else {
        this._syncAdminLockUi();
        this._renderContent();
      }
      this._hydrateUserConfigFromHass();
      this._teardownBackendSubscription();
    }

    this._ensureBackendSubscription();

    if (this._domBuilt && String(this._isFullHeightActive()) !== this.dataset.fullscreen) {
      this._handleViewportEnvironmentChange();
    }
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return Math.max(1, Math.round(this._getCardHeight() / 50));
  }

  getGridOptions() {
    return {
      columns: 12,
      min_columns: 6,
      rows: 8,
      min_rows: 5,
    };
  }

  connectedCallback() {
    if (!this._domBuilt) {
      this._buildShadowDOM();
    }

    this._pickerPreviewMode = this._isInsideCardPicker();
    this.dataset.pickerPreview = String(this._pickerPreviewMode);

    if (this._pickerPreviewMode) {
      this._applyPickerPreviewMode();
      return;
    }

    this._localBannerDismissed =
      this._localBannerDismissed || readLocalSetupBannerDismissed();

    const cachedSnapshot = readHydratedChronicleSnapshot(this._hass);
    if (
      !this._backendHydrated &&
      cachedSnapshot &&
      !this._editPreview &&
      !this._isInsideEditDialog()
    ) {
      this._chronicleState = deepClone(cachedSnapshot);
      this._backendHydrated = true;
      this._wsHydrationSettled = true;
    }

    if (typeof customElements !== "undefined" && !customElements.get("ha-selector")) {
      ensureHaSelectorLoaded().then((loaded) => {
        if (!loaded || !this.isConnected) return;
        const setupDlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
        if (setupDlg?.open) {
          this._mountSetupEntityPicker();
        }
        const castMemberDlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
        if (castMemberDlg?.open) {
          this._mountCastMemberIconPicker();
        }
      });
      if (!this._waitingForHaSelectorDef && typeof customElements.whenDefined === "function") {
        this._waitingForHaSelectorDef = true;
        customElements.whenDefined("ha-selector").then(() => {
          if (!this.isConnected) return;
          const setupDlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
          if (setupDlg?.open) {
            this._mountSetupEntityPicker();
          }
          const castMemberDlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
          if (castMemberDlg?.open) {
            this._mountCastMemberIconPicker();
          }
        });
      }
    }

    if ((this._editPreview || this._isInsideEditDialog()) && this._baseConfig) {
      this._localOverrideUpdatedAt = 0;
      this._config = deepClone(this._baseConfig);
    }

    this._applyConfigToView();
    this._hydrateUserConfigFromHass();
    this._ensureBackendSubscription();

    if (typeof window !== "undefined") {
      window.addEventListener("resize", this._boundWindowResize, { passive: true });
      window.addEventListener("pointerup", this._boundWindowPointerEnd, { passive: true });
      window.addEventListener("pointercancel", this._boundWindowPointerEnd, { passive: true });
      window.requestAnimationFrame(() => {
        if (this.isConnected && !this._pickerPreviewMode) {
          this._handleViewportEnvironmentChange();
        }
      });
      this._postLayoutTimer = setTimeout(() => {
        this._postLayoutTimer = null;
        if (this.isConnected && !this._pickerPreviewMode) {
          this._handleViewportEnvironmentChange();
        }
      }, 150);
    }
  }

  disconnectedCallback() {
    this._pendingHaptics.clear();
    this._pointerInteracting = false;
    this._pendingSubscribedRender = false;
    this._statusBannerUndoFn = null;
    this._statusBannerUndoLabel = "";
    this._teardownBackendSubscription();
    this._teardownModalHaSelectors();
    for (const dlg of this.shadowRoot?.querySelectorAll("dialog[open]") || []) {
      try {
        dlg.close();
      } catch (_) {}
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", this._boundWindowResize);
      window.removeEventListener("pointerup", this._boundWindowPointerEnd);
      window.removeEventListener("pointercancel", this._boundWindowPointerEnd);
    }
    if (this._postLayoutTimer) {
      clearTimeout(this._postLayoutTimer);
      this._postLayoutTimer = null;
    }
    if (this._statusBannerTimer) {
      clearTimeout(this._statusBannerTimer);
      this._statusBannerTimer = null;
    }
    if (this._saveDebounceTimer) {
      clearTimeout(this._saveDebounceTimer);
      this._saveDebounceTimer = null;
      this._persistUserConfigOverride();
    }
  }

  /* -------------------- Backend WebSocket Synchronization ------------------ */

  _applyRemoteGlobalAdminLock() {
    const inEditDialog = this._editPreview || this._isInsideEditDialog();
    const cardId = this._config?.card_id || "default";
    if (inEditDialog || cardId === "__forge_admin_lock_probe") {
      return;
    }
    const remoteGlobal = this._chronicleState?.global_settings;
    if (!remoteGlobal || typeof remoteGlobal !== "object") {
      return;
    }
    const isAdmin = this._isCurrentUserAdmin();
    let changedUi = false;

    if (
      typeof this._pendingAdminLockValue !== "boolean" &&
      remoteGlobal.admin_lock_overridden === true &&
      typeof remoteGlobal.admin_lock === "boolean"
    ) {
      const nextLock = Boolean(remoteGlobal.admin_lock);
      if (Boolean(this._config?.admin_lock) !== nextLock) {
        if (nextLock && !isAdmin) {
          const localEnv = readLocalConfigOverride(cardId, this._baseSig);
          const safeOverride = sanitizeOverrideForCaller(localEnv?.config || {}, true, false);
          this._config = {
            ...deepClone(this._baseConfig || DEFAULT_CONFIG),
            ...safeOverride,
            admin_lock: true,
            type: `custom:${CARD_TAG}`,
            card_id: cardId,
          };
        } else {
          this._config = {
            ...deepClone(this._config),
            admin_lock: nextLock,
          };
        }
        changedUi = true;
      }
    }

    if (!this._pendingAccessPolicies) {
      if (
        !remoteGlobal.access_policies_overridden &&
        !remoteGlobal.access_policies_configured &&
        isAdmin &&
        cardId !== "__forge_admin_lock_probe" &&
        this._explicitBasePolicyKeys &&
        this._explicitBasePolicyKeys.size > 0 &&
        this._hass &&
        typeof this._hass.callWS === "function"
      ) {
        const desiredBase = {};
        let baseDiffersFromBackend = false;
        for (const pKey of this._explicitBasePolicyKeys) {
          const desiredVal = normalizeAccessPolicy(
            this._baseConfig?.[pKey],
            DEFAULT_CONFIG[pKey]
          );
          desiredBase[pKey] = desiredVal;
          const remoteVal = normalizeAccessPolicy(remoteGlobal[pKey], DEFAULT_CONFIG[pKey]);
          if (desiredVal !== remoteVal) {
            baseDiffersFromBackend = true;
          }
        }
        const desiredSig = JSON.stringify(desiredBase);
        if (baseDiffersFromBackend && this._syncedBasePolicySig !== desiredSig) {
          this._syncedBasePolicySig = desiredSig;
          this._pendingAccessPolicies = { ...desiredBase };
          Promise.resolve(
            this._hass.callWS({
              type: `${DOMAIN}/mutate`,
              action: "update_global_settings",
              payload: {
                from_base_config: true,
                ...desiredBase,
              },
              op_id: `base_policies_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            })
          )
            .then((res) => {
              this._pendingAccessPolicies = null;
              if (res && res.state && res.state.house) {
                this._handleIncomingBackendState(res.state);
              }
            })
            .catch(() => {
              this._pendingAccessPolicies = null;
            });
        }
      }

      for (const pKey of ACCESS_POLICY_KEYS) {
        const effectiveVal = this._resolveEffectiveAccessPolicy(pKey);
        if (this._config[pKey] !== effectiveVal) {
          this._config = {
            ...deepClone(this._config),
            [pKey]: effectiveVal,
          };
          changedUi = true;
        }
      }
    }

    if (changedUi) {
      this._lastRenderedStateSig = "";
      this._syncAdminLockUi();
    }
  }

  _computeVisibleRenderSignature(state) {
    const house = state?.house || {};
    const setup = state?.setup || {};
    const budget = state?.budget || {};
    const rawChat = Array.isArray(state?.group_chat) ? state.group_chat : [];
    const rawDismissed = Array.isArray(state?.dismissed_chat) ? state.dismissed_chat : [];
    const privacyEntries = Array.isArray(state?.person_privacy_entries)
      ? state.person_privacy_entries
      : [];
    const hideRoasts = Boolean(this._config?.hide_roasts);
    const maxChat = Math.max(10, Math.min(50, Number(this._config?.max_chat_messages) || 30));
    const visibleChat = rawChat
      .filter((m) => m && !m.dismissed && (!hideRoasts || !m.is_roast))
      .slice(-maxChat);
    const liveCast = this._resolveLiveCastMembers(setup);
    const activeCount = liveCast.filter((c) => c && c.is_active).length;

    return JSON.stringify({
      hydrated: Boolean(this._backendHydrated || this._wsHydrationSettled),
      banner: `${this._statusBannerTone}:${this._statusBannerText}:${this._statusBannerUndoLabel}`,
      dismissed: Boolean(this._localBannerDismissed || setup.setup_banner_dismissed),
      isAdmin: this._isCurrentUserAdmin(),
      hideGear: this._shouldHideGearForCaller(),
      promptBusy: Boolean(this._promptBanterInFlight),
      castExp: Boolean(this._castExpanded),
      showHid: Boolean(this._showHiddenMessages),
      canUndoClr: Boolean(state?.can_undo_clear),
      policies: ACCESS_POLICY_KEYS.map((k) => this._resolveEffectiveAccessPolicy(k)).join(","),
      cfgSig: computeConfigSignature(this._config),
      rev: Number(state?.revision) || 0,
      house: {
        n: house.name,
        m: house.operating_mode,
        a: house.conversation_agent_id,
        p: house.narrator_persona,
        tc: house.tracked_count,
        cc: liveCast.length,
        ac: activeCount,
      },
      pacing: [
        setup.daily_llm_cap,
        setup.global_banter_cooldown_min,
        setup.per_entity_cooldown_min,
        setup.batch_window_sec,
        setup.llm_timeout_sec,
      ],
      privacy: privacyEntries.map((p) => {
        const st = p?.entity_id ? this._hass?.states?.[p.entity_id] : null;
        return `${p?.entity_id}:${p?.tier}:${st?.attributes?.entity_picture || p?.entity_picture || p?.avatar_image || ""}`;
      }),
      budget: {
        r: budget.remaining,
        c: budget.daily_cap,
      },
      cast: liveCast.map(
        (c) => `${c.entity_id}:${c.name}:${c.role}:${c.avatar}:${c.state}:${c.live_status}:${c.is_active}`
      ),
      chat: visibleChat.map((m) => {
        const pPic =
          m.sender_type === "person" && m.sender_entity
            ? this._hass?.states?.[m.sender_entity]?.attributes?.entity_picture || ""
            : "";
        return `${m.id}:${m.message}:${m.trigger_context || ""}:${pPic}`;
      }),
      hidChat: rawDismissed.map((m) => `${m.id}:${m.message}`),
    });
  }

  _handleIncomingBackendState(snapshot, { forceRender = false } = {}) {
    if (!snapshot || typeof snapshot !== "object" || !snapshot.house) {
      return;
    }
    const currentRev = this._backendHydrated
      ? Number(this._chronicleState?.revision) || 0
      : 0;
    const incomingRev = Number(snapshot.revision) || 0;
    if (
      !forceRender &&
      this._backendHydrated &&
      currentRev > 0 &&
      incomingRev > 0 &&
      incomingRev < currentRev
    ) {
      return;
    }
    this._backendHydrated = true;
    this._wsHydrationSettled = true;
    this._chronicleState = snapshot;
    writeHydratedChronicleSnapshot(this._hass, snapshot);
    if (snapshot?.setup?.setup_banner_dismissed === true) {
      this._localBannerDismissed = true;
      writeLocalSetupBannerDismissed(true);
    }
    this._applyRemoteGlobalAdminLock();
    const liveEditor = this.shadowRoot?.querySelector('[data-role="live-editor"]');
    if (liveEditor) {
      liveEditor.chronicleState = snapshot;
    }
    this._syncAdminLockUi();
    if (!this.isConnected || this._pickerPreviewMode) {
      return;
    }
    const nextSig = this._computeVisibleRenderSignature(snapshot);
    if (!forceRender && this._lastRenderedStateSig && nextSig === this._lastRenderedStateSig) {
      return;
    }
    if (!forceRender && this._pointerInteracting) {
      this._pendingSubscribedRender = true;
      return;
    }
    this._renderContent();
  }

  _teardownBackendSubscription() {
    if (this._wsUnsub) {
      const fn = this._wsUnsub;
      this._wsUnsub = null;
      Promise.resolve()
        .then(() => fn())
        .catch(() => {});
    }
    this._wsSubscribing = false;
    this._wsFetchedOnce = false;
  }

  _ensureBackendSubscription() {
    if (
      !this.isConnected ||
      this._pickerPreviewMode ||
      !this._hass ||
      typeof this._hass.callWS !== "function"
    ) {
      return;
    }

    const requestedUserKey = getHydratedSnapshotUserKey(this._hass);

    if (!this._wsFetchedOnce) {
      this._wsFetchedOnce = true;
      Promise.resolve(
        this._hass.callWS({
          type: `${DOMAIN}/get_state`,
          include_roasts: true,
        })
      )
        .then((snapshot) => {
          if (getHydratedSnapshotUserKey(this._hass) !== requestedUserKey) {
            return;
          }
          this._handleIncomingBackendState(snapshot);
        })
        .catch(() => {
          if (getHydratedSnapshotUserKey(this._hass) !== requestedUserKey) {
            return;
          }
          this._wsHydrationSettled = true;
          if (this.isConnected && !this._pickerPreviewMode) {
            this._renderContent();
          }
        });
    }

    if (
      !this._wsUnsub &&
      !this._wsSubscribing &&
      this._hass.connection &&
      typeof this._hass.connection.subscribeMessage === "function"
    ) {
      this._wsSubscribing = true;
      Promise.resolve(
        this._hass.connection.subscribeMessage(
          (eventState) => {
            if (getHydratedSnapshotUserKey(this._hass) !== requestedUserKey) {
              return;
            }
            this._handleIncomingBackendState(eventState);
          },
          {
            type: `${DOMAIN}/subscribe`,
            include_roasts: true,
          }
        )
      )
        .then((unsub) => {
          this._wsSubscribing = false;
          if (typeof unsub === "function") {
            if (this.isConnected && !this._pickerPreviewMode) {
              this._wsUnsub = unsub;
            } else {
              Promise.resolve(unsub()).catch(() => {});
            }
          }
        })
        .catch(() => {
          this._wsSubscribing = false;
        });
    }
  }

  _discoverClientConversationAgents() {
    const out = [];
    const states = this._hass?.states || {};
    for (const [entId, st] of Object.entries(states)) {
      if (!entId.startsWith("conversation.")) continue;
      const fn = String(st?.attributes?.friendly_name || entId).trim();
      const isBuiltin = entId === "conversation.home_assistant";
      out.push({
        id: entId,
        name: fn,
        kind: isBuiltin ? "built_in" : "llm",
        hint: isBuiltin
          ? "Built-in HA Intent Pipeline (Requires LLM Agent for Banter)"
          : "Local / Cloud LLM Conversation Agent",
      });
    }
    if (out.length === 0) {
      out.push({
        id: "conversation.home_assistant",
        name: "Home Assistant Assist (Built-in Intent Pipeline)",
        kind: "built_in",
        hint: "Built-in HA Intent Pipeline (Requires LLM Agent for Banter)",
      });
    }
    return out;
  }

  _resolveEffectiveState() {
    if (this._chronicleState && typeof this._chronicleState === "object") {
      return this._chronicleState;
    }

    const budgetSensor = this._hass?.states?.[`sensor.${DOMAIN}_llm_budget_remaining`];
    const personaSelect = this._hass?.states?.[`select.${DOMAIN}_narrator_persona`];
    if (budgetSensor || personaSelect) {
      const base = deepClone(FALLBACK_DEMO_STATE);
      base.setup.available_agents = this._discoverClientConversationAgents();
      if (personaSelect && personaSelect.state) {
        base.house.narrator_persona = String(personaSelect.state);
        base.setup.narrator_persona = String(personaSelect.state);
      }
      if (budgetSensor) {
        const attrs = budgetSensor.attributes || {};
        base.house.operating_mode = String(attrs.operating_mode || "lite");
        base.setup.operating_mode = base.house.operating_mode;
        base.budget.remaining = Number(budgetSensor.state) || 0;
        base.budget.daily_cap =
          Number(attrs.configured_daily_cap || attrs.daily_cap) || 40;
        base.budget.llm_calls_used = Number(attrs.calls_used) || 0;
        base.setup.daily_llm_cap = base.budget.daily_cap;
        if (Number.isFinite(Number(attrs.global_banter_cooldown_min))) {
          base.setup.global_banter_cooldown_min = Number(attrs.global_banter_cooldown_min);
        }
        if (Number.isFinite(Number(attrs.per_entity_cooldown_min))) {
          base.setup.per_entity_cooldown_min = Number(attrs.per_entity_cooldown_min);
        }
        if (Number.isFinite(Number(attrs.batch_window_sec))) {
          base.setup.batch_window_sec = Number(attrs.batch_window_sec);
        }
        if (Number.isFinite(Number(attrs.llm_timeout_sec))) {
          base.setup.llm_timeout_sec = Number(attrs.llm_timeout_sec);
        }
      }
      return base;
    }

    return FALLBACK_DEMO_STATE;
  }

  async _invokeBackendAction(action, payload = {}, pendingHapticKey = null) {
    if (!this._hass || typeof this._hass.callWS !== "function") {
      this._haptic("failure");
      return null;
    }
    if (pendingHapticKey) {
      this._expectHapticConfirmation(pendingHapticKey);
    }
    try {
      const res = await this._hass.callWS({
        type: `${DOMAIN}/mutate`,
        action,
        payload,
        op_id: `${action}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      });
      if (res && res.state && res.state.house) {
        this._handleIncomingBackendState(res.state, { forceRender: true });
      }
      if (pendingHapticKey) {
        this._confirmPendingHaptic(pendingHapticKey, "success");
      }
      return res;
    } catch (err) {
      if (pendingHapticKey) {
        this._pendingHaptics.delete(pendingHapticKey);
      }
      this._haptic("failure");
      this._showTransientBanner(String(err?.message || "Action unavailable"), "warn");
      return null;
    }
  }

  _clearTransientBanner() {
    if (this._statusBannerTimer) {
      clearTimeout(this._statusBannerTimer);
      this._statusBannerTimer = null;
    }
    this._statusBannerText = "";
    this._statusBannerUndoLabel = "";
    this._statusBannerUndoFn = null;
  }

  _showTransientBanner(
    text,
    tone = "info",
    { undoLabel = "", onUndo = null, durationMs = 0 } = {}
  ) {
    this._statusBannerText = String(text || "");
    this._statusBannerTone = tone;
    this._statusBannerUndoLabel = typeof onUndo === "function" ? String(undoLabel || "Undo") : "";
    this._statusBannerUndoFn = typeof onUndo === "function" ? onUndo : null;
    if (this._statusBannerTimer) {
      clearTimeout(this._statusBannerTimer);
      this._statusBannerTimer = null;
    }
    this._renderContent();
    const resolvedDuration =
      Number(durationMs) > 0
        ? Number(durationMs)
        : typeof onUndo === "function"
          ? 10000
          : 3800;
    const scheduleDismiss = (waitMs) => {
      this._statusBannerTimer = setTimeout(() => {
        this._statusBannerTimer = null;
        if (!this.isConnected || this._pickerPreviewMode) {
          this._statusBannerText = "";
          this._statusBannerUndoLabel = "";
          this._statusBannerUndoFn = null;
          return;
        }
        const bannerEl = this.shadowRoot?.querySelector('[data-role="status-banner"]');
        if (
          bannerEl &&
          typeof bannerEl.matches === "function" &&
          (bannerEl.matches(":focus-within") || bannerEl.matches(":hover"))
        ) {
          scheduleDismiss(1800);
          return;
        }
        this._statusBannerText = "";
        this._statusBannerUndoLabel = "";
        this._statusBannerUndoFn = null;
        this._renderContent();
      }, waitMs);
    };
    scheduleDismiss(resolvedDuration);
  }

  /* -------------- Card Picker, Panel & Google Cast Helpers ----------------- */

  _getCardHeight() {
    const raw = Number(this._config.card_height ?? DEFAULT_CONFIG.card_height);
    if (!Number.isFinite(raw)) return DEFAULT_CONFIG.card_height;
    return Math.min(860, Math.max(320, raw));
  }

  _isInsideCardPicker() {
    let node = this;
    while (node) {
      const tag = node.tagName ? node.tagName.toUpperCase() : "";
      if (tag === "HUI-CARD-PICKER" || tag.endsWith("-CARD-PICKER")) {
        return true;
      }
      const root = typeof node.getRootNode === "function" ? node.getRootNode() : null;
      if (node.parentElement) {
        node = node.parentElement;
      } else if (root && root !== document && root.host) {
        node = root.host;
      } else {
        node = null;
      }
    }
    return false;
  }

  _isInsideEditDialog() {
    let node = this;
    while (node) {
      const tag = node.tagName ? node.tagName.toUpperCase() : "";
      if (tag === "HUI-DIALOG-EDIT-CARD" || tag === "HA-DIALOG" || tag === "HUI-CARD-PREVIEW") {
        return true;
      }
      const root = typeof node.getRootNode === "function" ? node.getRootNode() : null;
      if (node.parentElement) {
        node = node.parentElement;
      } else if (root && root !== document && root.host) {
        node = root.host;
      } else {
        node = null;
      }
    }
    return false;
  }

  _isFullHeightActive() {
    if (this._pickerPreviewMode || this._editPreview || this._isInsideEditDialog()) {
      return false;
    }

    const mode = this._config.height_mode || "auto";
    if (mode === "fullscreen") return true;
    if (mode === "fixed") return false;

    if (this._isPanel || this.hasAttribute("ispanel")) {
      return true;
    }

    let node = this;
    while (node) {
      if (node !== this && node.isPanel === true) {
        return true;
      }
      const tag = node.tagName ? node.tagName.toUpperCase() : "";
      if (tag === "HUI-PANEL-VIEW" || tag === "HC-LOVELACE" || tag === "HC-MAIN") {
        return true;
      }
      const root = typeof node.getRootNode === "function" ? node.getRootNode() : null;
      if (node.parentElement) {
        node = node.parentElement;
      } else if (root && root !== document && root.host) {
        node = root.host;
      } else {
        node = null;
      }
    }

    if (typeof document !== "undefined" && document.querySelector?.("hc-main, hc-lovelace")) {
      return true;
    }

    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    if (ua.includes("CrKey") || ua.includes("Fuchsia")) {
      return true;
    }

    return false;
  }

  _applyFullscreenHeight(viewport) {
    const fullHeight = this._isFullHeightActive();
    this.dataset.fullscreen = String(fullHeight);
    if (!viewport) return;

    if (!fullHeight) {
      viewport.style.height = `${this._getCardHeight()}px`;
      return;
    }

    const activeOverlayFocus = this.shadowRoot?.querySelector(
      '.settings-drawer[data-open="true"]:focus-within, dialog[open]:focus-within'
    );
    if (activeOverlayFocus && viewport.style.height) {
      return;
    }

    viewport.style.height = "";

    if (this.isConnected && typeof window !== "undefined" && window.innerHeight > 0) {
      const hostRect = this.getBoundingClientRect();
      const pageTop = hostRect.top + (window.scrollY || 0);
      if (hostRect.width > 0 && pageTop >= 0 && pageTop <= 160) {
        const exactH = Math.max(240, Math.floor(window.innerHeight - pageTop));
        viewport.style.height = `${exactH}px`;
      }
    }
  }

  _applyPickerPreviewMode() {
    if (!this._domBuilt) return;
    this.dataset.fullscreen = "false";
    const viewport = this.shadowRoot.querySelector('[data-role="viewport"]');
    if (viewport) {
      viewport.style.height = "180px";
    }
    const pickerTitle = this.shadowRoot.querySelector('[data-role="picker-title"]');
    if (pickerTitle) {
      pickerTitle.textContent = this._config.title || CARD_TITLE;
    }
  }

  _handleViewportEnvironmentChange() {
    if (!this._domBuilt || this._pickerPreviewMode) return;
    const viewport = this.shadowRoot?.querySelector('[data-role="viewport"]');
    this._applyFullscreenHeight(viewport);
  }

  /* ------------------ Companion App Haptics (`window` event) --------------- */

  _initHaptics() {
    if (this._hapticsBound || !this.shadowRoot) return;
    this._hapticsBound = true;
    this.shadowRoot.addEventListener(
      "click",
      (e) => {
        if (e.__forgeHapticHandled) return;
        const el = e.composedPath().find((n) => n?.dataset?.haptic);
        if (!el || isHapticTargetDisabled(el)) return;
        e.__forgeHapticHandled = true;
        this._haptic(el.dataset.haptic);
      },
      { capture: true }
    );
  }

  _haptic(type = "light") {
    if (this._config?.haptics === false) return;
    if (this._pickerPreviewMode) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!VALID_HAPTIC_TYPES.has(type)) return;
    if (type === "selection") {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - (this._lastSelectionHaptic || 0) < HAPTIC_SELECTION_THROTTLE_MS) return;
      this._lastSelectionHaptic = now;
    }
    dispatchCompanionHaptic(type);
  }

  _expectHapticConfirmation(actionKey = "default", ttlMs = HAPTIC_PENDING_DEFAULT_TTL_MS) {
    if (!actionKey || this._config?.haptics === false) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    this._pendingHaptics.set(
      actionKey,
      now + Math.max(250, Number(ttlMs) || HAPTIC_PENDING_DEFAULT_TTL_MS)
    );
  }

  _confirmPendingHaptic(actionKey = "default", type = "success") {
    const expiresAt = this._pendingHaptics.get(actionKey);
    if (!expiresAt) return false;
    this._pendingHaptics.delete(actionKey);
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now <= expiresAt) {
      this._haptic(type);
      return true;
    }
    return false;
  }

  /* -------------- Top-Layer Household Cast & AI Setup `<dialog>` ----------- */

  _openModalDialog(dialogEl) {
    if (!dialogEl || dialogEl.open) return;
    if (typeof dialogEl.showModal === "function") {
      dialogEl.showModal();
    } else {
      dialogEl.setAttribute("open", "");
    }
  }

  _openSetupModal() {
    if (!this._isCurrentUserAdmin()) {
      this._haptic("warning");
      this._showTransientBanner("Only Home Assistant Admins can configure the household cast & AI.", "warn");
      return;
    }
    const dlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    if (!dlg) return;
    this._populateSetupModal(dlg);
    this._openModalDialog(dlg);
  }

  _computeAllEntitiesPickerSig() {
    const lang = this._hass?.locale?.language || "";
    const states = this._hass?.states;
    if (!states) return `empty:${lang}`;
    const keys = Object.keys(states).sort();
    return `${lang}:${keys.length}:${keys[0] || ""}:${keys[keys.length - 1] || ""}`;
  }

  _isPickerSlotBusy(slotEl) {
    if (!slotEl) return false;
    if (Date.now() - (slotEl._forgePointerTs || 0) < 650) return true;
    if (typeof slotEl.matches === "function" && slotEl.matches(":focus-within")) return true;
    const active = this.shadowRoot?.activeElement;
    return Boolean(active && slotEl.contains(active));
  }

  _buildCastEntitySelectorDescriptor() {
    const excluded = new Set([
      `sensor.${DOMAIN}_llm_budget_remaining`,
      `event.${DOMAIN}_lore_triggered`,
      `select.${DOMAIN}_narrator_persona`,
      `switch.${DOMAIN}_notifications_enabled`,
    ]);
    const states = this._hass?.states;
    if (states && typeof states === "object") {
      for (const eid of Object.keys(states)) {
        if (isDisallowedCastEntity(eid)) {
          excluded.add(eid);
        }
      }
    }
    return {
      entity: {
        exclude_entities: Array.from(excluded).sort(),
      },
    };
  }

  _syncSetupEntityPickerHass() {
    const slotEl = this.shadowRoot?.querySelector('[data-picker-slot-for="cast_add_entity"]');
    if (!slotEl) return;
    if (this._canMountHaSelector() && slotEl.dataset.pickerMode !== "ha-selector") {
      if (!this._isPickerSlotBusy(slotEl)) {
        this._mountSetupEntityPicker();
      } else {
        slotEl.dataset.pendingHassSync = "true";
      }
      return;
    }
    const nextSig = this._computeAllEntitiesPickerSig();
    if (slotEl.dataset.domainSig === nextSig) return;
    if (this._isPickerSlotBusy(slotEl)) {
      slotEl.dataset.pendingHassSync = "true";
      return;
    }
    slotEl.dataset.domainSig = nextSig;
    const sel = slotEl.querySelector("ha-selector");
    if (sel) {
      sel.hass = this._hass;
      sel.selector = this._buildCastEntitySelectorDescriptor();
    } else {
      const fb = slotEl.querySelector("select");
      if (fb) {
        this._populateFallbackCastSelect(fb);
      }
    }
  }

  _populateFallbackCastSelect(selectEl) {
    if (!selectEl) return;
    const prev = selectEl.value;
    selectEl.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a Home Assistant entity to add…";
    selectEl.appendChild(placeholder);

    const state = this._resolveEffectiveState();
    const selectable = Array.isArray(state.setup?.selectable_entities)
      ? state.setup.selectable_entities
      : [];
    const seen = new Set();

    for (const item of selectable) {
      const eid = String(item?.entity_id || "").trim();
      if (!eid || seen.has(eid) || isDisallowedCastEntity(eid)) continue;
      seen.add(eid);
      const opt = document.createElement("option");
      opt.value = eid;
      opt.textContent = String(item.label || eid);
      selectEl.appendChild(opt);
    }

    const states = this._hass?.states || {};
    for (const eid of Object.keys(states).sort()) {
      if (seen.has(eid) || isDisallowedCastEntity(eid)) continue;
      seen.add(eid);
      const fn = String(states[eid]?.attributes?.friendly_name || eid);
      const opt = document.createElement("option");
      opt.value = eid;
      opt.textContent = fn !== eid ? `${fn} (${eid})` : eid;
      selectEl.appendChild(opt);
    }
    selectEl.value = prev || "";
  }

  _mountSetupEntityPicker() {
    const slotEl = this.shadowRoot?.querySelector('[data-picker-slot-for="cast_add_entity"]');
    if (!slotEl) return;

    if (!slotEl._forgePickerGuardBound) {
      slotEl._forgePickerGuardBound = true;
      const markPointer = () => {
        slotEl._forgePointerTs = Date.now();
      };
      slotEl.addEventListener("pointerdown", markPointer, { passive: true });
      slotEl.addEventListener("touchstart", markPointer, { passive: true });
      slotEl.addEventListener("focusout", () => {
        if (slotEl._forgeFlushTimer) clearTimeout(slotEl._forgeFlushTimer);
        slotEl._forgeFlushTimer = setTimeout(() => {
          slotEl._forgeFlushTimer = null;
          if (!this.isConnected || this._isPickerSlotBusy(slotEl)) return;
          if (slotEl.dataset.pendingHassSync === "true") {
            delete slotEl.dataset.pendingHassSync;
            this._syncSetupEntityPickerHass();
          }
        }, 90);
      });
    }

    const useHaSelector = this._canMountHaSelector();
    const desiredMode = useHaSelector ? "ha-selector" : "fallback";
    if (slotEl.dataset.pickerMode === desiredMode) return;

    slotEl.replaceChildren();
    slotEl.dataset.pickerMode = desiredMode;
    slotEl.dataset.domainSig = this._computeAllEntitiesPickerSig();

    if (useHaSelector) {
      const sel = document.createElement("ha-selector");
      sel.id = "hc-cast-add-picker";
      sel.dataset.haSelectorKind = "entity";
      sel.hass = this._hass;
      sel.label = "";
      sel.selector = this._buildCastEntitySelectorDescriptor();
      sel.value = "";
      sel.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const picked = typeof ev.detail?.value === "string" ? ev.detail.value.trim() : "";
        if (!picked) return;
        this._addEntityToSetupDraft(picked);
        sel.value = "";
      });
      slotEl.appendChild(sel);
      return;
    }

    const select = document.createElement("select");
    select.id = "hc-cast-add-picker";
    select.setAttribute("aria-label", "Add Home Assistant entity to group chat");
    this._populateFallbackCastSelect(select);
    select.addEventListener("change", () => {
      const picked = String(select.value || "").trim();
      if (!picked) return;
      this._addEntityToSetupDraft(picked);
      select.value = "";
    });
    slotEl.appendChild(select);
  }

  _resolveDefaultFriendlyName(entityId, selectableById = null) {
    const cleanId = String(entityId || "").trim();
    const st = this._hass?.states?.[cleanId];
    const fn = String(st?.attributes?.friendly_name || "").trim();
    if (fn) {
      return fn;
    }
    const selLabel = selectableById?.get?.(cleanId);
    if (typeof selLabel === "string" && selLabel.trim()) {
      const prefix = selLabel.split(" — ")[0].split(" (")[0].trim();
      if (prefix) {
        return prefix;
      }
    }
    return inferClientCastPreview(cleanId).name;
  }

  _addEntityToSetupDraft(entityId) {
    const cleanId = String(entityId || "").trim();
    if (!cleanId || !cleanId.includes(".")) return;
    if (isDisallowedCastEntity(cleanId)) {
      this._haptic("warning");
      const errBox = this.shadowRoot?.querySelector('[data-role="setup-form-error"]');
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent =
          "Household person entities and HomeChronicle internal entities cannot be added as appliance personalities.";
      }
      return;
    }
    if (this._setupDraftCast.some((c) => c.entity_id === cleanId)) {
      this._haptic("selection");
      return;
    }
    if (this._setupDraftCast.length >= MAX_CAST_PERSONALITIES) {
      this._haptic("warning");
      const errBox = this.shadowRoot?.querySelector('[data-role="setup-form-error"]');
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = `Maximum of ${MAX_CAST_PERSONALITIES} personalities reached — edit or remove one first.`;
      }
      return;
    }
    const st = this._hass?.states?.[cleanId] || null;
    const fn = String(st?.attributes?.friendly_name || "");
    const dc = String(st?.attributes?.device_class || "");
    const preview = inferClientCastPreview(cleanId, fn, dc, st);
    const assignedIcon = String(preview.assigned_icon || preview.avatar || "mdi:eye-outline");
    this._setupDraftCast.push({
      entity_id: cleanId,
      default_name: preview.name,
      name: preview.name,
      inferred_role: preview.role,
      role: preview.role,
      custom_role: "",
      persona: "",
      default_persona: preview.persona,
      custom_rivals: "",
      avatar: assignedIcon,
      assigned_icon: assignedIcon,
      custom_avatar: "",
      accent_color: preview.accent_color,
      custom_accent_color: "",
    });
    this._haptic("selection");
    this._refreshSetupCastRosterDOM();
  }

  _refreshSetupCastRosterDOM() {
    const dlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    if (!dlg) return;
    const countPill = dlg.querySelector('[data-role="cast-count-pill"]');
    const maxCounter = dlg.querySelector('[data-role="cast-max-counter"]');
    const rosterList = dlg.querySelector('[data-role="cast-roster-list"]');
    if (!rosterList) return;

    const count = this._setupDraftCast.length;
    if (countPill) {
      countPill.textContent = `${count} / ${MAX_CAST_PERSONALITIES} selected · 10–20 target`;
      countPill.dataset.tone =
        count >= 10 && count <= 20 ? "good" : count >= 5 ? "neutral" : "warn";
    }
    if (maxCounter) {
      maxCounter.textContent = `${count} of ${MAX_CAST_PERSONALITIES} max`;
    }

    rosterList.replaceChildren();
    if (count === 0) {
      const empty = document.createElement("div");
      empty.className = "setup-empty-cast";
      empty.textContent =
        "No personalities selected yet — use Search & Add above or click Auto-Suggest Major Appliances.";
      rosterList.appendChild(empty);
      return;
    }

    this._setupDraftCast.forEach((member, idx) => {
      const row = document.createElement("div");
      row.className = "cast-edit-row";
      row.dataset.entityId = String(member.entity_id || "");

      const rankBadge = document.createElement("span");
      rankBadge.className = "cast-rank-badge";
      rankBadge.textContent = `#${idx + 1}/${MAX_CAST_PERSONALITIES}`;
      rankBadge.title = `Personality #${idx + 1} of ${MAX_CAST_PERSONALITIES} maximum`;

      const effRole = String(
        member.custom_role || member.role || member.inferred_role || "House Fixture"
      );
      const roleArch = CLIENT_ARCHETYPE_BY_ROLE[effRole] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
      const effAccent = String(
        member.custom_accent_color || roleArch.accent_color || member.accent_color || "#03a9f4"
      );
      const effAvatar = String(
        member.custom_avatar || member.assigned_icon || member.avatar || "mdi:eye-outline"
      );

      const iconBadge = document.createElement("div");
      iconBadge.className = "cast-edit-avatar";
      if (HEX_COLOR_RE.test(effAccent)) {
        iconBadge.style.setProperty("--avatar-accent", effAccent);
      }
      iconBadge.appendChild(
        createIcon(effAvatar.startsWith("mdi:") ? effAvatar : "mdi:eye-outline")
      );

      const fieldsCol = document.createElement("div");
      fieldsCol.className = "cast-edit-fields";

      const topLine = document.createElement("div");
      topLine.className = "cast-edit-top";

      const displayName = String(
        member.name || member.default_name || member.entity_id
      ).trim();
      const nameEl = document.createElement("span");
      nameEl.className = "cast-display-name";
      nameEl.textContent = displayName;

      const roleTag = document.createElement("span");
      roleTag.className = "cast-role-tag";
      roleTag.textContent = effRole;

      topLine.append(nameEl, roleTag);

      const hasCustomName = Boolean(
        displayName && member.default_name && displayName !== String(member.default_name).trim()
      );
      const isCustomized = Boolean(
        hasCustomName ||
          member.custom_role ||
          member.persona ||
          member.custom_rivals ||
          member.custom_avatar
      );
      if (isCustomized) {
        const customTag = document.createElement("span");
        customTag.className = "cast-custom-tag";
        customTag.textContent = "Custom";
        customTag.title = "Customized personality settings";
        topLine.appendChild(customTag);
      }

      const effPersona = String(
        member.persona || roleArch.persona || member.default_persona || ""
      ).trim();
      const effRivals = String(
        member.custom_rivals ||
          computeClientAutoRivals(effRole, this._setupDraftCast, member.entity_id) ||
          ""
      ).trim();
      const summaryLine = document.createElement("div");
      summaryLine.className = "cast-summary-line";
      summaryLine.textContent = effRivals
        ? `${effPersona} · Rivals: ${effRivals}`
        : effPersona;

      const idCaption = document.createElement("div");
      idCaption.className = "cast-id-caption";
      idCaption.textContent = String(member.entity_id || "");

      fieldsCol.append(topLine, summaryLine, idCaption);

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "cast-row-edit-btn";
      editBtn.dataset.role = "edit-cast-member";
      editBtn.dataset.haptic = "light";
      editBtn.title = `Edit ${displayName} (#${idx + 1}/${MAX_CAST_PERSONALITIES})`;
      editBtn.setAttribute(
        "aria-label",
        `Edit ${displayName} (#${idx + 1} of ${MAX_CAST_PERSONALITIES})`
      );
      editBtn.appendChild(createIcon("mdi:pencil-outline"));
      editBtn.addEventListener("click", () => {
        this._openCastMemberModal(idx);
      });

      row.append(rankBadge, iconBadge, fieldsCol, editBtn);
      rosterList.appendChild(row);
    });
  }

  _openAutoSuggestModal(rawSuggestions = [], selectableById = null) {
    const dlg = this.shadowRoot?.querySelector('[data-role="suggest-cast-modal"]');
    const bodyEl = dlg?.querySelector('[data-role="suggest-modal-body"]');
    if (!dlg || !bodyEl) return;

    const alreadySelectedSet = new Set(
      this._setupDraftCast.map((c) => String(c.entity_id || "").trim()).filter(Boolean)
    );
    const alreadySelected = alreadySelectedSet.size;
    const state = this._resolveEffectiveState();
    const setup = state.setup || {};
    const recommendedSet = new Set(
      (Array.isArray(setup.recommended_entity_ids) ? setup.recommended_entity_ids : []).map((id) =>
        String(id || "").trim()
      )
    );

    const candidates = [];
    const seenIds = new Set(alreadySelectedSet);
    const pushCandidate = (item, isRecDefault = false) => {
      const eid = String(item?.entity_id || "").trim();
      if (!eid || !eid.includes(".") || seenIds.has(eid) || isDisallowedCastEntity(eid)) return;
      seenIds.add(eid);
      const st = this._hass?.states?.[eid] || null;
      const defaultName = String(
        item?.name || this._resolveDefaultFriendlyName(eid, selectableById)
      ).trim();
      const dc = String(st?.attributes?.device_class || "");
      const preview = inferClientCastPreview(
        eid,
        defaultName,
        dc,
        st,
        String(item?.assigned_icon || "")
      );
      const role = String(item?.role || preview.role || "House Fixture");
      const roleArch = CLIENT_ARCHETYPE_BY_ROLE[role] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
      const assignedIcon = String(
        item?.assigned_icon || preview.assigned_icon || preview.avatar || "mdi:eye-outline"
      );
      const overlay = st
        ? deriveLiveEntityCastOverlay(eid, st, item?.live_status, item?.is_active)
        : {
            live_status: String(item?.live_status || item?.state || "").trim(),
            is_active: Boolean(item?.is_active),
          };
      candidates.push({
        entity_id: eid,
        name: defaultName || preview.name,
        role,
        persona: String(item?.persona || roleArch.persona || preview.persona || ""),
        assigned_icon: assignedIcon,
        avatar: assignedIcon,
        accent_color: String(
          item?.accent_color || roleArch.accent_color || preview.accent_color || "#03a9f4"
        ),
        live_status: String(overlay.live_status || ""),
        is_active: Boolean(overlay.is_active),
        recommended: Boolean(item?.recommended ?? (isRecDefault || recommendedSet.has(eid))),
      });
    };

    for (const s of Array.isArray(rawSuggestions) ? rawSuggestions : []) {
      pushCandidate(s, true);
    }
    for (const recId of Array.isArray(setup.recommended_entity_ids)
      ? setup.recommended_entity_ids
      : []) {
      pushCandidate({ entity_id: recId, recommended: true }, true);
    }
    for (const selItem of Array.isArray(setup.selectable_entities)
      ? setup.selectable_entities
      : []) {
      if (candidates.length >= 40) break;
      pushCandidate(selItem, false);
    }

    this._suggestModalCandidates = candidates;
    this._suggestModalChecked = new Set();

    const remainingHardMax = Math.max(0, MAX_CAST_PERSONALITIES - alreadySelected);
    const targetRemaining = Math.max(0, Math.min(20 - alreadySelected, remainingHardMax));
    for (const cand of candidates) {
      if (this._suggestModalChecked.size >= targetRemaining) break;
      if (cand.recommended || candidates.length <= 20) {
        this._suggestModalChecked.add(cand.entity_id);
      }
    }

    bodyEl.replaceChildren();

    const capacityBar = document.createElement("div");
    capacityBar.className = "suggest-capacity-bar";
    capacityBar.dataset.role = "suggest-capacity-bar";
    capacityBar.setAttribute("role", "status");
    capacityBar.setAttribute("aria-live", "polite");
    bodyEl.appendChild(capacityBar);

    const toolbar = document.createElement("div");
    toolbar.className = "suggest-toolbar";

    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "suggest-filter-input";
    searchInput.placeholder = "Filter suggested appliances by name, role, or entity ID…";
    searchInput.setAttribute("aria-label", "Filter suggested appliances");

    const btnGroup = document.createElement("div");
    btnGroup.className = "suggest-toolbar-btns";

    const selectRecBtn = document.createElement("button");
    selectRecBtn.type = "button";
    selectRecBtn.className = "setup-secondary-btn";
    selectRecBtn.dataset.haptic = "light";
    selectRecBtn.textContent = "Select Recommended";

    const clearAllBtn = document.createElement("button");
    clearAllBtn.type = "button";
    clearAllBtn.className = "setup-secondary-btn subtle";
    clearAllBtn.dataset.haptic = "light";
    clearAllBtn.textContent = "Uncheck All";

    btnGroup.append(selectRecBtn, clearAllBtn);
    toolbar.append(searchInput, btnGroup);
    bodyEl.appendChild(toolbar);

    const listWrap = document.createElement("div");
    listWrap.className = "suggest-candidate-list";
    listWrap.dataset.role = "suggest-candidate-list";
    bodyEl.appendChild(listWrap);

    const rowRefs = [];

    const syncCapacityAndRows = () => {
      const checkedCount = this._suggestModalChecked.size;
      const totalSelected = alreadySelected + checkedCount;
      const atMax = totalSelected >= MAX_CAST_PERSONALITIES;
      capacityBar.dataset.tone = atMax
        ? "warn"
        : totalSelected >= 10 && totalSelected <= 20
          ? "good"
          : "neutral";
      capacityBar.textContent = atMax
        ? `${alreadySelected} in cast + ${checkedCount} checked = ${totalSelected} / ${MAX_CAST_PERSONALITIES} max reached (uncheck an item to pick another)`
        : `${alreadySelected} already in cast + ${checkedCount} checked = ${totalSelected} / ${MAX_CAST_PERSONALITIES} max (10–20 recommended)`;

      const query = searchInput.value.trim().toLowerCase();
      let visibleCount = 0;
      for (const ref of rowRefs) {
        const isChecked = this._suggestModalChecked.has(ref.cand.entity_id);
        ref.checkbox.checked = isChecked;
        const shouldDisable = atMax && !isChecked;
        ref.checkbox.disabled = shouldDisable;
        ref.row.dataset.disabled = String(shouldDisable);
        ref.row.dataset.checked = String(isChecked);
        const matchesQuery = !query || ref.haystack.includes(query);
        ref.row.hidden = !matchesQuery;
        if (matchesQuery) visibleCount += 1;
      }
      emptySearchEl.hidden = visibleCount > 0 || candidates.length === 0;
    };

    const emptySearchEl = document.createElement("div");
    emptySearchEl.className = "setup-empty-cast";
    emptySearchEl.hidden = true;
    emptySearchEl.textContent = "No unselected appliances match that filter.";
    bodyEl.appendChild(emptySearchEl);

    if (candidates.length === 0) {
      const noneEl = document.createElement("div");
      noneEl.className = "setup-empty-cast";
      noneEl.textContent =
        "All discovered major appliances are already in your Selected Cast list! You can still add any other entity via Search & Add.";
      listWrap.appendChild(noneEl);
    } else {
      for (const cand of candidates) {
        const row = document.createElement("label");
        row.className = "suggest-candidate-row";
        row.dataset.entityId = cand.entity_id;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = cand.entity_id;
        cb.checked = this._suggestModalChecked.has(cand.entity_id);
        cb.addEventListener("change", () => {
          if (cb.checked) {
            if (alreadySelected + this._suggestModalChecked.size >= MAX_CAST_PERSONALITIES) {
              cb.checked = false;
              this._haptic("warning");
              syncCapacityAndRows();
              return;
            }
            this._suggestModalChecked.add(cand.entity_id);
            this._haptic("selection");
          } else {
            this._suggestModalChecked.delete(cand.entity_id);
            this._haptic("light");
          }
          syncCapacityAndRows();
        });

        const iconBadge = document.createElement("div");
        iconBadge.className = "cast-edit-avatar";
        if (HEX_COLOR_RE.test(cand.accent_color)) {
          iconBadge.style.setProperty("--avatar-accent", cand.accent_color);
        }
        iconBadge.appendChild(createIcon(cand.assigned_icon || cand.avatar));

        const copyCol = document.createElement("div");
        copyCol.className = "cast-edit-fields";

        const topLine = document.createElement("div");
        topLine.className = "cast-edit-top";

        const nm = document.createElement("span");
        nm.className = "cast-display-name";
        nm.textContent = cand.name;

        const roleBadge = document.createElement("span");
        roleBadge.className = "cast-role-tag";
        roleBadge.textContent = cand.role;

        topLine.append(nm, roleBadge);

        if (cand.live_status) {
          const stTag = document.createElement("span");
          stTag.className = "suggest-status-tag";
          stTag.dataset.active = String(Boolean(cand.is_active));
          stTag.textContent = cand.live_status;
          topLine.appendChild(stTag);
        }

        const idCap = document.createElement("div");
        idCap.className = "cast-id-caption";
        idCap.textContent = cand.entity_id;

        copyCol.append(topLine, idCap);
        row.append(cb, iconBadge, copyCol);
        listWrap.appendChild(row);

        rowRefs.push({
          cand,
          row,
          checkbox: cb,
          haystack: `${cand.name} ${cand.role} ${cand.entity_id} ${cand.live_status}`.toLowerCase(),
        });
      }
    }

    searchInput.addEventListener("input", () => {
      syncCapacityAndRows();
    });

    selectRecBtn.addEventListener("click", () => {
      this._suggestModalChecked.clear();
      const cap = Math.max(
        0,
        Math.min(
          alreadySelected >= 20 ? MAX_CAST_PERSONALITIES - alreadySelected : 20 - alreadySelected,
          MAX_CAST_PERSONALITIES - alreadySelected
        )
      );
      for (const cand of candidates) {
        if (this._suggestModalChecked.size >= cap) break;
        if (cand.recommended || candidates.length <= 20) {
          this._suggestModalChecked.add(cand.entity_id);
        }
      }
      syncCapacityAndRows();
    });

    clearAllBtn.addEventListener("click", () => {
      this._suggestModalChecked.clear();
      syncCapacityAndRows();
    });

    syncCapacityAndRows();
    this._openModalDialog(dlg);
  }

  _handleSuggestModalSubmit(event) {
    event.preventDefault();
    const dlg = this.shadowRoot?.querySelector('[data-role="suggest-cast-modal"]');
    const existingIds = new Set(
      this._setupDraftCast.map((c) => String(c.entity_id || "").trim())
    );
    let added = 0;
    for (const cand of this._suggestModalCandidates) {
      if (this._setupDraftCast.length >= MAX_CAST_PERSONALITIES) break;
      if (!this._suggestModalChecked.has(cand.entity_id)) continue;
      if (existingIds.has(cand.entity_id)) continue;
      existingIds.add(cand.entity_id);
      const assignedIcon = String(cand.assigned_icon || cand.avatar || "mdi:eye-outline");
      this._setupDraftCast.push({
        entity_id: cand.entity_id,
        default_name: cand.name,
        name: cand.name,
        inferred_role: cand.role,
        role: cand.role,
        custom_role: "",
        persona: "",
        default_persona: cand.persona,
        custom_rivals: "",
        avatar: assignedIcon,
        assigned_icon: assignedIcon,
        custom_avatar: "",
        accent_color: cand.accent_color,
        custom_accent_color: "",
      });
      added += 1;
    }
    dlg?.close();
    this._haptic(added > 0 ? "success" : "selection");
    this._refreshSetupCastRosterDOM();
  }

  _closeCastMemberOverflowMenu() {
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const menuBtn = dlg?.querySelector('[data-modal-action="menu"]');
    const menuEl = dlg?.querySelector('[data-role="modal-overflow-menu"]');
    if (menuEl) menuEl.hidden = true;
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
  }

  _syncCastMemberIconPickerHass() {
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const slotEl = dlg?.querySelector('[data-picker-slot-for="cast_member_icon"]');
    if (!slotEl) return;
    if (this._canMountHaSelector() && slotEl.dataset.pickerMode !== "ha-selector") {
      if (!this._isPickerSlotBusy(slotEl)) {
        this._mountCastMemberIconPicker();
      } else {
        slotEl.dataset.pendingHassSync = "true";
      }
      return;
    }
    const sel = slotEl.querySelector("ha-selector");
    if (sel && !this._isPickerSlotBusy(slotEl)) {
      sel.hass = this._hass;
    }
  }

  _mountCastMemberIconPicker() {
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const slotEl = dlg?.querySelector('[data-picker-slot-for="cast_member_icon"]');
    if (!slotEl) return;

    const member = this._setupDraftCast[this._editingCastIndex];
    const assignedIcon = String(
      member?.assigned_icon ||
        resolveAssignedEntityIcon(member?.entity_id || "", this._hass?.states?.[member?.entity_id])
    );

    const updateAvatarPreview = (nextCustomIcon) => {
      const cleanVal = String(nextCustomIcon || "").trim();
      this._editingCastCustomAvatar = cleanVal.startsWith("mdi:") ? cleanVal : "";
      const previewBadge = dlg.querySelector('[data-role="cast-edit-preview-avatar"]');
      const resetIconBtn = dlg.querySelector('[data-role="cast-reset-icon-btn"]');
      const effectiveIcon = this._editingCastCustomAvatar || assignedIcon || "mdi:eye-outline";
      if (previewBadge) {
        previewBadge.replaceChildren(createIcon(effectiveIcon));
      }
      if (resetIconBtn) {
        resetIconBtn.hidden = !this._editingCastCustomAvatar;
      }
    };

    if (!slotEl._forgePickerGuardBound) {
      slotEl._forgePickerGuardBound = true;
      const markPointer = () => {
        slotEl._forgePointerTs = Date.now();
      };
      slotEl.addEventListener("pointerdown", markPointer, { passive: true });
      slotEl.addEventListener("touchstart", markPointer, { passive: true });
      slotEl.addEventListener("focusout", () => {
        if (slotEl._forgeFlushTimer) clearTimeout(slotEl._forgeFlushTimer);
        slotEl._forgeFlushTimer = setTimeout(() => {
          slotEl._forgeFlushTimer = null;
          if (!this.isConnected || this._isPickerSlotBusy(slotEl)) return;
          if (slotEl.dataset.pendingHassSync === "true") {
            delete slotEl.dataset.pendingHassSync;
            this._syncCastMemberIconPickerHass();
          }
        }, 90);
      });
    }

    const useHaSelector = this._canMountHaSelector();
    const desiredMode = useHaSelector ? "ha-selector" : "fallback";
    slotEl.replaceChildren();
    slotEl.dataset.pickerMode = desiredMode;

    if (useHaSelector) {
      const sel = document.createElement("ha-selector");
      sel.id = "hc-cast-member-icon";
      sel.dataset.haSelectorKind = "icon";
      sel.hass = this._hass;
      sel.label = "";
      sel.selector = CAST_ICON_SELECTOR_DESCRIPTOR;
      sel.placeholder = assignedIcon;
      sel.value = this._editingCastCustomAvatar || "";
      sel.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const picked = typeof ev.detail?.value === "string" ? ev.detail.value.trim() : "";
        updateAvatarPreview(picked);
      });
      slotEl.appendChild(sel);
      return;
    }

    const inp = document.createElement("input");
    inp.type = "text";
    inp.id = "hc-cast-member-icon";
    inp.maxLength = 64;
    inp.placeholder = `Auto (Assigned Entity Icon: ${assignedIcon})`;
    inp.value = this._editingCastCustomAvatar || "";
    inp.setAttribute("autocorrect", "off");
    inp.setAttribute("autocapitalize", "none");
    inp.spellcheck = false;
    inp.addEventListener("input", () => {
      updateAvatarPreview(inp.value);
    });
    slotEl.appendChild(inp);
  }

  _openCastMemberModal(index) {
    const member = this._setupDraftCast[index];
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const titleEl = dlg?.querySelector("#cast-member-modal-title");
    const bodyEl = dlg?.querySelector('[data-role="cast-member-modal-body"]');
    if (!member || !dlg || !bodyEl) return;

    this._teardownModalHaSelectors(dlg);
    this._closeCastMemberOverflowMenu();
    this._editingCastIndex = index;
    this._editingCastCustomAvatar = String(member.custom_avatar || "").trim();

    const inferredRole = String(member.inferred_role || member.role || "House Fixture");
    const assignedIcon = String(
      member.assigned_icon ||
        resolveAssignedEntityIcon(member.entity_id, this._hass?.states?.[member.entity_id]) ||
        "mdi:eye-outline"
    );
    member.assigned_icon = assignedIcon;
    const displayName = String(member.name || member.default_name || member.entity_id).trim();

    if (titleEl) {
      titleEl.textContent = `Edit ${displayName} (#${index + 1}/${MAX_CAST_PERSONALITIES})`;
    }

    bodyEl.replaceChildren();

    // Entity identity summary strip
    const identityCard = document.createElement("div");
    identityCard.className = "cast-modal-identity";

    const previewAvatar = document.createElement("div");
    previewAvatar.className = "cast-edit-avatar large";
    previewAvatar.dataset.role = "cast-edit-preview-avatar";
    const initRole = String(member.custom_role || inferredRole);
    const initArch = CLIENT_ARCHETYPE_BY_ROLE[initRole] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
    const initAccent = String(
      member.custom_accent_color || initArch.accent_color || "#03a9f4"
    );
    if (HEX_COLOR_RE.test(initAccent)) {
      previewAvatar.style.setProperty("--avatar-accent", initAccent);
    }
    previewAvatar.appendChild(
      createIcon(this._editingCastCustomAvatar || assignedIcon || "mdi:eye-outline")
    );

    const idMeta = document.createElement("div");
    idMeta.className = "cast-modal-identity-copy";
    const rankLine = document.createElement("div");
    rankLine.className = "cast-modal-rank-line";
    rankLine.textContent = `Personality #${index + 1} of ${MAX_CAST_PERSONALITIES} max`;
    const entityLine = document.createElement("div");
    entityLine.className = "cast-id-caption";
    entityLine.textContent = `${member.entity_id} · Assigned icon: ${assignedIcon}`;
    idMeta.append(rankLine, entityLine);
    identityCard.append(previewAvatar, idMeta);
    bodyEl.appendChild(identityCard);

    // 1. Display Name
    const nameField = document.createElement("div");
    nameField.className = "setup-field";
    const nameLbl = document.createElement("label");
    nameLbl.className = "setup-label";
    nameLbl.setAttribute("for", "hc-cast-member-name");
    nameLbl.textContent = "Display Name (blank auto-populates entity name)";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.id = "hc-cast-member-name";
    nameInput.maxLength = 60;
    nameInput.placeholder = `Auto: ${String(member.default_name || member.entity_id)}`;
    nameInput.value =
      member.name && member.name !== member.default_name ? String(member.name) : "";
    nameField.append(nameLbl, nameInput);
    bodyEl.appendChild(nameField);

    // 2. Title / Archetype Dropdown (<select>)
    const roleField = document.createElement("div");
    roleField.className = "setup-field";
    const roleLbl = document.createElement("label");
    roleLbl.className = "setup-label";
    roleLbl.setAttribute("for", "hc-cast-member-role");
    roleLbl.textContent = "Title / Archetype";
    const roleSelect = document.createElement("select");
    roleSelect.id = "hc-cast-member-role";

    const autoOpt = document.createElement("option");
    autoOpt.value = "";
    autoOpt.textContent = `Auto-Detect (${inferredRole})`;
    roleSelect.appendChild(autoOpt);

    for (const arch of ALL_CLIENT_ARCHETYPES) {
      const opt = document.createElement("option");
      opt.value = arch.role;
      opt.textContent = `${arch.role} — ${arch.hint}`;
      roleSelect.appendChild(opt);
    }
    roleSelect.value =
      member.custom_role && CLIENT_ARCHETYPE_BY_ROLE[member.custom_role]
        ? member.custom_role
        : "";
    roleField.append(roleLbl, roleSelect);
    bodyEl.appendChild(roleField);

    // 3. Entity Prompt / Personality
    const personaField = document.createElement("div");
    personaField.className = "setup-field";
    const personaLbl = document.createElement("label");
    personaLbl.className = "setup-label";
    personaLbl.setAttribute("for", "hc-cast-member-persona");
    personaLbl.textContent = "Entity Prompt / Personality (blank auto-populates from Title)";
    const personaArea = document.createElement("textarea");
    personaArea.id = "hc-cast-member-persona";
    personaArea.rows = 3;
    personaArea.maxLength = 200;
    personaArea.value = String(member.persona || "");
    const personaHint = document.createElement("div");
    personaHint.className = "setup-field-hint";
    personaField.append(personaLbl, personaArea, personaHint);
    bodyEl.appendChild(personaField);

    // 4. Rivals (Auto-Populates + 1-Tap Cast Rival Chips)
    const rivalsField = document.createElement("div");
    rivalsField.className = "setup-field";
    const rivalsLbl = document.createElement("label");
    rivalsLbl.className = "setup-label";
    rivalsLbl.setAttribute("for", "hc-cast-member-rivals");
    rivalsLbl.textContent = "Rivals (blank auto-populates natural household rivals)";
    const rivalsInput = document.createElement("input");
    rivalsInput.type = "text";
    rivalsInput.id = "hc-cast-member-rivals";
    rivalsInput.maxLength = MAX_CAST_RIVALS_CHARS;
    rivalsInput.value = String(member.custom_rivals || "");
    const rivalsHint = document.createElement("div");
    rivalsHint.className = "setup-field-hint";

    const rivalChipWrap = document.createElement("div");
    rivalChipWrap.className = "rival-chip-wrap";

    const parseRivalTokens = (raw) =>
      String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const rivalChipBtns = [];
    const syncRivalChipsActive = () => {
      const activeLower = new Set(
        parseRivalTokens(rivalsInput.value).map((t) => t.toLowerCase())
      );
      for (const entry of rivalChipBtns) {
        const isSel = activeLower.has(entry.name.toLowerCase());
        entry.btn.dataset.selected = String(isSel);
        entry.btn.setAttribute("aria-pressed", String(isSel));
      }
    };

    const appendRivalToggleChip = (containerEl, candidateName, iconName, imageUrl = "", isPersonChip = false) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = isPersonChip ? "rival-chip person-rival-chip" : "rival-chip";
      chip.dataset.haptic = "light";
      if (isPersonChip) {
        chip.dataset.personRival = "true";
      }
      if (imageUrl) {
        const avatarSpan = document.createElement("span");
        avatarSpan.className = "rival-chip-avatar";
        const img = document.createElement("img");
        img.className = "rival-chip-avatar-img";
        img.src = imageUrl;
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("error", () => {
          avatarSpan.replaceChildren(createIcon(iconName || PERSON_DEFAULT_AVATAR_ICON));
        });
        avatarSpan.appendChild(img);
        chip.appendChild(avatarSpan);
      } else {
        chip.appendChild(createIcon(iconName || "mdi:eye-outline"));
      }
      const chipLbl = document.createElement("span");
      chipLbl.textContent = candidateName;
      chip.appendChild(chipLbl);
      chip.title = isPersonChip
        ? `Toggle ${candidateName} (Household Person — manual rival only)`
        : `Toggle ${candidateName} as a rival`;
      chip.addEventListener("click", () => {
        const tokens = parseRivalTokens(rivalsInput.value);
        const existingIdx = tokens.findIndex(
          (t) => t.toLowerCase() === candidateName.toLowerCase()
        );
        if (existingIdx >= 0) {
          tokens.splice(existingIdx, 1);
        } else {
          tokens.push(candidateName);
        }
        rivalsInput.value = tokens.join(", ").slice(0, MAX_CAST_RIVALS_CHARS);
        syncRivalChipsActive();
      });
      containerEl.appendChild(chip);
      rivalChipBtns.push({ name: candidateName, btn: chip });
    };

    let applianceChipCount = 0;
    for (const peer of this._setupDraftCast) {
      if (!peer || peer.entity_id === member.entity_id) continue;
      const peerName = String(peer.name || peer.default_name || peer.entity_id).trim();
      if (!peerName) continue;
      const peerIcon = String(
        peer.custom_avatar || peer.assigned_icon || peer.avatar || "mdi:eye-outline"
      );
      appendRivalToggleChip(rivalChipWrap, peerName, peerIcon, "", false);
      applianceChipCount += 1;
    }

    // Manual-only `person.*` rivals (excluding `ghost`-quarantined people; never auto-assigned)
    const effectiveStateForRivals = this._resolveEffectiveState();
    const backendPersons = Array.isArray(effectiveStateForRivals?.setup?.household_persons)
      ? effectiveStateForRivals.setup.household_persons
      : [];
    const ghostPersonIds = new Set(
      (Array.isArray(effectiveStateForRivals?.person_privacy_entries)
        ? effectiveStateForRivals.person_privacy_entries
        : []
      )
        .filter((p) => p?.tier === "ghost" && p?.entity_id)
        .map((p) => String(p.entity_id))
    );
    const manualPersonCandidates = [];
    const seenPersonIds = new Set();
    for (const p of backendPersons) {
      const pid = String(p?.entity_id || "").trim();
      if (!pid.startsWith("person.") || p?.tier === "ghost" || ghostPersonIds.has(pid) || seenPersonIds.has(pid)) {
        continue;
      }
      seenPersonIds.add(pid);
      const st = this._hass?.states?.[pid];
      const pName = String(st?.attributes?.friendly_name || p.name || pid).trim();
      if (!pName) continue;
      const pIcon = String(st?.attributes?.icon || p.avatar || "").trim();
      const pImg = resolveSafePersonAvatarUrl(
        st?.attributes?.entity_picture || p.entity_picture || p.avatar_image || "",
        this._hass
      );
      manualPersonCandidates.push({
        entity_id: pid,
        name: pName,
        avatar: pIcon.startsWith("mdi:") ? pIcon : PERSON_DEFAULT_AVATAR_ICON,
        avatar_image: pImg,
      });
    }
    if (manualPersonCandidates.length === 0 && this._hass?.states) {
      for (const [eid, st] of Object.entries(this._hass.states)) {
        if (!eid.startsWith("person.") || ghostPersonIds.has(eid) || seenPersonIds.has(eid)) {
          continue;
        }
        seenPersonIds.add(eid);
        const pName = String(st?.attributes?.friendly_name || eid).trim();
        if (!pName) continue;
        const pIcon = String(st?.attributes?.icon || "").trim();
        manualPersonCandidates.push({
          entity_id: eid,
          name: pName,
          avatar: pIcon.startsWith("mdi:") ? pIcon : PERSON_DEFAULT_AVATAR_ICON,
          avatar_image: resolveSafePersonAvatarUrl(st?.attributes?.entity_picture || "", this._hass),
        });
      }
    }

    const personRivalWrap = document.createElement("div");
    personRivalWrap.className = "rival-chip-wrap";
    personRivalWrap.dataset.role = "person-rival-chips";
    for (const personCand of manualPersonCandidates) {
      appendRivalToggleChip(
        personRivalWrap,
        personCand.name,
        personCand.avatar,
        personCand.avatar_image,
        true
      );
    }

    rivalsInput.addEventListener("input", syncRivalChipsActive);
    syncRivalChipsActive();

    rivalsField.append(rivalsLbl, rivalsInput, rivalsHint);
    if (applianceChipCount > 0) {
      rivalsField.appendChild(rivalChipWrap);
    }
    if (manualPersonCandidates.length > 0) {
      const personSubLbl = document.createElement("div");
      personSubLbl.className = "rival-subgroup-label";
      personSubLbl.textContent = "Household People (Manual Only — never auto-assigned):";
      rivalsField.append(personSubLbl, personRivalWrap);
    }
    bodyEl.appendChild(rivalsField);

    // 5. Optional Avatar Icon (Auto-populates assigned entity MDI icon when blank)
    const iconField = document.createElement("div");
    iconField.className = "setup-field";
    const iconHeaderRow = document.createElement("div");
    iconHeaderRow.className = "setup-label-row";
    const iconLbl = document.createElement("label");
    iconLbl.className = "setup-label";
    iconLbl.setAttribute("for", "hc-cast-member-icon");
    iconLbl.textContent = `Avatar Icon (blank uses assigned entity icon ${assignedIcon})`;

    const resetIconBtn = document.createElement("button");
    resetIconBtn.type = "button";
    resetIconBtn.className = "cast-inline-link-btn";
    resetIconBtn.dataset.role = "cast-reset-icon-btn";
    resetIconBtn.dataset.haptic = "light";
    resetIconBtn.hidden = !this._editingCastCustomAvatar;
    resetIconBtn.textContent = "Use Assigned Icon";
    resetIconBtn.addEventListener("click", () => {
      this._editingCastCustomAvatar = "";
      this._teardownModalHaSelectors(dlg);
      this._mountCastMemberIconPicker();
      previewAvatar.replaceChildren(createIcon(assignedIcon));
      resetIconBtn.hidden = true;
    });

    iconHeaderRow.append(iconLbl, resetIconBtn);
    const iconPickerSlot = document.createElement("div");
    iconPickerSlot.className = "picker-slot";
    iconPickerSlot.dataset.pickerSlotFor = "cast_member_icon";
    iconField.append(iconHeaderRow, iconPickerSlot);
    bodyEl.appendChild(iconField);

    // Live cascade whenever Title / Archetype dropdown changes
    const syncRoleCascadedPlaceholders = () => {
      const selectedCustomRole = String(roleSelect.value || "").trim();
      const effectiveRole = selectedCustomRole || inferredRole;
      const arch = CLIENT_ARCHETYPE_BY_ROLE[effectiveRole] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
      const autoRivals = computeClientAutoRivals(
        effectiveRole,
        this._setupDraftCast,
        member.entity_id
      );
      personaArea.placeholder = `Auto: ${arch.persona}`;
      personaHint.textContent = `Auto prompt for ${effectiveRole}: "${arch.persona}"`;
      rivalsInput.placeholder = `Auto: ${autoRivals}`;
      rivalsHint.textContent = `Auto rivals for ${effectiveRole}: ${autoRivals}`;
      const cascadedAccent = String(
        member.custom_accent_color || arch.accent_color || "#03a9f4"
      );
      if (HEX_COLOR_RE.test(cascadedAccent)) {
        previewAvatar.style.setProperty("--avatar-accent", cascadedAccent);
      }
    };

    roleSelect.addEventListener("change", syncRoleCascadedPlaceholders);
    syncRoleCascadedPlaceholders();

    // 6. Scrollable-body Remove action (0 sticky bottom footer)
    const dangerZone = document.createElement("div");
    dangerZone.className = "cast-danger-zone";
    const removeBodyBtn = document.createElement("button");
    removeBodyBtn.type = "button";
    removeBodyBtn.className = "cast-body-remove-btn";
    removeBodyBtn.dataset.role = "cast-body-remove";
    removeBodyBtn.dataset.haptic = "heavy";
    const removeBodySpan = document.createElement("span");
    removeBodySpan.textContent = "Remove Personality from Group Chat";
    removeBodyBtn.append(createIcon("mdi:delete-outline"), removeBodySpan);
    removeBodyBtn.addEventListener("click", () => {
      this._removeEditingCastMember();
    });
    dangerZone.appendChild(removeBodyBtn);
    bodyEl.appendChild(dangerZone);

    this._mountCastMemberIconPicker();
    this._openModalDialog(dlg);
  }

  _resetEditingCastMemberToDefaults() {
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const idx = this._editingCastIndex;
    const member = this._setupDraftCast[idx];
    if (!dlg || !member) return;
    this._closeCastMemberOverflowMenu();

    const nameInput = dlg.querySelector("#hc-cast-member-name");
    const roleSelect = dlg.querySelector("#hc-cast-member-role");
    const personaArea = dlg.querySelector("#hc-cast-member-persona");
    const rivalsInput = dlg.querySelector("#hc-cast-member-rivals");
    if (nameInput) nameInput.value = "";
    if (roleSelect) {
      roleSelect.value = "";
      roleSelect.dispatchEvent(new Event("change"));
    }
    if (personaArea) personaArea.value = "";
    if (rivalsInput) {
      rivalsInput.value = "";
      rivalsInput.dispatchEvent(new Event("input"));
    }
    this._editingCastCustomAvatar = "";
    this._teardownModalHaSelectors(dlg);
    this._mountCastMemberIconPicker();
    const previewAvatar = dlg.querySelector('[data-role="cast-edit-preview-avatar"]');
    if (previewAvatar) {
      previewAvatar.replaceChildren(
        createIcon(member.assigned_icon || "mdi:eye-outline")
      );
    }
    const resetIconBtn = dlg.querySelector('[data-role="cast-reset-icon-btn"]');
    if (resetIconBtn) resetIconBtn.hidden = true;
    this._haptic("selection");
  }

  _removeEditingCastMember() {
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const idx = this._editingCastIndex;
    if (idx >= 0 && idx < this._setupDraftCast.length) {
      this._setupDraftCast.splice(idx, 1);
    }
    this._editingCastIndex = -1;
    this._editingCastCustomAvatar = "";
    this._closeCastMemberOverflowMenu();
    if (dlg) {
      this._teardownModalHaSelectors(dlg);
      dlg.close();
    }
    this._refreshSetupCastRosterDOM();
  }

  _handleCastMemberFormSubmit(event) {
    event.preventDefault();
    const dlg = this.shadowRoot?.querySelector('[data-role="cast-member-modal"]');
    const idx = this._editingCastIndex;
    const member = this._setupDraftCast[idx];
    if (!dlg || !member) {
      dlg?.close();
      return;
    }

    const rawName = String(dlg.querySelector("#hc-cast-member-name")?.value || "").trim();
    const selectedCustomRole = String(
      dlg.querySelector("#hc-cast-member-role")?.value || ""
    ).trim();
    const rawPersona = String(
      dlg.querySelector("#hc-cast-member-persona")?.value || ""
    ).trim();
    const rawRivals = String(
      dlg.querySelector("#hc-cast-member-rivals")?.value || ""
    )
      .trim()
      .slice(0, MAX_CAST_RIVALS_CHARS);
    const customIcon = String(this._editingCastCustomAvatar || "").trim();

    const inferredRole = String(member.inferred_role || member.role || "House Fixture");
    const effectiveRole =
      selectedCustomRole && CLIENT_ARCHETYPE_BY_ROLE[selectedCustomRole]
        ? selectedCustomRole
        : inferredRole;
    const roleArch = CLIENT_ARCHETYPE_BY_ROLE[effectiveRole] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
    const assignedIcon = String(member.assigned_icon || "mdi:eye-outline");

    member.name = rawName || String(member.default_name || member.entity_id);
    member.custom_role =
      selectedCustomRole && CLIENT_ARCHETYPE_BY_ROLE[selectedCustomRole]
        ? selectedCustomRole
        : "";
    member.role = effectiveRole;
    member.default_persona = roleArch.persona;
    member.persona = rawPersona;
    member.custom_rivals = rawRivals;
    member.custom_avatar =
      customIcon.startsWith("mdi:") && customIcon !== assignedIcon ? customIcon : "";
    member.avatar = member.custom_avatar || assignedIcon;
    member.accent_color = String(member.custom_accent_color || roleArch.accent_color || "#03a9f4");

    this._editingCastIndex = -1;
    this._editingCastCustomAvatar = "";
    this._closeCastMemberOverflowMenu();
    this._teardownModalHaSelectors(dlg);
    dlg.close();
    this._haptic("selection");
    this._refreshSetupCastRosterDOM();
  }

  _populateSetupModal(dlg) {
    this._teardownModalHaSelectors();
    const bodyEl = dlg.querySelector('[data-role="setup-modal-body"]');
    if (!bodyEl) return;
    bodyEl.replaceChildren();

    const state = this._resolveEffectiveState();
    const house = state.house || {};
    const setup = state.setup || {};
    const curMode = String(setup.operating_mode || house.operating_mode || "lite");
    const curAgent = String(setup.conversation_agent_id || house.conversation_agent_id || "");
    const curPersona = String(
      setup.narrator_persona || house.narrator_persona || "observant_home"
    );
    const curCustomPrompt = String(setup.custom_persona_prompt || "");
    const curChimeIn = setup.chronicle_chime_in !== false;
    const curAutoCast = setup.auto_cast_appliances !== false;
    const curHouseName = String(house.name || "The House");
    const curDailyCap = Number(setup.daily_llm_cap ?? state.budget?.daily_cap ?? 40);
    const curGlobalCd = Number(setup.global_banter_cooldown_min ?? 15);
    const curEntityCd = Number(setup.per_entity_cooldown_min ?? 30);
    const curBatchSec = Number(setup.batch_window_sec ?? 45);
    const curTimeoutSec = Number(setup.llm_timeout_sec ?? 15);

    const selectableById = new Map();
    for (const item of Array.isArray(setup.selectable_entities)
      ? setup.selectable_entities
      : []) {
      if (item?.entity_id) {
        selectableById.set(String(item.entity_id), String(item.label || ""));
      }
    }
    const existingCast = Array.isArray(setup.cast_members) ? setup.cast_members : [];
    const effectiveById = new Map();
    for (const c of existingCast) {
      if (c?.entity_id) {
        effectiveById.set(String(c.entity_id), c);
      }
    }
    const customById = new Map();
    if (Array.isArray(setup.custom_cast_members)) {
      for (const c of setup.custom_cast_members) {
        if (c?.entity_id) {
          customById.set(String(c.entity_id), c);
        }
      }
    } else {
      for (const c of existingCast) {
        if (c?.entity_id && c.source === "custom") {
          customById.set(String(c.entity_id), c);
        }
      }
    }

    const hasTrackedMap =
      setup.tracked_entities && typeof setup.tracked_entities === "object";
    const orderedIds = hasTrackedMap
      ? Object.keys(setup.tracked_entities)
      : existingCast.map((c) => String(c.entity_id));

    this._setupDraftCast = orderedIds
      .map((rawId) => String(rawId || "").trim())
      .filter((eid) => Boolean(eid && eid.includes(".") && !isDisallowedCastEntity(eid)))
      .slice(0, MAX_CAST_PERSONALITIES)
      .map((eid) => {
        const defaultName = this._resolveDefaultFriendlyName(eid, selectableById);
        const st = this._hass?.states?.[eid] || null;
        const dc = String(st?.attributes?.device_class || "");
        const effectiveEntry = effectiveById.get(eid) || null;
        const customEntry = customById.get(eid) || null;
        const autoPreview = inferClientCastPreview(
          eid,
          defaultName,
          dc,
          st,
          String(effectiveEntry?.assigned_icon || "")
        );
        const inferredRole = String(effectiveEntry?.inferred_role || autoPreview.role);
        const assignedIcon = String(
          autoPreview.assigned_icon || effectiveEntry?.assigned_icon || "mdi:eye-outline"
        );
        const trackedAlias = hasTrackedMap
          ? String(setup.tracked_entities[eid] || "").trim()
          : "";
        const displayName = String(
          customEntry?.name || trackedAlias || effectiveEntry?.name || defaultName
        );
        const customRole =
          customEntry?.role && CLIENT_ARCHETYPE_BY_ROLE[customEntry.role]
            ? String(customEntry.role)
            : effectiveEntry?.custom_role && CLIENT_ARCHETYPE_BY_ROLE[effectiveEntry.custom_role]
              ? String(effectiveEntry.custom_role)
              : "";
        const effRole = String(customRole || effectiveEntry?.role || inferredRole);
        const effArch = CLIENT_ARCHETYPE_BY_ROLE[effRole] || HOUSE_FIXTURE_CLIENT_ARCHETYPE;
        const hasCustomPersona = Boolean(
          customEntry?.persona && customEntry.persona !== effArch.persona
        );
        const customRivals = String(
          customEntry?.rivals || effectiveEntry?.custom_rivals || ""
        ).trim();
        const rawCustomAvatar = String(
          customEntry?.avatar || effectiveEntry?.custom_avatar || ""
        ).trim();
        const customAvatar =
          rawCustomAvatar.startsWith("mdi:") && rawCustomAvatar !== assignedIcon
            ? rawCustomAvatar
            : "";
        const customAccent =
          customEntry?.accent_color && customEntry.accent_color !== effArch.accent_color
            ? String(customEntry.accent_color)
            : "";

        return {
          entity_id: eid,
          default_name: defaultName,
          name: displayName,
          inferred_role: inferredRole,
          role: effRole,
          custom_role: customRole,
          persona: hasCustomPersona ? String(customEntry.persona) : "",
          default_persona: String(effArch.persona || autoPreview.persona),
          custom_rivals: customRivals,
          avatar: String(customAvatar || assignedIcon),
          assigned_icon: assignedIcon,
          custom_avatar: customAvatar,
          accent_color: String(
            customAccent || effArch.accent_color || effectiveEntry?.accent_color || autoPreview.accent_color
          ),
          custom_accent_color: customAccent,
        };
      });

    // 1. Group Chat Personalities (~10-20 Entities, 25 Hard Max)
    const castSet = document.createElement("fieldset");
    castSet.className = "setup-fieldset";
    const castLegend = document.createElement("legend");
    castLegend.className = "setup-legend";
    castLegend.textContent = "1. Group Chat Appliance Personalities (10–20 Target)";
    castSet.appendChild(castLegend);

    const castHeaderBar = document.createElement("div");
    castHeaderBar.className = "cast-studio-bar";

    const countPill = document.createElement("span");
    countPill.className = "cast-count-pill";
    countPill.dataset.role = "cast-count-pill";

    const autoSuggestBtn = document.createElement("button");
    autoSuggestBtn.type = "button";
    autoSuggestBtn.className = "setup-secondary-btn";
    autoSuggestBtn.dataset.role = "open-auto-suggest";
    autoSuggestBtn.dataset.haptic = "light";
    const autoSuggestTxt = document.createElement("span");
    autoSuggestTxt.textContent = "Auto-Suggest Major Appliances";
    autoSuggestBtn.append(createIcon("mdi:auto-fix"), autoSuggestTxt);
    autoSuggestBtn.addEventListener("click", async () => {
      autoSuggestBtn.disabled = true;
      let suggestions = [];
      if (this._hass && typeof this._hass.callWS === "function") {
        const res = await this._invokeBackendAction("suggest_cast_entities", {});
        if (Array.isArray(res?.meta?.suggestions)) {
          suggestions = res.meta.suggestions;
        }
      }
      autoSuggestBtn.disabled = false;
      this._openAutoSuggestModal(suggestions, selectableById);
    });

    castHeaderBar.append(countPill, autoSuggestBtn);
    castSet.appendChild(castHeaderBar);

    const addField = document.createElement("div");
    addField.className = "setup-field";
    const addLbl = document.createElement("label");
    addLbl.className = "setup-label";
    addLbl.setAttribute("for", "hc-cast-add-picker");
    addLbl.textContent = "Search & Add Any Home Assistant Entity";
    const pickerSlot = document.createElement("div");
    pickerSlot.className = "picker-slot";
    pickerSlot.dataset.pickerSlotFor = "cast_add_entity";
    addField.append(addLbl, pickerSlot);
    castSet.appendChild(addField);

    const rosterHeader = document.createElement("div");
    rosterHeader.className = "cast-roster-header";
    const rosterTitle = document.createElement("span");
    rosterTitle.className = "setup-label";
    rosterTitle.textContent = "Selected Cast Personalities";
    const rosterMaxCounter = document.createElement("span");
    rosterMaxCounter.className = "cast-max-counter";
    rosterMaxCounter.dataset.role = "cast-max-counter";
    rosterHeader.append(rosterTitle, rosterMaxCounter);
    castSet.appendChild(rosterHeader);

    const rosterList = document.createElement("div");
    rosterList.className = "cast-roster-list";
    rosterList.dataset.role = "cast-roster-list";
    castSet.appendChild(rosterList);

    const autoCastRow = document.createElement("label");
    autoCastRow.className = "setup-checkbox-row";
    autoCastRow.setAttribute("for", "hc-auto-cast");
    const autoCastInput = document.createElement("input");
    autoCastInput.type = "checkbox";
    autoCastInput.id = "hc-auto-cast";
    autoCastInput.name = "auto_cast_appliances";
    autoCastInput.checked = curAutoCast;
    const autoCastTxt = document.createElement("span");
    autoCastTxt.textContent =
      "Automatically assign built-in appliance roles, rivalries & entity icons when left blank";
    autoCastRow.append(autoCastInput, autoCastTxt);
    castSet.appendChild(autoCastRow);

    bodyEl.appendChild(castSet);

    // 2. Banter Engine & Assist / Local LLM Agent
    const agents =
      Array.isArray(setup.available_agents) && setup.available_agents.length > 0
        ? setup.available_agents
        : this._discoverClientConversationAgents();
    const knownAgentIds = new Set(agents.map((a) => String(a.id)));
    const initialSelectVal =
      curAgent && !knownAgentIds.has(curAgent)
        ? "__custom__"
        : curAgent || String(agents[0]?.id || "conversation.home_assistant");

    const modeSet = document.createElement("fieldset");
    modeSet.className = "setup-fieldset";
    const modeLegend = document.createElement("legend");
    modeLegend.className = "setup-legend";
    modeLegend.textContent = "2. Banter Engine & Assist / Local LLM Agent";
    modeSet.appendChild(modeLegend);

    const modeOptions = [
      {
        value: "lite",
        title: "Built-in Local Banter (No AI Needed)",
        desc: "100% offline with zero external API calls. Appliances trade archetype quips and rivalry comebacks locally.",
        icon: "mdi:shield-check-outline",
      },
      {
        value: "full",
        title: "Assist / Local LLM Group Chat (Ollama, HA Assist, OpenAI, Gemini)",
        desc: "Connects an LLM Conversation Agent so appliances argue over live states, remember recent chat, and riff with The House.",
        icon: "mdi:robot-happy-outline",
      },
    ];

    for (const opt of modeOptions) {
      const cardLabel = document.createElement("label");
      cardLabel.className = "mode-radio-card";
      cardLabel.setAttribute("for", `hc-mode-${opt.value}`);

      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "operating_mode";
      radio.id = `hc-mode-${opt.value}`;
      radio.value = opt.value;
      radio.checked = curMode === opt.value;

      const textCol = document.createElement("div");
      textCol.className = "mode-radio-copy";
      const tRow = document.createElement("div");
      tRow.className = "mode-radio-title";
      const tSpan = document.createElement("span");
      tSpan.textContent = opt.title;
      tRow.append(createIcon(opt.icon), tSpan);

      const dRow = document.createElement("div");
      dRow.className = "mode-radio-desc";
      dRow.textContent = opt.desc;
      textCol.append(tRow, dRow);

      cardLabel.append(radio, textCol);
      modeSet.appendChild(cardLabel);
    }

    const aiBox = document.createElement("div");
    aiBox.className = "setup-ai-subbox";
    aiBox.dataset.role = "ai-agent-section";

    const agentField = document.createElement("div");
    agentField.className = "setup-field";
    const agentLabel = document.createElement("label");
    agentLabel.className = "setup-label";
    agentLabel.setAttribute("for", "hc-agent-select");
    agentLabel.textContent = "Discovered Conversation Agents";

    const agentSelect = document.createElement("select");
    agentSelect.id = "hc-agent-select";
    agentSelect.name = "agent_select";
    for (const ag of agents) {
      const o = document.createElement("option");
      o.value = String(ag.id);
      const tag = ag.kind === "llm" ? "LLM Agent" : "Non-LLM Intent Pipeline";
      o.textContent = `${String(ag.name || ag.id)} — ${tag} (${String(ag.id)})`;
      agentSelect.appendChild(o);
    }
    const customOpt = document.createElement("option");
    customOpt.value = "__custom__";
    customOpt.textContent = "Enter Custom Conversation Agent ID…";
    agentSelect.appendChild(customOpt);
    agentSelect.value = initialSelectVal;
    agentField.append(agentLabel, agentSelect);
    aiBox.appendChild(agentField);

    const customAgentWrap = document.createElement("div");
    customAgentWrap.className = "setup-field";
    customAgentWrap.hidden = initialSelectVal !== "__custom__";
    const customAgentLbl = document.createElement("label");
    customAgentLbl.className = "setup-label";
    customAgentLbl.setAttribute("for", "hc-agent-custom");
    customAgentLbl.textContent = "Custom Conversation Agent ID";
    const customAgentInput = document.createElement("input");
    customAgentInput.type = "text";
    customAgentInput.id = "hc-agent-custom";
    customAgentInput.name = "custom_agent_id";
    customAgentInput.placeholder = "conversation.ollama_llama3";
    customAgentInput.setAttribute("autocorrect", "off");
    customAgentInput.setAttribute("autocapitalize", "none");
    customAgentInput.spellcheck = false;
    customAgentInput.value = initialSelectVal === "__custom__" ? curAgent : "";
    customAgentWrap.append(customAgentLbl, customAgentInput);
    aiBox.appendChild(customAgentWrap);

    const testRow = document.createElement("div");
    testRow.className = "setup-test-row";
    const testBtn = document.createElement("button");
    testBtn.type = "button";
    testBtn.className = "setup-secondary-btn";
    testBtn.dataset.haptic = "light";
    const testBtnTxt = document.createElement("span");
    testBtnTxt.textContent = "Test Agent Connection";
    testBtn.append(createIcon("mdi:connection"), testBtnTxt);

    const testStatus = document.createElement("div");
    testStatus.className = "setup-status-msg";
    testStatus.setAttribute("role", "status");
    testStatus.setAttribute("aria-live", "polite");
    testStatus.hidden = true;

    const resolveChosenAgentId = () =>
      agentSelect.value === "__custom__"
        ? customAgentInput.value.trim()
        : agentSelect.value.trim();

    agentSelect.addEventListener("change", () => {
      customAgentWrap.hidden = agentSelect.value !== "__custom__";
      testStatus.hidden = true;
    });

    testBtn.addEventListener("click", async () => {
      const candidate = resolveChosenAgentId();
      if (!candidate) {
        testStatus.hidden = false;
        testStatus.dataset.tone = "error";
        testStatus.textContent = "Select or enter a Conversation Agent ID first.";
        this._haptic("warning");
        return;
      }
      testBtn.disabled = true;
      testStatus.hidden = false;
      testStatus.dataset.tone = "info";
      testStatus.textContent = `Testing ${candidate}…`;
      const res = await this._invokeBackendAction("test_conversation_agent", {
        conversation_agent_id: candidate,
      });
      testBtn.disabled = false;
      const meta = res?.meta || {};
      if (meta.ok) {
        this._haptic("success");
        testStatus.dataset.tone = "success";
        testStatus.textContent = `Connected! Reply: "${String(meta.sample || "Ready")}"`;
      } else {
        this._haptic("warning");
        testStatus.dataset.tone = "error";
        testStatus.textContent = String(
          meta.error || "Could not reach agent. Check Settings -> Devices & Services."
        );
      }
    });

    testRow.append(testBtn, testStatus);
    aiBox.appendChild(testRow);
    modeSet.appendChild(aiBox);
    bodyEl.appendChild(modeSet);

    // 3. The House Narrator & Banter Pacing
    const voiceSet = document.createElement("fieldset");
    voiceSet.className = "setup-fieldset";
    const voiceLegend = document.createElement("legend");
    voiceLegend.className = "setup-legend";
    voiceLegend.textContent = "3. The House Narrator & Banter Pacing";
    voiceSet.appendChild(voiceLegend);

    const houseField = document.createElement("div");
    houseField.className = "setup-field";
    const houseLbl = document.createElement("label");
    houseLbl.className = "setup-label";
    houseLbl.setAttribute("for", "hc-house-name");
    houseLbl.textContent = "Household Name (Narrator Display Name in Group Chat)";
    const houseInput = document.createElement("input");
    houseInput.type = "text";
    houseInput.id = "hc-house-name";
    houseInput.name = "house_name";
    houseInput.maxLength = 60;
    houseInput.value = curHouseName;
    houseField.append(houseLbl, houseInput);
    voiceSet.appendChild(houseField);

    const personaField = document.createElement("div");
    personaField.className = "setup-field";
    const personaLbl = document.createElement("label");
    personaLbl.className = "setup-label";
    personaLbl.setAttribute("for", "hc-persona-select");
    personaLbl.textContent = "House Narrator Voice (First-Person Household Personality)";
    const personaSelect = document.createElement("select");
    personaSelect.id = "hc-persona-select";
    personaSelect.name = "narrator_persona";
    personaField.append(personaLbl, personaSelect);
    voiceSet.appendChild(personaField);

    const customPromptWrap = document.createElement("div");
    customPromptWrap.className = "setup-field";
    const customPromptLbl = document.createElement("label");
    customPromptLbl.className = "setup-label";
    customPromptLbl.setAttribute("for", "hc-custom-prompt");
    customPromptLbl.textContent = "Custom House Voice Prompt (max 350 chars)";
    const customPromptArea = document.createElement("textarea");
    customPromptArea.id = "hc-custom-prompt";
    customPromptArea.name = "custom_persona_prompt";
    customPromptArea.rows = 2;
    customPromptArea.maxLength = 350;
    customPromptArea.placeholder =
      "Example: Speak in first person as a cozy 1920s craftsman bungalow refereeing rowdy appliances…";
    customPromptArea.value = curCustomPrompt;
    customPromptWrap.append(customPromptLbl, customPromptArea);
    voiceSet.appendChild(customPromptWrap);

    const chimeRow = document.createElement("label");
    chimeRow.className = "setup-checkbox-row";
    chimeRow.setAttribute("for", "hc-chime-in");
    const chimeInput = document.createElement("input");
    chimeInput.type = "checkbox";
    chimeInput.id = "hc-chime-in";
    chimeInput.name = "chronicle_chime_in";
    chimeInput.checked = curChimeIn;
    const chimeTxt = document.createElement("span");
    chimeTxt.textContent =
      "Allow The House itself to chime in and moderate appliance arguments";
    chimeRow.append(chimeInput, chimeTxt);
    voiceSet.appendChild(chimeRow);

    const pacingGrid = document.createElement("div");
    pacingGrid.className = "pacing-grid";
    const buildNumberField = (id, labelTxt, val, min, max) => {
      const wrap = document.createElement("div");
      wrap.className = "setup-field";
      const lbl = document.createElement("label");
      lbl.className = "setup-label";
      lbl.setAttribute("for", id);
      lbl.textContent = labelTxt;
      const inp = document.createElement("input");
      inp.type = "number";
      inp.id = id;
      inp.min = String(min);
      inp.max = String(max);
      inp.value = String(val);
      wrap.append(lbl, inp);
      return wrap;
    };
    pacingGrid.append(
      buildNumberField("hc-daily-cap", "Daily LLM Cap (5–200)", curDailyCap, 5, 200),
      buildNumberField("hc-global-cd", "Global Cooldown (min)", curGlobalCd, 1, 240),
      buildNumberField("hc-entity-cd", "Per-Appliance Cooldown (min)", curEntityCd, 1, 1440),
      buildNumberField("hc-batch-sec", "Scene Batch Window (sec)", curBatchSec, 10, 300),
      buildNumberField("hc-timeout-sec", "LLM Timeout (sec, 3–30)", curTimeoutSec, 3, 30)
    );
    voiceSet.appendChild(pacingGrid);

    bodyEl.appendChild(voiceSet);

    const syncModeDependentFields = () => {
      const selectedMode =
        bodyEl.querySelector('input[name="operating_mode"]:checked')?.value || "lite";
      aiBox.dataset.inactive = String(selectedMode !== "full");
      const opts = selectedMode === "full" ? FULL_PERSONA_OPTIONS : LITE_PERSONA_OPTIONS;
      const prevVal = personaSelect.value || curPersona;
      personaSelect.replaceChildren();
      for (const p of opts) {
        const o = document.createElement("option");
        o.value = p.value;
        o.textContent = p.label;
        personaSelect.appendChild(o);
      }
      personaSelect.value = opts.some((p) => p.value === prevVal) ? prevVal : "observant_home";
      customPromptWrap.hidden = selectedMode !== "full" || personaSelect.value !== "custom";
    };

    for (const r of modeSet.querySelectorAll('input[name="operating_mode"]')) {
      r.addEventListener("change", syncModeDependentFields);
    }
    personaSelect.addEventListener("change", () => {
      const selectedMode =
        bodyEl.querySelector('input[name="operating_mode"]:checked')?.value || "lite";
      customPromptWrap.hidden = selectedMode !== "full" || personaSelect.value !== "custom";
    });
    syncModeDependentFields();

    const errBox = document.createElement("div");
    errBox.className = "setup-status-msg";
    errBox.dataset.role = "setup-form-error";
    errBox.dataset.tone = "error";
    errBox.setAttribute("role", "alert");
    errBox.hidden = true;
    bodyEl.appendChild(errBox);

    this._mountSetupEntityPicker();
    this._refreshSetupCastRosterDOM();
  }

  async _handleSetupFormSubmit(event) {
    event.preventDefault();
    if (this._setupSubmitting) return;
    const dlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    const bodyEl = dlg?.querySelector('[data-role="setup-modal-body"]');
    const errBox = dlg?.querySelector('[data-role="setup-form-error"]');
    const confirmBtn = dlg?.querySelector('[data-modal-action="confirm"]');
    if (!dlg || !bodyEl) return;

    const selectedMode =
      bodyEl.querySelector('input[name="operating_mode"]:checked')?.value || "lite";
    const agentSelect = bodyEl.querySelector("#hc-agent-select");
    const customInput = bodyEl.querySelector("#hc-agent-custom");
    const chosenAgent =
      agentSelect?.value === "__custom__"
        ? String(customInput?.value || "").trim()
        : String(agentSelect?.value || "").trim();

    if (selectedMode === "full" && !chosenAgent) {
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent =
          "Pick an Assist or Local LLM Conversation Agent, or select Built-in Local Banter.";
      }
      this._haptic("warning");
      return;
    }

    const houseName = String(bodyEl.querySelector("#hc-house-name")?.value || "").trim();
    const persona = String(
      bodyEl.querySelector("#hc-persona-select")?.value || "observant_home"
    );
    const customPrompt = String(bodyEl.querySelector("#hc-custom-prompt")?.value || "").trim();
    const chimeIn = Boolean(bodyEl.querySelector("#hc-chime-in")?.checked);
    const autoCast = Boolean(bodyEl.querySelector("#hc-auto-cast")?.checked);
    const dailyCap = Number(bodyEl.querySelector("#hc-daily-cap")?.value) || 40;
    const globalCd = Number(bodyEl.querySelector("#hc-global-cd")?.value) || 15;
    const entityCd = Number(bodyEl.querySelector("#hc-entity-cd")?.value) || 30;
    const batchSec = Number(bodyEl.querySelector("#hc-batch-sec")?.value) || 45;
    const timeoutSec = Number(bodyEl.querySelector("#hc-timeout-sec")?.value) || 15;

    const trackedIds = [];
    const entityAliases = {};
    const customCastMembers = [];

    for (const item of this._setupDraftCast.slice(0, MAX_CAST_PERSONALITIES)) {
      const eid = String(item.entity_id || "").trim();
      if (!eid) continue;
      trackedIds.push(eid);
      const cleanName = String(item.name || "").trim();
      const defaultName = String(item.default_name || "").trim();
      const cleanPersona = String(item.persona || "").trim();
      const cleanRivals = String(item.custom_rivals || "")
        .trim()
        .slice(0, MAX_CAST_RIVALS_CHARS);
      if (cleanName) {
        entityAliases[eid] = cleanName;
      }
      const hasCustomName = Boolean(
        cleanName && (!defaultName || cleanName !== defaultName)
      );
      const customRole = String(item.custom_role || "").trim();
      const customAvatar = String(item.custom_avatar || "").trim();
      const customAccent = String(item.custom_accent_color || "").trim();
      if (
        cleanPersona ||
        cleanRivals ||
        hasCustomName ||
        customRole ||
        customAvatar ||
        customAccent
      ) {
        const overrideEntry = {
          entity_id: eid,
          name: cleanName || defaultName || eid,
        };
        if (cleanPersona) overrideEntry.persona = cleanPersona;
        if (cleanRivals) overrideEntry.rivals = cleanRivals;
        if (customRole) overrideEntry.role = customRole;
        if (customAvatar) overrideEntry.avatar = customAvatar;
        if (customAccent) overrideEntry.accent_color = customAccent;
        customCastMembers.push(overrideEntry);
      }
    }

    const payload = {
      house_name: houseName || "The House",
      operating_mode: selectedMode,
      conversation_agent_id: selectedMode === "full" ? chosenAgent : "",
      narrator_persona: persona,
      custom_persona_prompt: customPrompt,
      chronicle_chime_in: chimeIn,
      auto_cast_appliances: autoCast,
      tracked_entity_ids: trackedIds,
      entity_aliases: entityAliases,
      cast_members: customCastMembers,
      daily_llm_cap: dailyCap,
      global_banter_cooldown_min: globalCd,
      per_entity_cooldown_min: entityCd,
      batch_window_sec: batchSec,
      llm_timeout_sec: timeoutSec,
    };

    this._setupSubmitting = true;
    if (confirmBtn) confirmBtn.disabled = true;
    if (errBox) errBox.hidden = true;
    this._expectHapticConfirmation("configure_chronicle_setup");

    try {
      if (this._hass && typeof this._hass.callWS === "function") {
        const res = await this._hass.callWS({
          type: `${DOMAIN}/mutate`,
          action: "configure_chronicle_setup",
          payload,
          op_id: `setup_${Date.now()}`,
        });
        if (res && res.state && res.state.house) {
          this._handleIncomingBackendState(res.state);
        }
      } else {
        // Offline / static demo fallback
        const nextCast = this._setupDraftCast.map((m) => ({
          entity_id: m.entity_id,
          name: m.name || m.default_name,
          inferred_role: m.inferred_role || m.role,
          role: m.custom_role || m.role,
          custom_role: m.custom_role || "",
          persona: m.persona || m.default_persona,
          rivals:
            m.custom_rivals ||
            computeClientAutoRivals(
              m.custom_role || m.role,
              this._setupDraftCast,
              m.entity_id
            ),
          custom_rivals: m.custom_rivals || "",
          avatar: m.custom_avatar || m.assigned_icon || m.avatar,
          assigned_icon: m.assigned_icon || m.avatar,
          custom_avatar: m.custom_avatar || "",
          accent_color: m.accent_color,
          source:
            m.custom_role || m.persona || m.custom_rivals || m.custom_avatar
              ? "custom"
              : "auto",
        }));
        const curState = deepClone(this._resolveEffectiveState());
        curState.house = {
          ...(curState.house || {}),
          name: payload.house_name,
          operating_mode: payload.operating_mode,
          narrator_persona: payload.narrator_persona,
          cast_count: nextCast.length,
        };
        curState.setup = {
          ...(curState.setup || {}),
          operating_mode: payload.operating_mode,
          narrator_persona: payload.narrator_persona,
          tracked_entities: Object.fromEntries(
            nextCast.map((c) => [c.entity_id, c.name])
          ),
          cast_members: nextCast,
          custom_cast_members: customCastMembers,
        };
        this._chronicleState = curState;
        this._backendHydrated = true;
      }
      this._setupSubmitting = false;
      if (confirmBtn) confirmBtn.disabled = false;
      this._confirmPendingHaptic("configure_chronicle_setup", "success");
      this._teardownModalHaSelectors();
      dlg.close();
      this._renderContent();
      this._showTransientBanner(
        `Saved ${trackedIds.length} group-chat personalities (${
          selectedMode === "full" ? "Assist / LLM Mode" : "Built-in Local Mode"
        })!`,
        "success"
      );
    } catch (err) {
      this._setupSubmitting = false;
      if (confirmBtn) confirmBtn.disabled = false;
      this._pendingHaptics.delete("configure_chronicle_setup");
      this._haptic("failure");
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = String(
          err?.message || "Could not save setup. Verify your Conversation Agent is running."
        );
      }
    }
  }

  /* ------------------------------ DOM & Rendering -------------------------- */

  _buildShadowDOM() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          min-width: 0;
          --hc-primary: var(--primary-color, #03a9f4);
          --hc-on-primary: var(--text-primary-color, #ffffff);
          --hc-bg: var(--ha-card-background, var(--card-background-color, #ffffff));
          --hc-surface: var(--secondary-background-color, #f5f5f5);
          --hc-text: var(--primary-text-color, #212121);
          --hc-muted: var(--secondary-text-color, #727272);
          --hc-border: var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.12)));
          --hc-success: var(--success-color, #43a047);
          --hc-warn: var(--warning-color, #ffa600);
          --hc-error: var(--error-color, #db4437);
          --hc-info: var(--info-color, #039be5);
          font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, Noto, system-ui, -apple-system, sans-serif));
        }
        :host([hidden]) {
          display: none !important;
        }
        :host([data-fullscreen="true"]) {
          display: block;
          width: 100%;
          height: 100%;
        }
        ha-card {
          position: relative;
          overflow: hidden;
          min-width: 0;
          min-height: 180px;
          border-radius: var(--ha-card-border-radius, 12px);
          background: var(--hc-bg);
          color: var(--hc-text);
        }
        :host([data-fullscreen="true"]) ha-card {
          width: 100%;
          height: 100%;
          border-radius: 0;
          border: none;
          box-shadow: none;
        }
        ha-icon {
          --mdc-icon-size: 18px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .viewport {
          position: relative;
          width: 100%;
          height: 620px;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          overflow: hidden;
        }
        :host([data-fullscreen="true"]) .viewport {
          width: 100%;
          height: calc(100vh - var(--header-height, 0px));
          height: calc(100dvh - var(--header-height, 0px));
          min-height: 100%;
        }
        :host([data-picker-preview="true"]) .viewport {
          height: 180px !important;
          min-height: 180px;
        }
        :host([data-picker-preview="true"]) .card-shell,
        :host([data-picker-preview="true"]) .settings-gear-btn {
          display: none !important;
        }
        .picker-preview {
          display: none;
          position: absolute;
          inset: 0;
          background: var(--hc-bg);
          color: var(--hc-primary);
          pointer-events: none;
        }
        :host([data-picker-preview="true"]) .picker-preview {
          display: flex;
        }
        .picker-preview svg {
          width: 100%;
          height: 100%;
          display: block;
        }
        .picker-badge {
          position: absolute;
          inset-inline-start: 14px;
          bottom: 12px;
          max-width: calc(100% - 28px);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--hc-surface);
          background: color-mix(in srgb, var(--hc-primary) 12%, var(--hc-bg));
          border: 1px solid var(--hc-border);
          color: var(--hc-text);
          font-size: 12px;
          font-weight: 600;
        }
        .card-shell {
          position: relative;
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          min-width: 0;
        }
        .hero-header {
          padding: 11px 56px 10px 14px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-surface);
          background: linear-gradient(
            135deg,
            color-mix(in srgb, var(--hc-primary) 9%, var(--hc-bg)) 0%,
            color-mix(in srgb, var(--hc-info) 4%, var(--hc-bg)) 100%
          );
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          column-gap: 10px;
          row-gap: 7px;
          align-items: center;
          flex-shrink: 0;
        }
        .hero-header[data-gear-visible="false"] {
          padding-inline-end: 14px;
        }
        .hero-header[hidden],
        .sub-toolbar[hidden],
        .cast-bar-wrap[hidden],
        .status-banner[hidden],
        .jump-latest-btn[hidden] {
          display: none !important;
        }
        .sub-toolbar {
          padding: 6px 56px 6px 12px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-surface);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-shrink: 0;
        }
        .sub-toolbar[data-gear-visible="false"] {
          padding-inline-end: 12px;
        }
        .sub-toolbar-left {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .hero-title-group {
          grid-column: 1;
          grid-row: 1;
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .house-crest-btn,
        .house-crest-badge {
          appearance: none;
          width: 36px;
          height: 36px;
          border-radius: 11px;
          border: 1px solid color-mix(in srgb, var(--hc-primary) 35%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 14%, var(--hc-bg));
          color: var(--hc-primary);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-sizing: border-box;
        }
        .house-crest-btn {
          cursor: pointer;
          transition: background-color 0.15s ease;
        }
        .house-crest-btn:hover {
          background: color-mix(in srgb, var(--hc-primary) 22%, var(--hc-bg));
        }
        .house-crest-badge {
          cursor: default;
        }
        .hero-titles {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .card-main-title {
          font-size: 15px;
          font-weight: 700;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .house-subtitle {
          font-size: 11.5px;
          color: var(--hc-muted);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .hero-controls {
          grid-column: 1;
          grid-row: 2;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .prompt-initiate-btn {
          appearance: none;
          grid-column: 2;
          grid-row: 1 / span 2;
          justify-self: end;
          align-self: center;
          width: 56px;
          height: 56px;
          padding: 0;
          border-radius: 15px;
          border: 1.5px solid color-mix(in srgb, var(--hc-primary) 42%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 14%, var(--hc-bg));
          color: var(--hc-primary);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          box-sizing: border-box;
          transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
        }
        .prompt-initiate-btn ha-icon {
          --mdc-icon-size: 26px;
        }
        .prompt-initiate-btn:hover:not(:disabled) {
          background: color-mix(in srgb, var(--hc-primary) 22%, var(--hc-bg));
          border-color: var(--hc-primary);
        }
        .prompt-initiate-btn:active:not(:disabled) {
          transform: scale(0.97);
        }
        .prompt-initiate-btn:disabled {
          opacity: 0.45;
          cursor: progress;
        }
        .prompt-initiate-btn.compact {
          grid-column: auto;
          grid-row: auto;
          width: 36px;
          height: 36px;
          border-radius: 11px;
        }
        .prompt-initiate-btn.compact ha-icon {
          --mdc-icon-size: 19px;
        }
        @media (max-width: 370px) {
          .prompt-initiate-btn:not(.compact) {
            width: 52px;
            height: 52px;
            border-radius: 14px;
          }
          .prompt-initiate-btn:not(.compact) ha-icon {
            --mdc-icon-size: 24px;
          }
        }
        .meta-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-bg);
          color: var(--hc-muted);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .meta-pill-toggle {
          appearance: none;
          cursor: pointer;
          padding-inline-end: 7px;
          transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
        }
        .meta-pill-toggle:hover {
          color: var(--hc-text);
          border-color: color-mix(in srgb, var(--hc-primary) 45%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 7%, var(--hc-bg));
        }
        .meta-pill-toggle[data-active="true"] {
          color: var(--hc-text);
          border-color: color-mix(in srgb, var(--hc-primary) 52%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 13%, var(--hc-bg));
        }
        .meta-pill[data-tone="active"] {
          color: var(--hc-text);
          border-color: color-mix(in srgb, var(--hc-success) 45%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-success) 10%, var(--hc-bg));
        }
        .meta-pill ha-icon {
          --mdc-icon-size: 13px;
          color: var(--state-icon-color, var(--hc-primary));
        }
        .meta-pill ha-icon.pill-chevron {
          --mdc-icon-size: 14px;
          margin-inline-start: 1px;
          color: var(--hc-muted);
        }
        .meta-pill-toggle:hover ha-icon.pill-chevron,
        .meta-pill-toggle[data-active="true"] ha-icon.pill-chevron {
          color: var(--hc-primary);
        }
        .meta-pill[data-tone="active"] ha-icon {
          color: var(--hc-success);
        }
        .icon-action-btn {
          position: relative;
          appearance: none;
          width: 34px;
          height: 34px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          border: none;
          background: transparent;
          color: var(--hc-muted);
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .icon-action-btn:hover {
          color: var(--hc-text);
          background: color-mix(in srgb, var(--hc-text) 8%, transparent);
        }
        .icon-action-btn[data-active="true"] {
          color: var(--hc-primary);
          background: color-mix(in srgb, var(--hc-primary) 14%, transparent);
        }
        .icon-action-btn:disabled {
          opacity: 0.45;
          cursor: progress;
        }
        .icon-action-btn.subtle {
          width: 26px;
          height: 26px;
        }
        .icon-count-pip {
          position: absolute;
          top: 1px;
          inset-inline-end: 0;
          min-width: 14px;
          height: 14px;
          padding: 0 3px;
          border-radius: 999px;
          background: var(--hc-primary);
          color: var(--hc-on-primary);
          font-size: 9.5px;
          font-weight: 700;
          line-height: 14px;
          text-align: center;
          font-variant-numeric: tabular-nums;
          box-sizing: border-box;
          pointer-events: none;
        }
        .cast-bar-wrap {
          padding: 8px 12px 9px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-bg);
          flex-shrink: 0;
        }
        .cast-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
          gap: 6px;
          width: 100%;
          box-sizing: border-box;
        }
        .cast-pill {
          appearance: none;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 9px 5px 7px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          color: var(--hc-muted);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          text-align: start;
          transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
        }
        .cast-pill ha-icon {
          --mdc-icon-size: 14px;
          color: var(--hc-muted);
          flex-shrink: 0;
        }
        .cast-pill[data-status="active"] {
          background: color-mix(in srgb, var(--hc-success) 16%, var(--hc-bg));
          border-color: color-mix(in srgb, var(--hc-success) 55%, var(--hc-border));
          color: var(--hc-text);
        }
        .cast-pill[data-status="active"] ha-icon {
          color: var(--hc-success);
        }
        .cast-pill[data-status="unavailable"] {
          background: color-mix(in srgb, var(--hc-warn) 12%, var(--hc-surface));
          border: 1px dashed color-mix(in srgb, var(--hc-warn) 48%, var(--hc-border));
          color: var(--hc-muted);
        }
        .cast-pill[data-status="unavailable"] ha-icon {
          color: var(--hc-warn);
        }
        .cast-pill:hover {
          border-color: var(--hc-primary);
          color: var(--hc-text);
        }
        .cast-pill[data-status="active"]:hover {
          border-color: var(--hc-success);
          background: color-mix(in srgb, var(--hc-success) 22%, var(--hc-bg));
        }
        .cast-pill-name {
          min-width: 0;
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .status-banner {
          padding: 6px 12px 6px 14px;
          font-size: 11.5px;
          font-weight: 600;
          background: color-mix(in srgb, var(--hc-info) 13%, var(--hc-bg));
          color: var(--hc-text);
          border-bottom: 1px solid var(--hc-border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-shrink: 0;
        }
        .status-banner[data-tone="success"] {
          background: color-mix(in srgb, var(--hc-success) 15%, var(--hc-bg));
        }
        .status-banner[data-tone="warn"] {
          background: color-mix(in srgb, var(--hc-warn) 15%, var(--hc-bg));
        }
        .status-banner-text {
          flex: 1;
          min-width: 0;
        }
        .banner-undo-btn {
          appearance: none;
          width: 28px;
          height: 28px;
          padding: 0;
          border-radius: 50%;
          border: 1px solid color-mix(in srgb, var(--hc-primary) 42%, var(--hc-border));
          background: var(--hc-bg);
          color: var(--hc-primary);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 0.15s ease;
        }
        .banner-undo-btn ha-icon {
          --mdc-icon-size: 15px;
        }
        .banner-undo-btn:hover {
          background: color-mix(in srgb, var(--hc-primary) 12%, var(--hc-bg));
        }
        .feed-stage {
          position: relative;
          flex: 1;
          min-height: 0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .chat-feed {
          flex: 1;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          padding: 12px 14px 18px;
          display: flex;
          flex-direction: column;
          gap: 11px;
          min-height: 0;
        }
        .hidden-moderation-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px dashed color-mix(in srgb, var(--hc-primary) 42%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 7%, var(--hc-surface));
          color: var(--hc-muted);
          font-size: 11.5px;
          font-weight: 600;
          flex-shrink: 0;
        }
        .hidden-moderation-copy {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
        }
        .hidden-moderation-copy ha-icon {
          --mdc-icon-size: 15px;
          color: var(--hc-primary);
        }
        .onboarding-callout {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 9px 11px;
          border-radius: 11px;
          border: 1px solid color-mix(in srgb, var(--hc-primary) 34%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 8%, var(--hc-bg));
          flex-shrink: 0;
        }
        .onboarding-copy {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          min-width: 0;
          flex: 1;
          font-size: 12px;
          line-height: 1.4;
          color: var(--hc-text);
        }
        .onboarding-copy ha-icon {
          color: var(--hc-primary);
          margin-top: 1px;
        }
        .onboarding-actions {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          flex-shrink: 0;
        }
        .chat-thread {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .thread-trigger-row {
          display: flex;
          justify-content: center;
          margin: 2px 0 1px;
        }
        .thread-trigger-pill {
          appearance: none;
          font: inherit;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          max-width: 100%;
          padding: 3px 11px;
          border-radius: 999px;
          background: var(--hc-surface);
          border: 1px solid var(--hc-border);
          color: var(--hc-muted);
          font-size: 10.5px;
          font-weight: 600;
          cursor: pointer;
          text-align: start;
          transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
        }
        .thread-trigger-pill:hover {
          color: var(--hc-text);
          border-color: color-mix(in srgb, var(--hc-primary) 50%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 10%, var(--hc-surface));
        }
        .thread-trigger-pill ha-icon {
          --mdc-icon-size: 12px;
          color: var(--hc-primary);
          flex-shrink: 0;
        }
        .thread-trigger-text {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .chat-msg {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          min-width: 0;
        }
        .chat-msg[data-dismissed="true"] {
          opacity: 0.74;
        }
        .chat-msg[data-dismissed="true"] .chat-bubble {
          border-style: dashed;
          border-color: color-mix(in srgb, var(--hc-warn) 45%, var(--hc-border));
        }
        .chat-avatar-btn {
          appearance: none;
          padding: 0;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 15%, var(--hc-bg));
          border: 1.5px solid var(--avatar-accent, var(--hc-primary));
          color: var(--avatar-accent, var(--hc-primary));
          cursor: pointer;
          flex-shrink: 0;
          margin-top: 2px;
          box-sizing: border-box;
        }
        .chat-avatar-person-static {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-info)) 15%, var(--hc-bg));
          border: 1.5px solid var(--avatar-accent, var(--hc-info));
          color: var(--avatar-accent, var(--hc-info));
          flex-shrink: 0;
          margin-top: 2px;
          box-sizing: border-box;
        }
        .chat-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 50%;
          display: block;
        }
        .chat-avatar-static {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--hc-primary) 16%, var(--hc-bg));
          border: 1.5px solid color-mix(in srgb, var(--hc-primary) 45%, var(--hc-border));
          color: var(--hc-primary);
          flex-shrink: 0;
          margin-top: 2px;
        }
        .chat-bubble {
          flex: 1;
          min-width: 0;
          padding: 8px 11px 9px;
          border-radius: 4px 13px 13px 13px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .chat-msg[data-sender="chronicle"] .chat-bubble {
          border-radius: 12px;
          border-color: color-mix(in srgb, var(--hc-primary) 34%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 8%, var(--hc-surface));
        }
        .chat-msg[data-sender="person"] .chat-bubble {
          border-color: color-mix(in srgb, var(--hc-info) 42%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-info) 9%, var(--hc-surface));
        }
        .chat-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          min-width: 0;
        }
        .chat-sender-wrap {
          display: flex;
          align-items: baseline;
          gap: 6px;
          min-width: 0;
          overflow: hidden;
        }
        .chat-sender-btn,
        .chat-sender-label {
          font: inherit;
          font-size: 12px;
          font-weight: 700;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .chat-sender-btn {
          appearance: none;
          padding: 0;
          border: none;
          background: transparent;
          cursor: pointer;
          text-align: start;
        }
        .chat-sender-btn:hover {
          color: var(--avatar-accent, var(--hc-primary));
        }
        .chat-role-badge {
          font-size: 10.5px;
          font-weight: 600;
          color: var(--hc-muted);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .chat-right-meta {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          flex-shrink: 0;
        }
        .chat-time {
          font-size: 10.5px;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
        }
        .chat-text {
          font-size: 13px;
          line-height: 1.44;
          color: var(--hc-text);
          word-break: break-word;
        }
        .empty-note {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 14px;
          border-radius: 11px;
          border: 1px dashed var(--hc-border);
          color: var(--hc-muted);
          font-size: 12.5px;
        }
        .empty-note-left {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }
        .jump-latest-btn {
          position: absolute;
          top: 12px;
          inset-inline-end: 16px;
          z-index: 4;
          appearance: none;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          border: 1px solid color-mix(in srgb, var(--hc-primary) 45%, var(--hc-border));
          background: var(--hc-bg);
          color: var(--hc-primary);
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .house-crest-btn:focus-visible,
        .prompt-initiate-btn:focus-visible,
        .meta-pill-toggle:focus-visible,
        .icon-action-btn:focus-visible,
        .cast-pill:focus-visible,
        .banner-undo-btn:focus-visible,
        .thread-trigger-pill:focus-visible,
        .chat-avatar-btn:focus-visible,
        .chat-sender-btn:focus-visible,
        .jump-latest-btn:focus-visible,
        .settings-gear-btn:focus-visible,
        .drawer-close-btn:focus-visible {
          outline: 2px solid var(--hc-primary);
          outline-offset: 2px;
        }

        /* -------------------- Live Settings Drawer ----------------------- */
        .settings-gear-btn {
          position: absolute;
          top: 11px;
          inset-inline-end: 12px;
          z-index: 5;
          width: 34px;
          height: 34px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid var(--hc-border);
          border-radius: 50%;
          background: var(--hc-bg);
          color: var(--hc-muted);
          cursor: pointer;
          opacity: 0.78;
          transition: opacity 0.2s ease, background-color 0.2s ease, color 0.2s ease;
        }
        .settings-gear-btn[hidden] {
          display: none !important;
        }
        ha-card:hover .settings-gear-btn,
        .settings-gear-btn:focus-visible,
        .settings-gear-btn[data-active="true"] {
          opacity: 1;
          color: var(--hc-text);
          background: var(--hc-surface);
        }
        .drawer-backdrop {
          position: absolute;
          inset: 0;
          z-index: 10;
          background: rgba(0, 0, 0, 0.45);
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.2s ease;
        }
        .drawer-backdrop[data-open="true"] {
          opacity: 1;
          pointer-events: auto;
        }
        .settings-drawer {
          position: absolute;
          top: 0;
          inset-inline-end: -340px;
          bottom: 0;
          z-index: 11;
          width: min(320px, 88%);
          max-height: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          background: var(--hc-bg);
          color: var(--hc-text);
          border-inline-start: 1px solid var(--hc-border);
          box-shadow: none;
          pointer-events: none;
          visibility: hidden;
          transform: none;
          transition: inset-inline-end 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0.22s;
        }
        .settings-drawer[data-open="true"] {
          inset-inline-end: 0;
          transform: none;
          box-shadow: -8px 0 28px rgba(0, 0, 0, 0.2);
          pointer-events: auto;
          visibility: visible;
          transition: inset-inline-end 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0s;
        }
        .drawer-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 14px;
          border-bottom: 1px solid var(--hc-border);
        }
        .drawer-title {
          font-size: 14px;
          font-weight: 600;
          color: var(--hc-text);
        }
        .drawer-close-btn {
          appearance: none;
          width: 32px;
          height: 32px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: none;
          background: transparent;
          color: var(--hc-muted);
          padding: 0;
          border-radius: 50%;
          cursor: pointer;
        }
        .drawer-close-btn:hover {
          color: var(--hc-text);
          background: var(--hc-surface);
        }
        .drawer-body {
          flex: 1;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          padding: 12px 14px 16px;
        }

        /* ---------------- Native Top-Layer Dialog (MODAL-*) -------------- */
        dialog.ha-modal {
          box-sizing: border-box;
          padding: 0;
          margin: auto;
          width: min(580px, calc(100vw - 32px));
          max-width: min(580px, calc(100vw - 32px));
          max-height: min(88vh, calc(100dvh - 32px));
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.12)));
          border-radius: var(--ha-dialog-border-radius, var(--ha-card-border-radius, 16px));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-text-color, #212121);
          box-shadow: var(--ha-card-box-shadow, 0 16px 48px rgba(0, 0, 0, 0.28));
          overflow: hidden;
          overscroll-behavior: contain;
        }
        @media (min-width: 601px) {
          dialog.ha-modal.ha-confirm-modal {
            width: min(430px, calc(100vw - 32px));
            max-width: min(430px, calc(100vw - 32px));
          }
          dialog.ha-modal.ha-sub-modal {
            width: min(520px, calc(100vw - 40px));
            max-width: min(520px, calc(100vw - 40px));
          }
        }
        .confirm-warning-box {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          padding: 12px 13px;
          border-radius: 10px;
          border: 1px solid color-mix(in srgb, var(--warning-color, #ffa600) 45%, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: color-mix(in srgb, var(--warning-color, #ffa600) 10%, var(--secondary-background-color, #f5f5f5));
          font-size: 13px;
          line-height: 1.45;
          color: var(--primary-text-color, #212121);
        }
        .confirm-warning-box ha-icon {
          --mdc-icon-size: 20px;
          color: var(--warning-color, #ffa600);
          margin-top: 1px;
        }
        dialog.ha-modal[open] {
          display: flex;
          flex-direction: column;
        }
        dialog.ha-modal::backdrop {
          background: var(--mdc-dialog-scrim-color, rgba(0, 0, 0, 0.6));
          overflow: hidden;
          overscroll-behavior: contain;
        }
        @media (max-width: 600px) {
          dialog.ha-modal {
            width: 100vw;
            max-width: 100vw;
            height: 100vh;
            height: 100dvh;
            max-height: 100dvh;
            margin: 0;
            border: none;
            border-radius: 0;
            box-shadow: none;
            padding-top: env(safe-area-inset-top, 0px);
            padding-bottom: env(safe-area-inset-bottom, 0px);
            padding-left: env(safe-area-inset-left, 0px);
            padding-right: env(safe-area-inset-right, 0px);
          }
        }
        .ha-modal-surface {
          display: flex;
          flex-direction: column;
          width: 100%;
          height: 100%;
          min-height: 0;
          overflow: hidden;
        }
        .ha-modal-header {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
          min-height: 56px;
          padding: 8px 12px;
          border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          flex-shrink: 0;
        }
        .ha-modal-title {
          flex: 1;
          min-width: 0;
          margin: 0;
          font-size: 16px;
          font-weight: 600;
          color: var(--primary-text-color, #212121);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .ha-modal-actions {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .ha-modal-icon-btn {
          appearance: none;
          width: 38px;
          height: 38px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: transparent;
          color: var(--secondary-text-color, #727272);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: color 0.15s ease, background-color 0.15s ease;
        }
        .ha-modal-icon-btn:hover {
          color: var(--primary-text-color, #212121);
          background: var(--secondary-background-color, rgba(0, 0, 0, 0.06));
          background: color-mix(in srgb, var(--primary-text-color, #212121) 8%, transparent);
        }
        .ha-modal-confirm-btn {
          appearance: none;
          width: 38px;
          height: 38px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: opacity 0.15s ease;
        }
        .ha-modal-confirm-btn:hover {
          opacity: 0.9;
        }
        .ha-modal-confirm-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .ha-modal-menu {
          position: absolute;
          top: calc(100% + 6px);
          inset-inline-end: 0;
          z-index: 20;
          min-width: 215px;
          padding: 6px;
          border-radius: 12px;
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          box-shadow: var(--ha-card-box-shadow, 0 8px 24px rgba(0, 0, 0, 0.24));
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ha-modal-menu[hidden] {
          display: none !important;
        }
        .ha-modal-menu-divider {
          height: 1px;
          margin: 4px 2px;
          background: var(--divider-color, rgba(0, 0, 0, 0.14));
        }
        .ha-modal-menu-item {
          appearance: none;
          width: 100%;
          border: none;
          border-radius: 8px;
          padding: 8px 10px;
          background: transparent;
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 13px;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 9px;
          text-align: start;
          cursor: pointer;
        }
        .ha-modal-menu-item ha-icon {
          --mdc-icon-size: 18px;
          color: var(--secondary-text-color, #727272);
          flex-shrink: 0;
        }
        .ha-modal-menu-item:hover {
          background: color-mix(in srgb, var(--primary-text-color, #212121) 8%, transparent);
        }
        .ha-modal-menu-item[data-destructive="true"],
        .ha-modal-menu-item[data-destructive="true"] ha-icon {
          color: var(--error-color, #db4437);
        }
        .ha-modal-icon-btn:focus-visible,
        .ha-modal-confirm-btn:focus-visible,
        .ha-modal-menu-item:focus-visible,
        .setup-secondary-btn:focus-visible,
        .cast-row-edit-btn:focus-visible,
        .rival-chip:focus-visible,
        .cast-inline-link-btn:focus-visible,
        .cast-body-remove-btn:focus-visible,
        .trigger-event-entity-btn:focus-visible,
        .trigger-speaker-chip.clickable:focus-visible {
          outline: 2px solid var(--primary-color, #03a9f4);
          outline-offset: 2px;
        }
        .ha-modal-body {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        /* ---------------- Cast & AI Setup Form Controls ------------------ */
        .setup-fieldset {
          margin: 0;
          padding: 12px;
          border-radius: 11px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--secondary-background-color, #f5f5f5);
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }
        .setup-legend {
          padding: 0 6px;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
        }
        .cast-studio-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .cast-count-pill {
          font-size: 11.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          color: var(--primary-text-color, #212121);
        }
        .cast-count-pill[data-tone="good"] {
          border-color: var(--success-color, #43a047);
          color: var(--success-color, #43a047);
        }
        .cast-count-pill[data-tone="warn"] {
          border-color: var(--warning-color, #ffa600);
          color: var(--warning-color, #ffa600);
        }
        .picker-slot {
          width: 100%;
          min-width: 0;
        }
        .picker-slot ha-selector {
          display: block;
          width: 100%;
        }
        .cast-roster-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-top: 2px;
        }
        .cast-max-counter {
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--secondary-text-color, #727272);
        }
        .cast-roster-list {
          max-height: 290px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding-inline-end: 2px;
        }
        .setup-empty-cast {
          padding: 12px;
          border-radius: 9px;
          border: 1px dashed var(--divider-color, rgba(0, 0, 0, 0.2));
          color: var(--secondary-text-color, #727272);
          font-size: 12px;
          text-align: center;
        }
        .setup-empty-cast[hidden] {
          display: none !important;
        }
        .cast-edit-row {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 9px 10px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
        }
        .cast-rank-badge {
          font-size: 10.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          padding: 2px 6px;
          border-radius: 6px;
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--secondary-text-color, #727272);
          flex-shrink: 0;
        }
        .cast-edit-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--primary-color, #03a9f4)) 16%, transparent);
          color: var(--avatar-accent, var(--primary-color, #03a9f4));
          flex-shrink: 0;
        }
        .cast-edit-avatar ha-icon {
          --mdc-icon-size: 17px;
        }
        .cast-edit-avatar.large {
          width: 40px;
          height: 40px;
        }
        .cast-edit-avatar.large ha-icon {
          --mdc-icon-size: 21px;
        }
        .cast-edit-fields {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .cast-edit-top {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .cast-display-name {
          font-size: 13px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: 100%;
        }
        .cast-role-tag {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 999px;
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--secondary-text-color, #727272);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .cast-custom-tag {
          font-size: 10px;
          font-weight: 700;
          padding: 1.5px 6px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
          color: var(--primary-color, #03a9f4);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .cast-summary-line {
          font-size: 11.5px;
          line-height: 1.35;
          color: var(--secondary-text-color, #727272);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cast-id-caption {
          font-size: 10.5px;
          color: var(--secondary-text-color, #727272);
          opacity: 0.85;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cast-row-edit-btn {
          appearance: none;
          width: 34px;
          height: 34px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: transparent;
          color: var(--secondary-text-color, #727272);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: color 0.15s ease, background-color 0.15s ease;
        }
        .cast-row-edit-btn ha-icon {
          --mdc-icon-size: 18px;
        }
        .cast-row-edit-btn:hover {
          color: var(--primary-color, #03a9f4);
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
        }

        /* ---------------- Auto-Suggest & Edit Cast Modals ---------------- */
        .suggest-capacity-bar {
          padding: 9px 11px;
          border-radius: 9px;
          font-size: 12px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--primary-text-color, #212121);
        }
        .suggest-capacity-bar[data-tone="good"] {
          border-color: var(--success-color, #43a047);
          color: var(--success-color, #43a047);
        }
        .suggest-capacity-bar[data-tone="warn"] {
          border-color: var(--warning-color, #ffa600);
          color: var(--warning-color, #ffa600);
        }
        .suggest-toolbar {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .suggest-filter-input {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.22));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 13px;
        }
        .suggest-toolbar-btns {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .setup-secondary-btn.subtle {
          border-color: var(--divider-color, rgba(0, 0, 0, 0.22));
          color: var(--secondary-text-color, #727272);
        }
        .suggest-candidate-list {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .suggest-candidate-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 11px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          background: var(--secondary-background-color, #f5f5f5);
          cursor: pointer;
          transition: border-color 0.15s ease, opacity 0.15s ease;
        }
        .suggest-candidate-row[hidden] {
          display: none !important;
        }
        .suggest-candidate-row[data-checked="true"] {
          border-color: var(--primary-color, #03a9f4);
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 8%, var(--card-background-color, #ffffff));
        }
        .suggest-candidate-row[data-disabled="true"] {
          opacity: 0.52;
          cursor: not-allowed;
        }
        .suggest-candidate-row input[type="checkbox"] {
          width: 17px;
          height: 17px;
          accent-color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .suggest-status-tag {
          font-size: 10px;
          font-weight: 700;
          padding: 1.5px 6px;
          border-radius: 999px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          color: var(--secondary-text-color, #727272);
          white-space: nowrap;
        }
        .suggest-status-tag[data-active="true"] {
          border-color: var(--success-color, #43a047);
          color: var(--success-color, #43a047);
        }
        .cast-modal-identity {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .cast-modal-identity-copy {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .cast-modal-rank-line {
          font-size: 12.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          color: var(--primary-text-color, #212121);
        }
        .setup-label-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .cast-inline-link-btn {
          appearance: none;
          border: none;
          padding: 2px 6px;
          border-radius: 6px;
          background: transparent;
          color: var(--primary-color, #03a9f4);
          font: inherit;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .cast-inline-link-btn[hidden] {
          display: none !important;
        }
        .setup-field-hint {
          font-size: 11px;
          line-height: 1.35;
          color: var(--secondary-text-color, #727272);
        }
        .rival-chip-wrap {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
          padding-top: 2px;
        }
        .rival-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--secondary-text-color, #727272);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .rival-chip ha-icon {
          --mdc-icon-size: 13px;
        }
        .rival-chip[data-selected="true"] {
          border-color: var(--primary-color, #03a9f4);
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
          color: var(--primary-color, #03a9f4);
        }
        .rival-subgroup-label {
          margin-top: 6px;
          font-size: 11px;
          font-weight: 700;
          color: var(--secondary-text-color, #727272);
        }
        .rival-chip-avatar {
          width: 15px;
          height: 15px;
          border-radius: 50%;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .rival-chip-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 50%;
          display: block;
        }
        .cast-danger-zone {
          padding-top: 6px;
          border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          display: flex;
          justify-content: flex-start;
        }
        .cast-body-remove-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 12px;
          border-radius: 8px;
          border: 1px solid color-mix(in srgb, var(--error-color, #db4437) 45%, var(--divider-color, rgba(0, 0, 0, 0.16)));
          background: color-mix(in srgb, var(--error-color, #db4437) 8%, transparent);
          color: var(--error-color, #db4437);
          font: inherit;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .cast-body-remove-btn ha-icon {
          --mdc-icon-size: 17px;
        }
        .cast-body-remove-btn:hover {
          background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent);
        }
        .setup-ai-subbox {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 4px;
        }
        .setup-ai-subbox[data-inactive="true"] {
          opacity: 0.72;
        }
        .mode-radio-card {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 10px;
          border-radius: 9px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          cursor: pointer;
        }
        .mode-radio-card input[type="radio"] {
          margin-top: 3px;
          accent-color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .mode-radio-copy {
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 0;
        }
        .mode-radio-title {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
        }
        .mode-radio-title ha-icon {
          --mdc-icon-size: 16px;
          color: var(--primary-color, #03a9f4);
        }
        .mode-radio-desc {
          font-size: 11.5px;
          line-height: 1.38;
          color: var(--secondary-text-color, #727272);
        }
        .setup-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .setup-field[hidden],
        .setup-status-msg[hidden] {
          display: none !important;
        }
        .setup-label {
          font-size: 12px;
          font-weight: 600;
          color: var(--primary-text-color, #212121);
        }
        .setup-field input[type="text"],
        .setup-field input[type="number"],
        .setup-field select,
        .setup-field textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.22));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 13px;
        }
        .pacing-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
          gap: 8px;
        }
        .setup-test-row {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .setup-secondary-btn {
          appearance: none;
          align-self: flex-start;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 11px;
          border-radius: 8px;
          border: 1px solid var(--primary-color, #03a9f4);
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-color, #03a9f4);
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .setup-secondary-btn:disabled {
          opacity: 0.55;
          cursor: progress;
        }
        .setup-status-msg {
          padding: 8px 10px;
          border-radius: 8px;
          font-size: 12px;
          line-height: 1.38;
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          color: var(--primary-text-color, #212121);
        }
        .setup-status-msg[data-tone="success"] {
          border-color: var(--success-color, #43a047);
          color: var(--success-color, #43a047);
        }
        .setup-status-msg[data-tone="error"] {
          border-color: var(--error-color, #db4437);
          color: var(--error-color, #db4437);
        }
        .setup-checkbox-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12.5px;
          color: var(--primary-text-color, #212121);
          cursor: pointer;
        }
        .setup-checkbox-row input[type="checkbox"] {
          width: 16px;
          height: 16px;
          accent-color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .prompt-modal-stack {
          display: flex;
          flex-direction: column;
          gap: 13px;
        }
        .prompt-rollcall-box {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .setup-field textarea:disabled,
        .setup-field input:disabled {
          opacity: 0.58;
          cursor: not-allowed;
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--disabled-text-color, #9e9e9e);
        }
        .setup-field textarea[aria-invalid="true"] {
          border-color: var(--error-color, #db4437);
        }
        .prompt-topic-textarea {
          resize: vertical;
          min-height: 76px;
          max-height: 180px;
          line-height: 1.42;
        }
        @media (pointer: coarse), (max-width: 600px) {
          .prompt-topic-textarea {
            font-size: 16px;
          }
        }
        .prompt-char-counter {
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--secondary-text-color, #727272);
        }
        .prompt-char-counter[data-near-limit="true"] {
          color: var(--warning-color, #ffa600);
        }

        /* ---------------- Trigger Event Details View Modal --------------- */
        .trigger-detail-summary {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 12px 13px;
          border-radius: 11px;
          border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 36%, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 9%, var(--secondary-background-color, #f5f5f5));
          font-size: 13.5px;
          font-weight: 600;
          line-height: 1.44;
          color: var(--primary-text-color, #212121);
          word-break: break-word;
        }
        .trigger-detail-summary ha-icon {
          --mdc-icon-size: 18px;
          color: var(--primary-color, #03a9f4);
          margin-top: 2px;
          flex-shrink: 0;
        }
        .trigger-detail-meta-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .trigger-detail-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--secondary-text-color, #727272);
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .trigger-detail-badge ha-icon {
          --mdc-icon-size: 13px;
          color: var(--primary-color, #03a9f4);
        }
        .trigger-section-heading {
          font-size: 11.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          color: var(--secondary-text-color, #727272);
        }
        .trigger-events-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .trigger-event-card {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .trigger-event-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .trigger-event-entity-btn {
          appearance: none;
          padding: 0;
          border: none;
          background: transparent;
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 13px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          text-align: start;
          min-width: 0;
        }
        .trigger-event-entity-btn ha-icon {
          --mdc-icon-size: 16px;
          color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .trigger-event-entity-btn:hover {
          color: var(--primary-color, #03a9f4);
        }
        .trigger-event-time {
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--secondary-text-color, #727272);
        }
        .trigger-event-transition {
          font-size: 12px;
          line-height: 1.38;
          color: var(--primary-text-color, #212121);
          word-break: break-word;
        }
        .trigger-event-badges {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .trigger-event-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--secondary-text-color, #727272);
          font-size: 10.5px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .trigger-event-chip[data-tone="live"] {
          border-color: color-mix(in srgb, var(--success-color, #43a047) 45%, var(--divider-color, rgba(0, 0, 0, 0.16)));
          color: var(--primary-text-color, #212121);
        }
        .trigger-legacy-note {
          padding: 10px 12px;
          border-radius: 9px;
          border: 1px dashed var(--divider-color, rgba(0, 0, 0, 0.2));
          color: var(--secondary-text-color, #727272);
          font-size: 12px;
          line-height: 1.4;
        }
        .trigger-speakers-section {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .trigger-speakers-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .trigger-speaker-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 11.5px;
          font-weight: 600;
        }
        .trigger-speaker-chip ha-icon {
          --mdc-icon-size: 14px;
          color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .trigger-speaker-chip.clickable {
          cursor: pointer;
        }
        .trigger-speaker-chip.clickable:hover {
          border-color: var(--primary-color, #03a9f4);
          color: var(--primary-color, #03a9f4);
        }
      </style>
      <ha-card>
        <div class="viewport" data-role="viewport">
          <div class="picker-preview" data-role="picker-preview" aria-hidden="true">
            <svg viewBox="0 0 400 180" preserveAspectRatio="none">
              <circle cx="44" cy="48" r="13" fill="currentColor" opacity="0.38"/>
              <rect x="66" y="32" width="248" height="34" rx="11" fill="currentColor" opacity="0.12"/>
              <circle cx="44" cy="96" r="13" fill="currentColor" opacity="0.24"/>
              <rect x="66" y="80" width="292" height="36" rx="11" fill="currentColor" opacity="0.16"/>
              <rect x="44" y="128" width="190" height="10" rx="5" fill="currentColor" opacity="0.18"/>
            </svg>
            <div class="picker-badge" data-role="picker-title"></div>
          </div>

          <div class="card-shell" data-role="card-shell">
            <header class="hero-header" data-role="hero-header"></header>
            <div class="sub-toolbar" data-role="sub-toolbar" hidden></div>
            <div class="cast-bar-wrap" data-role="cast-bar-wrap" hidden></div>
            <div class="status-banner" data-role="status-banner" role="status" aria-live="polite" hidden></div>
            <div class="feed-stage">
              <main class="chat-feed" data-role="chat-feed" aria-label="Household Appliance Group Chat"></main>
              <button
                type="button"
                class="jump-latest-btn"
                data-role="jump-latest"
                data-haptic="light"
                aria-label="Jump to latest messages"
                title="Jump to latest messages"
                hidden
              >
                <ha-icon icon="mdi:arrow-up" aria-hidden="true"></ha-icon>
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="settings-gear-btn"
          data-role="settings-gear"
          data-haptic="light"
          aria-label="Card Settings"
          title="Card Settings"
        >
          <ha-icon icon="mdi:cog" aria-hidden="true"></ha-icon>
        </button>

        <div class="drawer-backdrop" data-role="drawer-backdrop"></div>
        <aside
          class="settings-drawer"
          data-role="settings-drawer"
          data-open="false"
          aria-label="Card Settings Drawer"
        >
          <div class="drawer-header">
            <span class="drawer-title">Settings</span>
            <button
              type="button"
              class="drawer-close-btn"
              data-role="settings-close"
              data-haptic="light"
              aria-label="Close Settings"
              title="Close Settings"
            >
              <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
            </button>
          </div>
          <div class="drawer-body" data-role="drawer-body"></div>
        </aside>

        <dialog
          class="ha-modal"
          data-role="setup-modal"
          data-modal-kind="form"
          aria-labelledby="setup-modal-title"
        >
          <form class="ha-modal-surface" data-role="setup-form" novalidate>
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Cancel"
                title="Cancel"
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="setup-modal-title">Household Cast &amp; AI Setup</h1>
              <div class="ha-modal-actions">
                <button
                  type="submit"
                  class="ha-modal-confirm-btn"
                  data-modal-action="confirm"
                  aria-label="Save Setup"
                  title="Save Setup"
                >
                  <ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>
                </button>
              </div>
            </header>
            <div class="ha-modal-body" data-role="setup-modal-body"></div>
          </form>
        </dialog>

        <dialog
          class="ha-modal ha-sub-modal"
          data-role="suggest-cast-modal"
          data-modal-kind="form"
          aria-labelledby="suggest-cast-title"
        >
          <form class="ha-modal-surface" data-role="suggest-cast-form" novalidate>
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Cancel"
                title="Cancel"
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="suggest-cast-title">Auto-Suggest Appliances</h1>
              <div class="ha-modal-actions">
                <button
                  type="submit"
                  class="ha-modal-confirm-btn"
                  data-modal-action="confirm"
                  aria-label="Add Selected Appliances"
                  title="Add Selected Appliances"
                >
                  <ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>
                </button>
              </div>
            </header>
            <div class="ha-modal-body" data-role="suggest-modal-body"></div>
          </form>
        </dialog>

        <dialog
          class="ha-modal ha-sub-modal"
          data-role="cast-member-modal"
          data-modal-kind="form"
          aria-labelledby="cast-member-modal-title"
        >
          <form class="ha-modal-surface" data-role="cast-member-form" novalidate>
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Cancel"
                title="Cancel"
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="cast-member-modal-title">Edit Personality</h1>
              <div class="ha-modal-actions">
                <button
                  type="button"
                  class="ha-modal-icon-btn"
                  data-modal-action="menu"
                  data-haptic="light"
                  aria-label="More options"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  title="More options"
                >
                  <ha-icon icon="mdi:dots-horizontal" aria-hidden="true"></ha-icon>
                </button>
                <button
                  type="submit"
                  class="ha-modal-confirm-btn"
                  data-modal-action="confirm"
                  aria-label="Save Personality"
                  title="Save Personality"
                >
                  <ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>
                </button>
                <div
                  class="ha-modal-menu"
                  data-role="modal-overflow-menu"
                  role="menu"
                  hidden
                >
                  <button
                    type="button"
                    class="ha-modal-menu-item"
                    role="menuitem"
                    data-menu-action="reset-defaults"
                    data-haptic="light"
                  >
                    <ha-icon icon="mdi:restore" aria-hidden="true"></ha-icon>
                    <span>Reset to Auto Defaults</span>
                  </button>
                  <div class="ha-modal-menu-divider" role="separator"></div>
                  <button
                    type="button"
                    class="ha-modal-menu-item"
                    role="menuitem"
                    data-menu-action="remove-cast"
                    data-destructive="true"
                    data-haptic="heavy"
                  >
                    <ha-icon icon="mdi:delete-outline" aria-hidden="true"></ha-icon>
                    <span>Remove from Group Chat</span>
                  </button>
                </div>
              </div>
            </header>
            <div class="ha-modal-body" data-role="cast-member-modal-body"></div>
          </form>
        </dialog>

        <dialog
          class="ha-modal ha-confirm-modal"
          data-role="clear-confirm-modal"
          data-modal-kind="form"
          aria-labelledby="clear-confirm-title"
        >
          <form class="ha-modal-surface" data-role="clear-confirm-form" novalidate>
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Cancel"
                title="Cancel"
                autofocus
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="clear-confirm-title">Clear Group Chat?</h1>
              <div class="ha-modal-actions">
                <button
                  type="submit"
                  class="ha-modal-confirm-btn"
                  data-modal-action="confirm"
                  data-haptic="heavy"
                  aria-label="Confirm Clear Group Chat"
                  title="Confirm Clear Group Chat"
                >
                  <ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>
                </button>
              </div>
            </header>
            <div class="ha-modal-body" data-role="clear-confirm-body"></div>
          </form>
        </dialog>

        <dialog
          class="ha-modal ha-sub-modal"
          data-role="prompt-banter-modal"
          data-modal-kind="form"
          aria-labelledby="prompt-banter-title"
        >
          <form class="ha-modal-surface" data-role="prompt-banter-form" novalidate>
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Cancel"
                title="Cancel"
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="prompt-banter-title">Prompt Household Chat</h1>
              <div class="ha-modal-actions">
                <button
                  type="submit"
                  class="ha-modal-confirm-btn"
                  data-modal-action="confirm"
                  aria-label="Send Prompt"
                  title="Send Prompt"
                >
                  <ha-icon icon="mdi:check" aria-hidden="true"></ha-icon>
                </button>
              </div>
            </header>
            <div class="ha-modal-body" data-role="prompt-banter-body"></div>
          </form>
        </dialog>

        <dialog
          class="ha-modal ha-sub-modal"
          data-role="trigger-detail-modal"
          data-modal-kind="view"
          aria-labelledby="trigger-detail-title"
        >
          <div class="ha-modal-surface">
            <header class="ha-modal-header" data-role="modal-header">
              <button
                type="button"
                class="ha-modal-icon-btn"
                data-modal-action="close"
                data-haptic="light"
                aria-label="Close"
                title="Close"
              >
                <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
              </button>
              <h1 class="ha-modal-title" id="trigger-detail-title">Trigger Event Details</h1>
            </header>
            <div class="ha-modal-body" data-role="trigger-detail-body"></div>
          </div>
        </dialog>
      </ha-card>
    `;

    this._initHaptics();

    const pickerTitle = this.shadowRoot.querySelector('[data-role="picker-title"]');
    if (pickerTitle) {
      pickerTitle.textContent = CARD_TITLE;
    }

    const cardShell = this.shadowRoot.querySelector('[data-role="card-shell"]');
    cardShell?.addEventListener(
      "pointerdown",
      () => {
        this._pointerInteracting = true;
      },
      { passive: true }
    );

    const chatFeed = this.shadowRoot.querySelector('[data-role="chat-feed"]');
    const jumpBtn = this.shadowRoot.querySelector('[data-role="jump-latest"]');
    chatFeed?.addEventListener(
      "scroll",
      () => {
        this._stickToTop = chatFeed.scrollTop <= 72;
        if (jumpBtn) {
          jumpBtn.hidden = this._stickToTop;
        }
      },
      { passive: true }
    );
    jumpBtn?.addEventListener("click", () => {
      this._stickToTop = true;
      jumpBtn.hidden = true;
      this._scrollToLatestMessage();
    });

    const gearBtn = this.shadowRoot.querySelector('[data-role="settings-gear"]');
    const closeBtn = this.shadowRoot.querySelector('[data-role="settings-close"]');
    const backdrop = this.shadowRoot.querySelector('[data-role="drawer-backdrop"]');

    gearBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._toggleDrawer(!this._drawerOpen);
    });

    closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._toggleDrawer(false);
    });

    backdrop.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._toggleDrawer(false);
    });

    this.shadowRoot.addEventListener("home-chronicle-open-setup", (ev) => {
      ev.stopPropagation();
      this._toggleDrawer(false);
      this._openSetupModal();
    });

    this.shadowRoot.addEventListener("home-chronicle-privacy-updated", (ev) => {
      ev.stopPropagation();
      if (ev.detail?.state && ev.detail.state.house) {
        this._handleIncomingBackendState(ev.detail.state, { forceRender: true });
      }
    });

    this.shadowRoot.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && this._drawerOpen) {
        ev.stopPropagation();
        this._toggleDrawer(false);
      }
    });

    const setupDlg = this.shadowRoot.querySelector('[data-role="setup-modal"]');
    const setupForm = this.shadowRoot.querySelector('[data-role="setup-form"]');
    if (setupDlg) {
      const modalClose = setupDlg.querySelector('[data-modal-action="close"]');
      modalClose?.addEventListener("click", () => {
        this._teardownModalHaSelectors(setupDlg);
        setupDlg.close();
      });
      setupDlg.addEventListener("click", (ev) => {
        if (ev.target === setupDlg) {
          this._teardownModalHaSelectors(setupDlg);
          setupDlg.close();
        }
      });
      setupDlg.addEventListener("close", () => {
        this._teardownModalHaSelectors(setupDlg);
      });
    }
    if (setupForm) {
      setupForm.addEventListener("submit", (ev) => {
        this._handleSetupFormSubmit(ev);
      });
    }

    const suggestDlg = this.shadowRoot.querySelector('[data-role="suggest-cast-modal"]');
    const suggestForm = this.shadowRoot.querySelector('[data-role="suggest-cast-form"]');
    if (suggestDlg) {
      const suggestClose = suggestDlg.querySelector('[data-modal-action="close"]');
      suggestClose?.addEventListener("click", () => {
        suggestDlg.close();
      });
      suggestDlg.addEventListener("click", (ev) => {
        if (ev.target === suggestDlg) {
          suggestDlg.close();
        }
      });
    }
    if (suggestForm) {
      suggestForm.addEventListener("submit", (ev) => {
        this._handleSuggestModalSubmit(ev);
      });
    }

    const castMemberDlg = this.shadowRoot.querySelector('[data-role="cast-member-modal"]');
    const castMemberForm = this.shadowRoot.querySelector('[data-role="cast-member-form"]');
    if (castMemberDlg) {
      const castClose = castMemberDlg.querySelector('[data-modal-action="close"]');
      const menuBtn = castMemberDlg.querySelector('[data-modal-action="menu"]');
      const menuEl = castMemberDlg.querySelector('[data-role="modal-overflow-menu"]');
      const resetMenuBtn = castMemberDlg.querySelector('[data-menu-action="reset-defaults"]');
      const removeMenuBtn = castMemberDlg.querySelector('[data-menu-action="remove-cast"]');

      castClose?.addEventListener("click", () => {
        this._closeCastMemberOverflowMenu();
        this._teardownModalHaSelectors(castMemberDlg);
        castMemberDlg.close();
      });
      menuBtn?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const nextOpen = Boolean(menuEl?.hidden);
        if (menuEl) menuEl.hidden = !nextOpen;
        menuBtn.setAttribute("aria-expanded", String(nextOpen));
      });
      resetMenuBtn?.addEventListener("click", () => {
        this._resetEditingCastMemberToDefaults();
      });
      removeMenuBtn?.addEventListener("click", () => {
        this._removeEditingCastMember();
      });
      castMemberDlg.addEventListener("click", (ev) => {
        if (ev.target === castMemberDlg) {
          this._closeCastMemberOverflowMenu();
          this._teardownModalHaSelectors(castMemberDlg);
          castMemberDlg.close();
          return;
        }
        if (
          menuEl &&
          !menuEl.hidden &&
          typeof ev.target?.closest === "function" &&
          !ev.target.closest('[data-role="modal-overflow-menu"], [data-modal-action="menu"]')
        ) {
          this._closeCastMemberOverflowMenu();
        }
      });
      castMemberDlg.addEventListener("cancel", (ev) => {
        if (menuEl && !menuEl.hidden) {
          ev.preventDefault();
          this._closeCastMemberOverflowMenu();
        }
      });
      castMemberDlg.addEventListener("close", () => {
        this._closeCastMemberOverflowMenu();
        this._teardownModalHaSelectors(castMemberDlg);
      });
    }
    if (castMemberForm) {
      castMemberForm.addEventListener("submit", (ev) => {
        this._handleCastMemberFormSubmit(ev);
      });
    }

    const clearDlg = this.shadowRoot.querySelector('[data-role="clear-confirm-modal"]');
    const clearForm = this.shadowRoot.querySelector('[data-role="clear-confirm-form"]');
    if (clearDlg) {
      const clearClose = clearDlg.querySelector('[data-modal-action="close"]');
      clearClose?.addEventListener("click", () => {
        clearDlg.close();
      });
      clearDlg.addEventListener("click", (ev) => {
        if (ev.target === clearDlg) {
          clearDlg.close();
        }
      });
    }
    if (clearForm) {
      clearForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        clearDlg?.close();
        this._executeConfirmedClearChat();
      });
    }

    const promptDlg = this.shadowRoot.querySelector('[data-role="prompt-banter-modal"]');
    const promptForm = this.shadowRoot.querySelector('[data-role="prompt-banter-form"]');
    if (promptDlg) {
      const promptClose = promptDlg.querySelector('[data-modal-action="close"]');
      promptClose?.addEventListener("click", () => {
        promptDlg.close();
      });
      promptDlg.addEventListener("click", (ev) => {
        if (ev.target === promptDlg) {
          promptDlg.close();
        }
      });
    }
    if (promptForm) {
      promptForm.addEventListener("submit", (ev) => {
        this._handlePromptBanterModalSubmit(ev);
      });
    }

    const triggerDlg = this.shadowRoot.querySelector('[data-role="trigger-detail-modal"]');
    if (triggerDlg) {
      const triggerClose = triggerDlg.querySelector('[data-modal-action="close"]');
      triggerClose?.addEventListener("click", () => {
        triggerDlg.close();
      });
      triggerDlg.addEventListener("click", (ev) => {
        if (ev.target === triggerDlg) {
          triggerDlg.close();
        }
      });
    }

    this._domBuilt = true;
  }

  _scrollToLatestMessage() {
    const feed = this.shadowRoot?.querySelector('[data-role="chat-feed"]');
    if (!feed) return;
    feed.scrollTop = 0;
  }

  _openPromptBanterModal() {
    const dlg = this.shadowRoot?.querySelector('[data-role="prompt-banter-modal"]');
    const formEl = this.shadowRoot?.querySelector('[data-role="prompt-banter-form"]');
    const bodyEl = dlg?.querySelector('[data-role="prompt-banter-body"]');
    if (!dlg || !bodyEl) return;

    const state = this._resolveEffectiveState();
    const house = state.house || {};
    const houseNameStr = String(house.name || "The House");
    const isFullAi = house.operating_mode === "full";

    bodyEl.replaceChildren();

    const stack = document.createElement("div");
    stack.className = "prompt-modal-stack";

    const rollCallBox = document.createElement("div");
    rollCallBox.className = "prompt-rollcall-box";

    const rollCallLabel = document.createElement("label");
    rollCallLabel.className = "setup-checkbox-row";
    rollCallLabel.htmlFor = "hc-prompt-roll-call";

    const rollCallCb = document.createElement("input");
    rollCallCb.type = "checkbox";
    rollCallCb.id = "hc-prompt-roll-call";
    rollCallCb.name = "roll_call";
    rollCallCb.dataset.role = "prompt-roll-call-cb";
    rollCallCb.checked = true;

    const rollCallSpan = document.createElement("span");
    rollCallSpan.textContent = "Just send a household roll call";
    rollCallLabel.append(rollCallCb, rollCallSpan);

    const rollCallHint = document.createElement("div");
    rollCallHint.className = "setup-field-hint";
    rollCallHint.textContent =
      `Have active appliances and ${houseNameStr} sound off on what is happening right now. ` +
      "Uncheck to type a specific prompt or question for the cast to react and argue about.";
    rollCallBox.append(rollCallLabel, rollCallHint);

    const topicField = document.createElement("div");
    topicField.className = "setup-field";

    const labelRow = document.createElement("div");
    labelRow.className = "setup-label-row";

    const topicLabel = document.createElement("label");
    topicLabel.className = "setup-label";
    topicLabel.htmlFor = "hc-prompt-topic-input";
    topicLabel.textContent = `Prompt for ${houseNameStr} & Cast`;

    const counterEl = document.createElement("span");
    counterEl.className = "prompt-char-counter";
    counterEl.id = "hc-prompt-char-counter";
    counterEl.dataset.role = "prompt-char-counter";
    counterEl.textContent = `0 / ${MAX_PROMPT_TOPIC_CHARS}`;
    labelRow.append(topicLabel, counterEl);

    const topicInput = document.createElement("textarea");
    topicInput.id = "hc-prompt-topic-input";
    topicInput.name = "topic";
    topicInput.className = "prompt-topic-textarea";
    topicInput.dataset.role = "prompt-topic-input";
    topicInput.rows = 3;
    topicInput.maxLength = MAX_PROMPT_TOPIC_CHARS;
    topicInput.placeholder = "Why is the kitchen so hot?";
    topicInput.disabled = true;
    topicInput.setAttribute(
      "aria-describedby",
      "hc-prompt-topic-hint hc-prompt-char-counter"
    );

    const topicHint = document.createElement("div");
    topicHint.className = "setup-field-hint";
    topicHint.id = "hc-prompt-topic-hint";
    topicHint.textContent = isFullAi
      ? "Assist / LLM will have the most relevant cast appliances and The House react and argue in character."
      : "Built-in Local Banter will match relevant cast appliances, their rivals, and The House to debate your prompt.";

    topicField.append(labelRow, topicInput, topicHint);

    const errBox = document.createElement("div");
    errBox.className = "setup-status-msg";
    errBox.dataset.role = "prompt-form-error";
    errBox.dataset.tone = "error";
    errBox.setAttribute("role", "alert");
    errBox.hidden = true;

    const clearError = () => {
      errBox.hidden = true;
      errBox.textContent = "";
      topicInput.removeAttribute("aria-invalid");
    };

    const syncCounter = () => {
      const len = topicInput.value.length;
      counterEl.textContent = `${len} / ${MAX_PROMPT_TOPIC_CHARS}`;
      counterEl.dataset.nearLimit = String(len >= MAX_PROMPT_TOPIC_CHARS - 15);
    };

    rollCallCb.addEventListener("change", () => {
      this._haptic("selection");
      const isRollCall = Boolean(rollCallCb.checked);
      topicInput.disabled = isRollCall;
      clearError();
      if (!isRollCall) {
        topicInput.focus();
      }
    });

    topicInput.addEventListener("input", () => {
      syncCounter();
      if (topicInput.value.trim().length > 0) {
        clearError();
      }
    });

    topicInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        if (ev.isComposing || ev.keyCode === 229) {
          return;
        }
        if (typeof formEl?.requestSubmit === "function") {
          formEl.requestSubmit();
        } else {
          this._handlePromptBanterModalSubmit(ev);
        }
      }
    });

    stack.append(rollCallBox, topicField, errBox);
    bodyEl.appendChild(stack);
    syncCounter();
    this._openModalDialog(dlg);
  }

  _handlePromptBanterModalSubmit(event) {
    event?.preventDefault?.();
    const dlg = this.shadowRoot?.querySelector('[data-role="prompt-banter-modal"]');
    if (!dlg) return;
    const rollCallCb = dlg.querySelector('[data-role="prompt-roll-call-cb"]');
    const topicInput = dlg.querySelector('[data-role="prompt-topic-input"]');
    const errBox = dlg.querySelector('[data-role="prompt-form-error"]');

    if (this._promptBanterInFlight) {
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent =
          "A household prompt is already in flight — wait a moment for the cast to reply.";
      }
      this._haptic("warning");
      return;
    }

    const isRollCall = rollCallCb ? Boolean(rollCallCb.checked) : true;
    const rawTopic = topicInput ? String(topicInput.value || "") : "";
    const cleanTopic = rawTopic.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT_TOPIC_CHARS);

    if (!isRollCall && !cleanTopic) {
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent =
          "Enter a prompt message for the house & cast, or check 'Just send a household roll call'.";
      }
      if (topicInput) {
        topicInput.setAttribute("aria-invalid", "true");
        topicInput.focus();
      }
      this._haptic("warning");
      return;
    }

    dlg.close();
    this._handlePromptBanter({ topic: isRollCall ? "" : cleanTopic });
  }

  async _handlePromptBanter({ topic = "" } = {}) {
    if (this._promptBanterInFlight) return;
    this._promptBanterInFlight = true;
    for (const btn of this.shadowRoot?.querySelectorAll('[data-role="open-prompt-modal"]') || []) {
      btn.disabled = true;
      btn.title = "Prompt in progress…";
    }
    const cleanTopic = String(topic || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_PROMPT_TOPIC_CHARS);
    const payload = cleanTopic ? { topic: cleanTopic } : {};
    try {
      const res = await this._invokeBackendAction("prompt_banter", payload, "prompt_banter");
      if (!this.isConnected) return;
      if (res) {
        this._stickToTop = true;
        this._scrollToLatestMessage();
        const modeUsed = String(res.meta?.mode || "lite");
        if (modeUsed === "muted") {
          this._showTransientBanner(
            "House Voice is currently paused — enable a House Voice in Cast & AI Setup.",
            "warn"
          );
        } else if (cleanTopic) {
          this._showTransientBanner(
            modeUsed === "full"
              ? "Assist / LLM cast reacted to your prompt!"
              : "The house & cast weighed in on your prompt!",
            "success"
          );
        } else {
          this._showTransientBanner(
            modeUsed === "full"
              ? "Assist / LLM posted a fresh household roll-call exchange!"
              : "Posted a live appliance roll-call exchange!",
            "success"
          );
        }
      }
    } finally {
      this._promptBanterInFlight = false;
      if (this.isConnected && !this._pickerPreviewMode) {
        for (const btn of this.shadowRoot?.querySelectorAll('[data-role="open-prompt-modal"]') || []) {
          btn.disabled = false;
          btn.title = "Prompt Household Chat or Roll Call";
        }
      }
    }
  }

  _buildInitiatePromptBtn({ compact = false } = {}) {
    const promptBtn = document.createElement("button");
    promptBtn.type = "button";
    promptBtn.className = compact ? "prompt-initiate-btn compact" : "prompt-initiate-btn";
    promptBtn.dataset.role = "open-prompt-modal";
    promptBtn.dataset.haptic = "light";
    promptBtn.dataset.focusKey = compact ? "subtoolbar:nudge" : "toolbar:nudge";
    promptBtn.disabled = Boolean(this._promptBanterInFlight);
    promptBtn.title = this._promptBanterInFlight
      ? "Prompt in progress…"
      : "Prompt Household Chat or Roll Call";
    promptBtn.setAttribute("aria-label", "Prompt Household Chat or Roll Call");
    promptBtn.appendChild(createIcon("mdi:forum-plus-outline"));
    promptBtn.addEventListener("click", () => {
      if (this._promptBanterInFlight) return;
      this._openPromptBanterModal();
    });
    return promptBtn;
  }

  _openTriggerDetailModal(thread, house) {
    const dlg = this.shadowRoot?.querySelector('[data-role="trigger-detail-modal"]');
    const bodyEl = dlg?.querySelector('[data-role="trigger-detail-body"]');
    if (!dlg || !bodyEl || !thread) return;

    bodyEl.replaceChildren();

    const fullSummaryText = String(thread.trigger || "Household Banter Trigger").trim();
    const summaryBox = document.createElement("div");
    summaryBox.className = "trigger-detail-summary";
    const summarySpan = document.createElement("span");
    summarySpan.textContent = fullSummaryText;
    summaryBox.append(createIcon("mdi:lightning-bolt-outline"), summarySpan);
    bodyEl.appendChild(summaryBox);

    const metaRow = document.createElement("div");
    metaRow.className = "trigger-detail-meta-row";

    const fullTime = formatFullTimestamp(thread.ts) || formatShortTimestamp(thread.ts);
    if (fullTime) {
      const timeBadge = document.createElement("span");
      timeBadge.className = "trigger-detail-badge";
      const timeTxt = document.createElement("span");
      timeTxt.textContent = fullTime;
      timeBadge.append(createIcon("mdi:clock-outline"), timeTxt);
      metaRow.appendChild(timeBadge);
    }

    const rawSource = String(thread.banterSource || "").trim();
    const sourceLabel =
      BANTER_SOURCE_LABELS[rawSource] ||
      (house?.operating_mode === "full"
        ? BANTER_SOURCE_LABELS.full
        : BANTER_SOURCE_LABELS.lite);
    const sourceIcon =
      rawSource === "full"
        ? "mdi:robot-happy-outline"
        : rawSource === "prompt" || rawSource === "roll_call"
          ? "mdi:forum-outline"
          : "mdi:shield-check-outline";
    const srcBadge = document.createElement("span");
    srcBadge.className = "trigger-detail-badge";
    const srcTxt = document.createElement("span");
    srcTxt.textContent = sourceLabel;
    srcBadge.append(createIcon(sourceIcon), srcTxt);
    metaRow.appendChild(srcBadge);

    const events = Array.isArray(thread.triggerEvents) ? thread.triggerEvents : [];
    if (events.length > 0) {
      const countBadge = document.createElement("span");
      countBadge.className = "trigger-detail-badge";
      const countTxt = document.createElement("span");
      countTxt.textContent = `${events.length} ${events.length === 1 ? "device event" : "batched device events"}`;
      countBadge.append(createIcon("mdi:playlist-check"), countTxt);
      metaRow.appendChild(countBadge);
    }
    bodyEl.appendChild(metaRow);

    if (events.length > 0) {
      const evHeading = document.createElement("div");
      evHeading.className = "trigger-section-heading";
      evHeading.textContent = `Triggering Device Transitions (${events.length})`;
      bodyEl.appendChild(evHeading);

      const state = this._resolveEffectiveState();
      const castByEntity = new Map();
      for (const c of this._resolveLiveCastMembers(state.setup || {})) {
        if (c?.entity_id) {
          castByEntity.set(String(c.entity_id), c);
        }
      }

      const evList = document.createElement("div");
      evList.className = "trigger-events-list";

      events.forEach((ev, idx) => {
        const card = document.createElement("div");
        card.className = "trigger-event-card";

        const eid = String(ev?.entity_id || "").trim();
        const liveSt = eid ? this._hass?.states?.[eid] : null;
        const castEntry = eid ? castByEntity.get(eid) : null;
        const alias = String(
          ev?.alias ||
            castEntry?.name ||
            liveSt?.attributes?.friendly_name ||
            eid ||
            `Event #${idx + 1}`
        ).trim();
        const rawIcon = String(
          liveSt?.attributes?.icon || castEntry?.avatar || ""
        ).trim();
        const evIcon = rawIcon.startsWith("mdi:") ? rawIcon : "mdi:flash-outline";

        const topRow = document.createElement("div");
        topRow.className = "trigger-event-top";

        if (eid && eid.includes(".")) {
          const entityBtn = document.createElement("button");
          entityBtn.type = "button";
          entityBtn.className = "trigger-event-entity-btn";
          entityBtn.dataset.haptic = "light";
          entityBtn.title = `Inspect ${alias} (${eid})`;
          entityBtn.setAttribute("aria-label", `Inspect ${alias}`);
          const entityLbl = document.createElement("span");
          entityLbl.textContent = `${idx + 1}. ${alias}`;
          entityBtn.append(createIcon(evIcon), entityLbl);
          entityBtn.addEventListener("click", () => {
            dlg.close();
            dispatchHaMoreInfo(this, eid);
          });
          topRow.appendChild(entityBtn);
        } else {
          const entityStatic = document.createElement("span");
          entityStatic.className = "trigger-event-entity-btn";
          entityStatic.style.cursor = "default";
          const entityLbl = document.createElement("span");
          entityLbl.textContent = `${idx + 1}. ${alias}`;
          entityStatic.append(createIcon(evIcon), entityLbl);
          topRow.appendChild(entityStatic);
        }

        const evTimeStr = formatFullTimestamp(ev?.ts) || formatShortTimestamp(ev?.ts);
        if (evTimeStr) {
          const evTime = document.createElement("span");
          evTime.className = "trigger-event-time";
          evTime.textContent = evTimeStr;
          topRow.appendChild(evTime);
        }
        card.appendChild(topRow);

        const fromState = String(ev?.from_state ?? "").trim();
        const toState = String(ev?.to_state ?? "").trim();
        const summaryLine = String(ev?.summary || "").trim();
        const transitionEl = document.createElement("div");
        transitionEl.className = "trigger-event-transition";
        transitionEl.textContent =
          summaryLine ||
          (fromState || toState
            ? `${alias}: ${fromState || "—"} → ${toState || "—"}`
            : `${alias} state update`);
        card.appendChild(transitionEl);

        const badgesRow = document.createElement("div");
        badgesRow.className = "trigger-event-badges";

        if (fromState || toState) {
          const transChip = document.createElement("span");
          transChip.className = "trigger-event-chip";
          transChip.textContent = `${fromState || "—"} → ${toState || "—"}`;
          badgesRow.appendChild(transChip);
        }

        if (ev?.watts !== null && ev?.watts !== undefined && Number.isFinite(Number(ev.watts))) {
          const wattsChip = document.createElement("span");
          wattsChip.className = "trigger-event-chip";
          wattsChip.textContent = `${Math.round(Number(ev.watts))} W`;
          badgesRow.appendChild(wattsChip);
        }

        const rawSetpoint = String(ev?.setpoint ?? "").trim();
        if (rawSetpoint.length > 0) {
          const spDisplay = rawSetpoint.endsWith("°") ? rawSetpoint : `${rawSetpoint}°`;
          const spChip = document.createElement("span");
          spChip.className = "trigger-event-chip";
          spChip.textContent = `Setpoint ${spDisplay}`;
          badgesRow.appendChild(spChip);
        }

        if (Number(ev?.burst_count) > 1) {
          const burstChip = document.createElement("span");
          burstChip.className = "trigger-event-chip";
          burstChip.textContent = `${Number(ev.burst_count)}× rapid burst`;
          badgesRow.appendChild(burstChip);
        }

        if (liveSt) {
          const liveOverlay = deriveLiveEntityCastOverlay(eid, liveSt);
          const liveChip = document.createElement("span");
          liveChip.className = "trigger-event-chip";
          liveChip.dataset.tone = "live";
          liveChip.textContent = `Now: ${liveOverlay.live_status}`;
          badgesRow.appendChild(liveChip);
        } else if (castEntry?.live_status) {
          const liveChip = document.createElement("span");
          liveChip.className = "trigger-event-chip";
          liveChip.dataset.tone = "live";
          liveChip.textContent = `Now: ${String(castEntry.live_status)}`;
          badgesRow.appendChild(liveChip);
        }

        if (badgesRow.childNodes.length > 0) {
          card.appendChild(badgesRow);
        }
        evList.appendChild(card);
      });

      bodyEl.appendChild(evList);
    } else {
      const legacyNote = document.createElement("div");
      legacyNote.className = "trigger-legacy-note";
      legacyNote.textContent =
        rawSource === "roll_call" || rawSource === "prompt"
          ? "This exchange was sparked directly by a manual household roll call rather than an automatic device state transition."
          : "Full trigger text is shown above. Per-device transition snapshots are captured automatically on new banter events.";
      bodyEl.appendChild(legacyNote);
    }

    const speakers = [];
    const seenSpeakers = new Set();
    for (const m of Array.isArray(thread.messages) ? thread.messages : []) {
      if (!m) continue;
      const isPerson = m.sender_type === "person";
      const isEntity = m.sender_type === "entity" && Boolean(m.sender_entity);
      const sName = String(
        m.sender_name || (isEntity ? m.sender_entity : house?.name || "The House")
      ).trim();
      const sKey = `${m.sender_type || ""}:${m.sender_entity || sName}`;
      if (!sName || seenSpeakers.has(sKey)) continue;
      seenSpeakers.add(sKey);
      const rawAvatar = String(
        m.avatar ||
          (isPerson
            ? PERSON_DEFAULT_AVATAR_ICON
            : isEntity
              ? "mdi:robot-happy-outline"
              : HOUSE_AVATAR_ICON)
      ).trim();
      speakers.push({
        name: sName,
        role: String(
          m.sender_role ||
            (isPerson
              ? HUMAN_ROLE_LABEL
              : !isEntity
                ? house?.narrator_label || "The House"
                : "")
        ).trim(),
        entityId:
          m.sender_entity && String(m.sender_entity).includes(".")
            ? String(m.sender_entity)
            : "",
        icon: rawAvatar.startsWith("mdi:") ? rawAvatar : HOUSE_AVATAR_ICON,
      });
    }

    if (speakers.length > 0) {
      const spSection = document.createElement("div");
      spSection.className = "trigger-speakers-section";
      const spHeading = document.createElement("div");
      spHeading.className = "trigger-section-heading";
      spHeading.textContent = "Thread Participants";
      const spWrap = document.createElement("div");
      spWrap.className = "trigger-speakers-wrap";

      for (const sp of speakers) {
        const chipLabel = sp.role && !sp.name.includes(sp.role) ? `${sp.name} · ${sp.role}` : sp.name;
        if (sp.entityId) {
          const spBtn = document.createElement("button");
          spBtn.type = "button";
          spBtn.className = "trigger-speaker-chip clickable";
          spBtn.dataset.haptic = "light";
          spBtn.title = `Inspect ${sp.name}`;
          spBtn.setAttribute("aria-label", `Inspect ${sp.name}`);
          const lbl = document.createElement("span");
          lbl.textContent = chipLabel;
          spBtn.append(createIcon(sp.icon), lbl);
          spBtn.addEventListener("click", () => {
            dlg.close();
            dispatchHaMoreInfo(this, sp.entityId);
          });
          spWrap.appendChild(spBtn);
        } else {
          const spSpan = document.createElement("span");
          spSpan.className = "trigger-speaker-chip";
          const lbl = document.createElement("span");
          lbl.textContent = chipLabel;
          spSpan.append(createIcon(sp.icon), lbl);
          spWrap.appendChild(spSpan);
        }
      }
      spSection.append(spHeading, spWrap);
      bodyEl.appendChild(spSection);
    }

    this._openModalDialog(dlg);
  }

  _openClearConfirmModal() {
    if (!this._canCurrentUserAccess("clean_sweep_access")) {
      this._haptic("warning");
      return;
    }
    const dlg = this.shadowRoot?.querySelector('[data-role="clear-confirm-modal"]');
    const bodyEl = dlg?.querySelector('[data-role="clear-confirm-body"]');
    if (!dlg || !bodyEl) return;

    const state = this._resolveEffectiveState();
    const activeCount = Array.isArray(state.group_chat) ? state.group_chat.length : 0;
    const hiddenCount = Number(state.dismissed_count) || 0;
    const totalCount = activeCount + hiddenCount;

    bodyEl.replaceChildren();
    const warnBox = document.createElement("div");
    warnBox.className = "confirm-warning-box";
    const copy = document.createElement("div");
    const countPhrase =
      totalCount === 1 ? "1 message" : `${totalCount} messages`;
    copy.textContent =
      `This will clear ${countPhrase} from the shared Household Group Chat and post a fresh opening greeting. ` +
      "You can undo immediately after clearing from the confirmation banner.";
    warnBox.append(createIcon("mdi:alert-outline"), copy);
    bodyEl.appendChild(warnBox);

    this._haptic("warning");
    this._openModalDialog(dlg);
  }

  async _executeConfirmedClearChat() {
    const res = await this._invokeBackendAction("clear_chat_history", {});
    if (res) {
      this._stickToTop = true;
      this._showHiddenMessages = false;
      this._scrollToLatestMessage();
      const clearedCount = Number(res.meta?.cleared_count) || 0;
      const summary =
        clearedCount > 0
          ? `Cleared ${clearedCount} group chat ${clearedCount === 1 ? "message" : "messages"}.`
          : "Cleared group chat history.";
      this._showTransientBanner(summary, "info", {
        undoLabel: "Undo Clear Group Chat",
        onUndo: () => {
          this._handleUndoClearChat();
        },
      });
    }
  }

  async _handleUndoClearChat() {
    this._clearTransientBanner();
    const res = await this._invokeBackendAction("undo_clear_chat_history", {});
    if (res) {
      this._stickToTop = true;
      this._scrollToLatestMessage();
      this._showTransientBanner("Restored cleared group chat history.", "success");
    }
  }

  async _handleDismissMessage(msg, displayName) {
    const msgId = String(msg?.id || "").trim();
    if (!msgId) return;
    const res = await this._invokeBackendAction("dismiss_chat_message", {
      message_id: msgId,
    });
    if (res && this._canCurrentUserAccess("unhide_messages_access")) {
      this._showTransientBanner(`Hidden message from ${displayName}.`, "info", {
        undoLabel: `Unhide message from ${displayName}`,
        onUndo: () => {
          this._handleRestoreMessage(msgId, displayName);
        },
        durationMs: 8000,
      });
    }
  }

  async _handleRestoreMessage(messageId, displayName = "") {
    const msgId = String(messageId || "").trim();
    if (!msgId) return;
    this._clearTransientBanner();
    const res = await this._invokeBackendAction("restore_chat_message", {
      message_id: msgId,
    });
    if (res) {
      this._showTransientBanner(
        displayName ? `Restored message from ${displayName}.` : "Restored hidden message.",
        "success"
      );
    }
  }

  async _handleRestoreAllMessages() {
    this._clearTransientBanner();
    const res = await this._invokeBackendAction("restore_chat_message", {
      restore_all: true,
    });
    if (res) {
      this._showHiddenMessages = false;
      const count = Number(res.meta?.restored_count) || 0;
      this._showTransientBanner(
        count > 0
          ? `Unhid ${count} hidden ${count === 1 ? "message" : "messages"}.`
          : "All hidden messages restored.",
        "success"
      );
    }
  }

  _buildCastToggleBtn(castTotal, activeTotal) {
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "icon-action-btn";
    toggleBtn.dataset.role = "toggle-cast";
    toggleBtn.dataset.haptic = "light";
    toggleBtn.dataset.active = String(Boolean(this._castExpanded));
    toggleBtn.dataset.focusKey = "toolbar:toggle-cast";
    toggleBtn.setAttribute("aria-expanded", String(Boolean(this._castExpanded)));
    toggleBtn.setAttribute("aria-controls", "hc-cast-grid");
    const labelStr = this._castExpanded
      ? "Hide Selected Entities"
      : `Show Selected Entities (${castTotal} · ${activeTotal} active)`;
    toggleBtn.title = labelStr;
    toggleBtn.setAttribute("aria-label", labelStr);
    toggleBtn.appendChild(
      createIcon(this._castExpanded ? "mdi:chevron-up" : "mdi:chevron-down")
    );
    toggleBtn.addEventListener("click", () => {
      this._castExpanded = !this._castExpanded;
      this._renderContent();
    });
    return toggleBtn;
  }

  _buildHiddenToggleBtn(hiddenCount) {
    const hidBtn = document.createElement("button");
    hidBtn.type = "button";
    hidBtn.className = "icon-action-btn";
    hidBtn.dataset.role = "toggle-hidden-chat";
    hidBtn.dataset.haptic = "light";
    hidBtn.dataset.active = String(Boolean(this._showHiddenMessages));
    hidBtn.dataset.focusKey = "toolbar:toggle-hidden";
    hidBtn.setAttribute("aria-pressed", String(Boolean(this._showHiddenMessages)));
    const labelStr = this._showHiddenMessages
      ? "Hide Hidden Chat Messages"
      : `Show ${hiddenCount} Hidden Chat ${hiddenCount === 1 ? "Message" : "Messages"}`;
    hidBtn.title = labelStr;
    hidBtn.setAttribute("aria-label", labelStr);
    hidBtn.appendChild(
      createIcon(this._showHiddenMessages ? "mdi:eye-outline" : "mdi:eye-off-outline")
    );
    const pip = document.createElement("span");
    pip.className = "icon-count-pip";
    pip.textContent = String(hiddenCount);
    hidBtn.appendChild(pip);
    hidBtn.addEventListener("click", () => {
      this._showHiddenMessages = !this._showHiddenMessages;
      this._renderContent();
    });
    return hidBtn;
  }

  _renderContent() {
    if (!this._domBuilt || this._pickerPreviewMode || !this.shadowRoot) return;

    const activeEl = this.shadowRoot.activeElement;
    let capturedFocusKey = "";
    if (activeEl && typeof activeEl.closest === "function") {
      const inModalOrDrawer = activeEl.closest(
        '[data-role="setup-modal"], [data-role="suggest-cast-modal"], [data-role="cast-member-modal"], [data-role="clear-confirm-modal"], [data-role="prompt-banter-modal"], [data-role="trigger-detail-modal"], [data-role="settings-drawer"]'
      );
      if (!inModalOrDrawer) {
        const focusOwner = activeEl.closest("[data-focus-key]");
        if (focusOwner && focusOwner.dataset.focusKey) {
          capturedFocusKey = focusOwner.dataset.focusKey;
        }
      }
    }

    const state = this._resolveEffectiveState();
    const house = state.house || {};
    const setup = state.setup || {};
    const budget = state.budget || {};
    const rawChat = Array.isArray(state.group_chat) ? state.group_chat : [];
    const hideRoasts = Boolean(this._config.hide_roasts);
    const maxChat = Math.max(10, Math.min(50, Number(this._config.max_chat_messages) || 30));
    const castMembers = this._resolveLiveCastMembers(setup);
    const isAdmin = this._isCurrentUserAdmin();

    const canViewCastGrid =
      this._canCurrentUserAccess("cast_grid_access") && castMembers.length > 0;
    if (!canViewCastGrid && this._castExpanded) {
      this._castExpanded = false;
    }
    const canCleanSweep = this._canCurrentUserAccess("clean_sweep_access");
    const canHideMessages = this._canCurrentUserAccess("hide_messages_access");
    const canUnhideMessages = this._canCurrentUserAccess("unhide_messages_access");

    const dismissedChat = canUnhideMessages && Array.isArray(state.dismissed_chat)
      ? state.dismissed_chat.filter((m) => m && (!hideRoasts || !m.is_roast))
      : [];
    const hiddenCount = dismissedChat.length;
    if (hiddenCount === 0 && this._showHiddenMessages) {
      this._showHiddenMessages = false;
    }

    const activeFiltered = rawChat.filter(
      (m) => m && !m.dismissed && (!hideRoasts || !m.is_roast)
    );
    let combinedChronological = activeFiltered;
    if (this._showHiddenMessages && hiddenCount > 0) {
      const merged = [
        ...activeFiltered.map((m, idx) => ({ ...m, _dismissed: false, _ord: m.seq ?? idx })),
        ...dismissedChat.map((m, idx) => ({
          ...m,
          _dismissed: true,
          _ord: m.seq ?? activeFiltered.length + idx,
        })),
      ];
      merged.sort((a, b) => Number(a._ord) - Number(b._ord));
      combinedChronological = merged;
    }
    const visibleChat = combinedChronological.slice(-maxChat);

    const castTotal = castMembers.length || Number(house.cast_count) || 0;
    const activeTotal = castMembers.length
      ? castMembers.filter((c) => c && c.is_active).length
      : Number(house.active_cast_count) || 0;

    // 1. Render Household Header & Right-Aligned 2-Row Initiate Prompt Button
    const hideGear = this._shouldHideGearForCaller();
    const headerEl = this.shadowRoot.querySelector('[data-role="hero-header"]');
    const subToolbarEl = this.shadowRoot.querySelector('[data-role="sub-toolbar"]');
    if (headerEl) {
      headerEl.hidden = !this._config.show_header;
      headerEl.dataset.gearVisible = String(!hideGear);
      headerEl.replaceChildren();

      if (this._config.show_header) {
        const titleGroup = document.createElement("div");
        titleGroup.className = "hero-title-group";
        const houseNameStr = String(house.name || "The House");

        let houseCrestEl;
        if (isAdmin) {
          const houseBtn = document.createElement("button");
          houseBtn.type = "button";
          houseBtn.className = "house-crest-btn";
          houseBtn.dataset.role = "house-crest";
          houseBtn.dataset.haptic = "light";
          houseBtn.dataset.focusKey = "hero-house";
          houseBtn.title = `${houseNameStr} — Inspect House Voice Entity`;
          houseBtn.setAttribute("aria-label", "Inspect House Voice Entity");
          houseBtn.appendChild(createIcon(HOUSE_AVATAR_ICON));
          houseBtn.addEventListener("click", () => {
            if (!this._isCurrentUserAdmin()) return;
            dispatchHaMoreInfo(this, `select.${DOMAIN}_narrator_persona`);
          });
          houseCrestEl = houseBtn;
        } else {
          const houseBadge = document.createElement("div");
          houseBadge.className = "house-crest-badge";
          houseBadge.dataset.role = "house-crest";
          houseBadge.title = houseNameStr;
          houseBadge.setAttribute("aria-hidden", "true");
          houseBadge.appendChild(createIcon(HOUSE_AVATAR_ICON));
          houseCrestEl = houseBadge;
        }

        const titlesWrap = document.createElement("div");
        titlesWrap.className = "hero-titles";

        const mainTitle = document.createElement("div");
        mainTitle.className = "card-main-title";
        mainTitle.textContent = String(this._config.title || house.name || CARD_TITLE);

        const subtitle = document.createElement("div");
        subtitle.className = "house-subtitle";
        subtitle.textContent = `${houseNameStr} · ${castTotal} personalities · ${activeTotal} active`;

        titlesWrap.append(mainTitle, subtitle);
        titleGroup.append(houseCrestEl, titlesWrap);

        const controlsWrap = document.createElement("div");
        controlsWrap.className = "hero-controls";

        if (this._config.show_budget_badge) {
          const modeEl = document.createElement("span");
          modeEl.className = "meta-pill";
          modeEl.dataset.role = "ai-usage-pill";
          if (house.operating_mode === "full") {
            const rem = Number(budget.remaining ?? 0);
            const cap = Number(budget.daily_cap ?? 40);
            modeEl.dataset.tone = rem > 0 ? "active" : "idle";
            modeEl.title = `Assist / LLM (${rem}/${cap} calls left today)`;
            const bSpan = document.createElement("span");
            bSpan.textContent = `AI · ${rem}/${cap}`;
            modeEl.append(createIcon("mdi:lightning-bolt-outline"), bSpan);
          } else {
            modeEl.title = "Built-in Local Banter";
            const bSpan = document.createElement("span");
            bSpan.textContent = "Local";
            modeEl.append(createIcon("mdi:shield-check-outline"), bSpan);
          }
          controlsWrap.appendChild(modeEl);

          const personaId = String(house.narrator_persona || "observant_home");
          const personaLabel = PERSONA_DISPLAY[personaId] || personaId;
          const personaSpan = document.createElement("span");
          personaSpan.textContent = personaLabel;

          if (canViewCastGrid) {
            const personaToggleBtn = document.createElement("button");
            personaToggleBtn.type = "button";
            personaToggleBtn.className = "meta-pill meta-pill-toggle";
            personaToggleBtn.dataset.role = "toggle-cast";
            personaToggleBtn.dataset.haptic = "light";
            personaToggleBtn.dataset.active = String(Boolean(this._castExpanded));
            personaToggleBtn.dataset.focusKey = "toolbar:toggle-cast";
            personaToggleBtn.setAttribute(
              "aria-expanded",
              String(Boolean(this._castExpanded))
            );
            personaToggleBtn.setAttribute("aria-controls", "hc-cast-grid");
            const toggleLabel = this._castExpanded
              ? `${personaLabel} — Hide Cast (${castTotal} · ${activeTotal} active)`
              : `${personaLabel} — Show Cast (${castTotal} · ${activeTotal} active)`;
            personaToggleBtn.title = toggleLabel;
            personaToggleBtn.setAttribute("aria-label", toggleLabel);
            const chevronIcon = createIcon(
              this._castExpanded ? "mdi:chevron-up" : "mdi:chevron-down"
            );
            chevronIcon.classList.add("pill-chevron");
            personaToggleBtn.append(
              createIcon(HOUSE_AVATAR_ICON),
              personaSpan,
              chevronIcon
            );
            personaToggleBtn.addEventListener("click", () => {
              this._castExpanded = !this._castExpanded;
              this._renderContent();
            });
            controlsWrap.appendChild(personaToggleBtn);
          } else {
            const personaPill = document.createElement("span");
            personaPill.className = "meta-pill";
            personaPill.dataset.role = "house-voice-pill";
            personaPill.title = `House Narrator Voice: ${personaLabel}`;
            personaPill.append(createIcon(HOUSE_AVATAR_ICON), personaSpan);
            controlsWrap.appendChild(personaPill);
          }
        } else if (canViewCastGrid) {
          controlsWrap.appendChild(this._buildCastToggleBtn(castTotal, activeTotal));
        }

        if (canUnhideMessages && hiddenCount > 0) {
          controlsWrap.appendChild(this._buildHiddenToggleBtn(hiddenCount));
        }

        if (canCleanSweep) {
          const clearBtn = document.createElement("button");
          clearBtn.type = "button";
          clearBtn.className = "icon-action-btn";
          clearBtn.dataset.focusKey = "toolbar:clear";
          clearBtn.title = "Clear Group Chat History";
          clearBtn.setAttribute("aria-label", "Clear Group Chat History");
          clearBtn.appendChild(createIcon("mdi:broom"));
          clearBtn.addEventListener("click", () => {
            this._openClearConfirmModal();
          });
          controlsWrap.appendChild(clearBtn);
        }

        headerEl.append(titleGroup, controlsWrap, this._buildInitiatePromptBtn());
      }
    }

    if (subToolbarEl) {
      subToolbarEl.dataset.gearVisible = String(!hideGear);
      subToolbarEl.replaceChildren();
      const needSubToolbar = !this._config.show_header;
      subToolbarEl.hidden = !needSubToolbar;
      if (needSubToolbar) {
        const leftWrap = document.createElement("div");
        leftWrap.className = "sub-toolbar-left";
        if (canViewCastGrid) {
          leftWrap.appendChild(this._buildCastToggleBtn(castTotal, activeTotal));
        }
        if (canUnhideMessages && hiddenCount > 0) {
          leftWrap.appendChild(this._buildHiddenToggleBtn(hiddenCount));
        }
        if (canCleanSweep) {
          const clearBtn = document.createElement("button");
          clearBtn.type = "button";
          clearBtn.className = "icon-action-btn";
          clearBtn.dataset.focusKey = "toolbar:clear";
          clearBtn.title = "Clear Group Chat History";
          clearBtn.setAttribute("aria-label", "Clear Group Chat History");
          clearBtn.appendChild(createIcon("mdi:broom"));
          clearBtn.addEventListener("click", () => {
            this._openClearConfirmModal();
          });
          leftWrap.appendChild(clearBtn);
        }
        subToolbarEl.append(leftWrap, this._buildInitiatePromptBtn({ compact: true }));
      }
    }

    // 2. Render Collapsible Top Cast Entity Grid (Hidden by Default, Status-Colored Pills, Zero Status Text)
    const castBarWrap = this.shadowRoot.querySelector('[data-role="cast-bar-wrap"]');
    if (castBarWrap) {
      const showCastGrid = Boolean(canViewCastGrid && this._castExpanded);
      castBarWrap.hidden = !showCastGrid;
      castBarWrap.replaceChildren();
      if (showCastGrid) {
        const grid = document.createElement("div");
        grid.className = "cast-grid";
        grid.id = "hc-cast-grid";
        grid.setAttribute("role", "region");
        grid.setAttribute("aria-label", "Selected Group Chat Entities");

        const sortedCast = [...castMembers].sort((a, b) => {
          const actDiff = Number(Boolean(b?.is_active)) - Number(Boolean(a?.is_active));
          if (actDiff !== 0) return actDiff;
          return String(a?.name || a?.entity_id || "").localeCompare(
            String(b?.name || b?.entity_id || "")
          );
        });

        for (const member of sortedCast) {
          const rawStateLow = String(member.state || "").trim().toLowerCase();
          const liveStr = String(member.live_status || member.state || "").trim();
          const isUnavailable =
            rawStateLow === "unavailable" ||
            rawStateLow === "unknown" ||
            liveStr.toLowerCase() === "offline";
          const statusKind = member.is_active
            ? "active"
            : isUnavailable
              ? "unavailable"
              : "idle";

          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "cast-pill";
          pill.dataset.haptic = "light";
          pill.dataset.status = statusKind;
          pill.dataset.focusKey = `cast:${String(member.entity_id)}`;
          const displayMemberName = String(member.name || member.entity_id);
          const tooltipStatus = liveStr || statusKind;
          pill.title = `${displayMemberName} (${String(member.role || "Appliance")}) — ${tooltipStatus}`;
          pill.setAttribute(
            "aria-label",
            `Inspect ${displayMemberName}: ${tooltipStatus}`
          );

          const nm = document.createElement("span");
          nm.className = "cast-pill-name";
          nm.textContent = displayMemberName;
          pill.append(createIcon(member.avatar || "mdi:robot-happy-outline"), nm);

          pill.addEventListener("click", () => {
            dispatchHaMoreInfo(this, String(member.entity_id));
          });
          grid.appendChild(pill);
        }
        castBarWrap.appendChild(grid);
      }
    }

    // 3. Status Banner (with Optional Undo Action)
    const bannerEl = this.shadowRoot.querySelector('[data-role="status-banner"]');
    if (bannerEl) {
      bannerEl.hidden = !this._statusBannerText;
      bannerEl.dataset.tone = this._statusBannerTone || "info";
      bannerEl.replaceChildren();
      if (this._statusBannerText) {
        const txtSpan = document.createElement("span");
        txtSpan.className = "status-banner-text";
        txtSpan.textContent = this._statusBannerText;
        bannerEl.appendChild(txtSpan);

        if (typeof this._statusBannerUndoFn === "function") {
          const undoHandler = this._statusBannerUndoFn;
          const undoLbl = this._statusBannerUndoLabel || "Undo";
          const undoBtn = document.createElement("button");
          undoBtn.type = "button";
          undoBtn.className = "banner-undo-btn";
          undoBtn.dataset.role = "banner-undo";
          undoBtn.dataset.haptic = "light";
          undoBtn.dataset.focusKey = "banner:undo";
          undoBtn.title = undoLbl;
          undoBtn.setAttribute("aria-label", undoLbl);
          undoBtn.appendChild(createIcon("mdi:undo"));
          undoBtn.addEventListener("click", () => {
            undoHandler();
          });
          bannerEl.appendChild(undoBtn);
        }
      }
    }

    // 4. Reverse-Chronological Group Chat Feed (Newest Threads on Top -> Oldest at Bottom)
    const feedEl = this.shadowRoot.querySelector('[data-role="chat-feed"]');
    if (!feedEl) return;
    const wasNearTop =
      !this._initialScrollDone || this._stickToTop || feedEl.scrollTop <= 72;
    const prevScrollTop = feedEl.scrollTop;
    let scrollAnchorId = "";
    let scrollAnchorViewportTop = 0;
    if (!wasNearTop) {
      const feedTop = feedEl.getBoundingClientRect().top;
      const msgEls = feedEl.querySelectorAll(".chat-msg[data-msg-id]");
      for (const el of msgEls) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom > feedTop && el.dataset.msgId) {
          scrollAnchorId = el.dataset.msgId;
          scrollAnchorViewportTop = rect.top - feedTop;
          break;
        }
      }
    }

    feedEl.replaceChildren();

    const bannerDismissed =
      this._localBannerDismissed ||
      readLocalSetupBannerDismissed() ||
      Boolean(setup.setup_banner_dismissed);
    if (bannerDismissed && !this._localBannerDismissed) {
      this._localBannerDismissed = true;
    }
    const isLiveHaPendingHydration = Boolean(
      this._hass &&
        typeof this._hass.callWS === "function" &&
        !this._backendHydrated &&
        !this._wsHydrationSettled
    );
    const castCount = Number(house.cast_count ?? castMembers.length) || 0;
    if (
      !isLiveHaPendingHydration &&
      isAdmin &&
      this._config.show_setup_banner !== false &&
      !bannerDismissed &&
      (house.operating_mode !== "full" || castCount < 6)
    ) {
      feedEl.appendChild(this._buildOnboardingCallout(house, castCount));
    }

    if (this._showHiddenMessages && canUnhideMessages && hiddenCount > 0) {
      const modBar = document.createElement("div");
      modBar.className = "hidden-moderation-bar";
      const modCopy = document.createElement("div");
      modCopy.className = "hidden-moderation-copy";
      const modTxt = document.createElement("span");
      modTxt.textContent = `Showing ${hiddenCount} hidden ${hiddenCount === 1 ? "message" : "messages"}`;
      modCopy.append(createIcon("mdi:eye-outline"), modTxt);

      const restoreAllBtn = document.createElement("button");
      restoreAllBtn.type = "button";
      restoreAllBtn.className = "icon-action-btn subtle";
      restoreAllBtn.dataset.role = "restore-all-hidden";
      restoreAllBtn.dataset.haptic = "light";
      restoreAllBtn.dataset.focusKey = "chat:restore-all";
      restoreAllBtn.title = "Unhide All Hidden Messages";
      restoreAllBtn.setAttribute("aria-label", "Unhide All Hidden Messages");
      restoreAllBtn.appendChild(createIcon("mdi:eye-check-outline"));
      restoreAllBtn.addEventListener("click", () => {
        this._handleRestoreAllMessages();
      });

      modBar.append(modCopy, restoreAllBtn);
      feedEl.appendChild(modBar);
    }

    if (visibleChat.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const txt = document.createElement("span");
      txt.textContent =
        hiddenCount > 0 && canUnhideMessages
          ? `All current messages are hidden (${hiddenCount}) — tap the eye icon above to view or unhide them.`
          : "The household chat is quiet — tap the chat-plus icon above to spark a live appliance roll call!";
      left.append(createIcon("mdi:forum-outline"), txt);
      empty.appendChild(left);
      feedEl.appendChild(empty);
    } else {
      const threads = [];
      for (const msg of visibleChat) {
        const tid = String(msg.thread_id || msg.id || "");
        const prevThread = threads[threads.length - 1];
        if (prevThread && tid && prevThread.threadId === tid) {
          prevThread.messages.push(msg);
          if (!prevThread.trigger && msg.trigger_context) {
            prevThread.trigger = String(msg.trigger_context);
          }
          if (
            (!prevThread.triggerEvents || prevThread.triggerEvents.length === 0) &&
            Array.isArray(msg.trigger_events) &&
            msg.trigger_events.length > 0
          ) {
            prevThread.triggerEvents = msg.trigger_events;
          }
          if (!prevThread.banterSource && msg.banter_source) {
            prevThread.banterSource = String(msg.banter_source);
          }
        } else {
          threads.push({
            threadId: tid,
            trigger: String(msg.trigger_context || ""),
            triggerEvents: Array.isArray(msg.trigger_events) ? msg.trigger_events : [],
            banterSource: String(msg.banter_source || ""),
            ts: msg.ts,
            messages: [msg],
          });
        }
      }
      threads.reverse();

      for (const thread of threads) {
        const threadEl = document.createElement("div");
        threadEl.className = "chat-thread";
        const startsWithPersonPrompt = thread.messages[0]?.sender_type === "person";

        if (this._config.show_trigger_context && thread.trigger && !startsWithPersonPrompt) {
          const trigRow = document.createElement("div");
          trigRow.className = "thread-trigger-row";
          const trigPill = document.createElement("button");
          trigPill.type = "button";
          trigPill.className = "thread-trigger-pill";
          trigPill.dataset.role = "open-trigger-modal";
          trigPill.dataset.haptic = "light";
          trigPill.dataset.focusKey = `trigger:${thread.threadId}`;
          trigPill.title = "View full trigger event details";
          trigPill.setAttribute(
            "aria-label",
            `View trigger event details: ${thread.trigger}`
          );
          const trigTxt = document.createElement("span");
          trigTxt.className = "thread-trigger-text";
          const shortTime = formatShortTimestamp(thread.ts);
          trigTxt.textContent = shortTime
            ? `${thread.trigger} · ${shortTime}`
            : thread.trigger;
          trigPill.append(createIcon("mdi:lightning-bolt-outline"), trigTxt);
          trigPill.addEventListener("click", () => {
            this._openTriggerDetailModal(thread, house);
          });
          trigRow.appendChild(trigPill);
          threadEl.appendChild(trigRow);
        }

        for (const msg of thread.messages) {
          threadEl.appendChild(
            this._buildChatMessageRow(msg, house, {
              canHideMessages,
              canUnhideMessages,
            })
          );
        }
        feedEl.appendChild(threadEl);
      }
    }

    const newestMsg = visibleChat.length ? visibleChat[visibleChat.length - 1] : null;
    const nextHeadId = newestMsg ? String(newestMsg.id || "") : "";
    const hasNewHead = nextHeadId !== this._lastChatHeadId;
    this._lastChatHeadId = nextHeadId;
    this._lastRenderedStateSig = this._computeVisibleRenderSignature(state);

    const jumpBtn = this.shadowRoot.querySelector('[data-role="jump-latest"]');
    if (wasNearTop) {
      this._initialScrollDone = true;
      this._stickToTop = true;
      this._scrollToLatestMessage();
      if (jumpBtn) jumpBtn.hidden = true;
    } else {
      let restoredAnchor = false;
      if (scrollAnchorId) {
        const escapedId =
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(scrollAnchorId)
            : scrollAnchorId.replace(/"/g, '\\"');
        const anchoredEl = feedEl.querySelector(`.chat-msg[data-msg-id="${escapedId}"]`);
        if (anchoredEl) {
          const newViewportTop =
            anchoredEl.getBoundingClientRect().top - feedEl.getBoundingClientRect().top;
          feedEl.scrollTop = Math.max(
            0,
            feedEl.scrollTop + (newViewportTop - scrollAnchorViewportTop)
          );
          restoredAnchor = true;
        }
      }
      if (!restoredAnchor) {
        feedEl.scrollTop = prevScrollTop;
      }
      if (hasNewHead && jumpBtn) {
        jumpBtn.hidden = false;
      }
    }

    if (capturedFocusKey) {
      const escaped =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(capturedFocusKey)
          : capturedFocusKey.replace(/"/g, '\\"');
      const replacement = this.shadowRoot.querySelector(`[data-focus-key="${escaped}"]`);
      if (replacement && typeof replacement.focus === "function") {
        try {
          replacement.focus({ preventScroll: true });
        } catch (_) {
          replacement.focus();
        }
      }
    }
  }

  _buildChatMessageRow(msg, house, { canHideMessages = false, canUnhideMessages = false } = {}) {
    const isPerson = msg.sender_type === "person";
    const isEntity = msg.sender_type === "entity" && Boolean(msg.sender_entity);
    const hasLinkedEntity =
      Boolean(msg.sender_entity) &&
      (isEntity || (isPerson && String(msg.sender_entity).startsWith("person.")));
    const isDismissed = Boolean(msg._dismissed || msg.dismissed);
    const row = document.createElement("div");
    row.className = "chat-msg";
    if (msg.id) {
      row.dataset.msgId = String(msg.id);
    }
    row.dataset.sender = isPerson ? "person" : isEntity ? "entity" : "chronicle";
    if (isDismissed) {
      row.dataset.dismissed = "true";
    }

    const accent = String(msg.accent_color || "").trim();
    if (HEX_COLOR_RE.test(accent)) {
      row.style.setProperty("--avatar-accent", accent);
    } else if (isPerson) {
      row.style.setProperty("--avatar-accent", "var(--hc-info)");
    }

    const rawAvatar = String(
      msg.avatar ||
        (isPerson
          ? PERSON_DEFAULT_AVATAR_ICON
          : isEntity
            ? "mdi:robot-happy-outline"
            : HOUSE_AVATAR_ICON)
    ).trim();

    if (isPerson) {
      const personState = hasLinkedEntity
        ? this._hass?.states?.[String(msg.sender_entity)] || null
        : null;
      const livePersonIcon = String(
        personState?.attributes?.icon || rawAvatar || PERSON_DEFAULT_AVATAR_ICON
      ).trim();
      const fallbackPersonIcon = livePersonIcon.startsWith("mdi:")
        ? livePersonIcon
        : PERSON_DEFAULT_AVATAR_ICON;
      const personImgUrl = resolveSafePersonAvatarUrl(
        personState?.attributes?.entity_picture || msg.avatar_image || "",
        this._hass
      );
      const populatePersonAvatar = (container) => {
        if (personImgUrl) {
          const img = document.createElement("img");
          img.className = "chat-avatar-img";
          img.src = personImgUrl;
          img.alt = "";
          img.loading = "lazy";
          img.addEventListener("error", () => {
            container.replaceChildren(createIcon(fallbackPersonIcon));
          });
          container.appendChild(img);
        } else {
          container.appendChild(createIcon(fallbackPersonIcon));
        }
      };

      const personLabelName = String(
        personState?.attributes?.friendly_name ||
          msg.sender_name ||
          msg.sender_entity ||
          "Resident"
      );
      if (hasLinkedEntity) {
        const avatarBtn = document.createElement("button");
        avatarBtn.type = "button";
        avatarBtn.className = "chat-avatar-btn";
        avatarBtn.dataset.haptic = "light";
        avatarBtn.title = `Inspect ${personLabelName}`;
        avatarBtn.setAttribute("aria-label", `Inspect ${personLabelName}`);
        populatePersonAvatar(avatarBtn);
        avatarBtn.addEventListener("click", () => {
          dispatchHaMoreInfo(this, String(msg.sender_entity));
        });
        row.appendChild(avatarBtn);
      } else {
        const personAvatar = document.createElement("div");
        personAvatar.className = "chat-avatar-person-static";
        populatePersonAvatar(personAvatar);
        row.appendChild(personAvatar);
      }
    } else if (isEntity) {
      const avatarBtn = document.createElement("button");
      avatarBtn.type = "button";
      avatarBtn.className = "chat-avatar-btn";
      avatarBtn.dataset.haptic = "light";
      avatarBtn.title = `Inspect ${String(msg.sender_name || msg.sender_entity)}`;
      avatarBtn.setAttribute(
        "aria-label",
        `Inspect ${String(msg.sender_name || msg.sender_entity)}`
      );
      if (rawAvatar.startsWith("mdi:")) {
        avatarBtn.appendChild(createIcon(rawAvatar));
      } else {
        avatarBtn.textContent = rawAvatar.slice(0, 2);
      }
      avatarBtn.addEventListener("click", () => {
        dispatchHaMoreInfo(this, String(msg.sender_entity));
      });
      row.appendChild(avatarBtn);
    } else {
      const houseAvatar = document.createElement("div");
      houseAvatar.className = "chat-avatar-static";
      houseAvatar.appendChild(
        createIcon(rawAvatar.startsWith("mdi:") ? rawAvatar : HOUSE_AVATAR_ICON)
      );
      row.appendChild(houseAvatar);
    }

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    const meta = document.createElement("div");
    meta.className = "chat-meta";

    const senderWrap = document.createElement("div");
    senderWrap.className = "chat-sender-wrap";

    const liveLinkedPersonName =
      isPerson && hasLinkedEntity
        ? String(
            this._hass?.states?.[String(msg.sender_entity)]?.attributes?.friendly_name || ""
          ).trim()
        : "";
    const displayName = String(
      liveLinkedPersonName ||
        msg.sender_name ||
        (isPerson
          ? msg.sender_entity || "Resident"
          : isEntity
            ? msg.sender_entity
            : house.name || "The House")
    );
    if (hasLinkedEntity) {
      const senderBtn = document.createElement("button");
      senderBtn.type = "button";
      senderBtn.className = "chat-sender-btn";
      senderBtn.dataset.haptic = "light";
      senderBtn.textContent = displayName;
      senderBtn.addEventListener("click", () => {
        dispatchHaMoreInfo(this, String(msg.sender_entity));
      });
      senderWrap.appendChild(senderBtn);
    } else {
      const senderLbl = document.createElement("span");
      senderLbl.className = "chat-sender-label";
      senderLbl.textContent = displayName;
      senderWrap.appendChild(senderLbl);
    }

    const roleStr = String(
      isPerson
        ? msg.sender_role || HUMAN_ROLE_LABEL
        : msg.sender_role || (!isEntity ? house.narrator_label || "The House" : "")
    ).trim();
    if (roleStr && !displayName.includes(roleStr)) {
      const roleSpan = document.createElement("span");
      roleSpan.className = "chat-role-badge";
      roleSpan.textContent = `· ${roleStr}`;
      senderWrap.appendChild(roleSpan);
    }

    const rightMeta = document.createElement("div");
    rightMeta.className = "chat-right-meta";

    const timeEl = document.createElement("span");
    timeEl.className = "chat-time";
    timeEl.textContent = formatShortTimestamp(msg.ts);
    rightMeta.appendChild(timeEl);

    if (msg.id && isDismissed && canUnhideMessages) {
      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "icon-action-btn subtle";
      restoreBtn.dataset.haptic = "light";
      restoreBtn.dataset.focusKey = `chat-restore:${String(msg.id)}`;
      restoreBtn.title = "Unhide Message";
      restoreBtn.setAttribute("aria-label", `Unhide message from ${displayName}`);
      restoreBtn.appendChild(createIcon("mdi:eye-outline"));
      restoreBtn.addEventListener("click", () => {
        this._handleRestoreMessage(String(msg.id), displayName);
      });
      rightMeta.appendChild(restoreBtn);
    } else if (msg.id && !isDismissed && canHideMessages) {
      const dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.className = "icon-action-btn subtle";
      dismissBtn.dataset.haptic = "light";
      dismissBtn.dataset.focusKey = `chat-dismiss:${String(msg.id)}`;
      dismissBtn.title = "Hide Message";
      dismissBtn.setAttribute("aria-label", `Hide message from ${displayName}`);
      dismissBtn.appendChild(createIcon("mdi:eye-off-outline"));
      dismissBtn.addEventListener("click", () => {
        this._handleDismissMessage(msg, displayName);
      });
      rightMeta.appendChild(dismissBtn);
    }

    meta.append(senderWrap, rightMeta);

    const textEl = document.createElement("div");
    textEl.className = "chat-text";
    textEl.textContent = String(msg.message || "");

    bubble.append(meta, textEl);
    row.appendChild(bubble);
    return row;
  }

  _buildOnboardingCallout(house, castCount) {
    const box = document.createElement("div");
    box.className = "onboarding-callout";

    const copy = document.createElement("div");
    copy.className = "onboarding-copy";
    const span = document.createElement("span");
    const noun = castCount === 1 ? "personality" : "personalities";
    const countLabel =
      castCount === 0
        ? "No appliance personalities selected yet"
        : `${castCount} appliance ${noun} in the chat`;
    span.textContent =
      house.operating_mode === "full"
        ? `${countLabel} — open Card Settings (top-right gear) → Manage Cast Personalities & AI to pick ~10–20 household devices.`
        : `${countLabel} — open Card Settings (top-right gear) → Manage Cast Personalities & AI to pick 10–20 cast devices or connect Ollama / Home Assistant Assist.`;
    copy.append(createIcon("mdi:account-group-outline"), span);

    const actions = document.createElement("div");
    actions.className = "onboarding-actions";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "icon-action-btn subtle";
    closeBtn.dataset.haptic = "light";
    closeBtn.dataset.focusKey = "onboarding:close";
    closeBtn.title = "Hide Setup Tip";
    closeBtn.setAttribute("aria-label", "Hide Setup Tip");
    closeBtn.appendChild(createIcon("mdi:close"));
    closeBtn.addEventListener("click", () => {
      this._localBannerDismissed = true;
      writeLocalSetupBannerDismissed(true);
      if (this._chronicleState?.setup) {
        this._chronicleState.setup.setup_banner_dismissed = true;
      }
      const cached = readHydratedChronicleSnapshot(this._hass);
      if (cached?.setup) {
        cached.setup.setup_banner_dismissed = true;
      }
      this._invokeBackendAction("dismiss_setup_banner", { dismissed: true });
      this._renderContent();
    });

    actions.appendChild(closeBtn);
    box.append(copy, actions);
    return box;
  }

  _hasUserScopedSettingsForCaller() {
    if (HAS_USER_SPECIFIC_SETTINGS) return true;
    if (!this._hass) return false;
    const stateSource =
      this._chronicleState || readHydratedChronicleSnapshot(this._hass);
    const entries = collectPersonPrivacyEntriesForCaller(stateSource, this._hass, false);
    return entries.length > 0;
  }

  _shouldHideGearForCaller() {
    if (!this._hass) return false;
    const isLocked = Boolean(this._config?.admin_lock);
    const isAdmin = this._isCurrentUserAdmin();
    return isLocked && !isAdmin && !this._hasUserScopedSettingsForCaller();
  }

  _syncAdminLockUi() {
    if (!this._domBuilt || !this.shadowRoot) return;
    const gearBtn = this.shadowRoot.querySelector('[data-role="settings-gear"]');
    const hideGear = this._shouldHideGearForCaller();
    if (gearBtn) {
      gearBtn.hidden = hideGear;
    }
    const headerEl = this.shadowRoot.querySelector('[data-role="hero-header"]');
    if (headerEl) {
      headerEl.dataset.gearVisible = String(!hideGear);
    }
    const subToolbarEl = this.shadowRoot.querySelector('[data-role="sub-toolbar"]');
    if (subToolbarEl) {
      subToolbarEl.dataset.gearVisible = String(!hideGear);
    }
    if (hideGear && this._drawerOpen) {
      this._toggleDrawer(false);
    }
    const liveEditor = this.shadowRoot.querySelector('[data-role="live-editor"]');
    if (liveEditor) {
      liveEditor.chronicleState =
        this._chronicleState || readHydratedChronicleSnapshot(this._hass);
      liveEditor.hass = this._hass;
      if (typeof liveEditor.setConfig === "function") {
        liveEditor.setConfig(this._config);
      }
    }
  }

  _toggleDrawer(open) {
    const nextOpen = Boolean(open) && !this._shouldHideGearForCaller();
    this._drawerOpen = nextOpen;
    const drawer = this.shadowRoot.querySelector('[data-role="settings-drawer"]');
    const backdrop = this.shadowRoot.querySelector('[data-role="drawer-backdrop"]');
    const gearBtn = this.shadowRoot.querySelector('[data-role="settings-gear"]');
    const drawerBody = this.shadowRoot.querySelector('[data-role="drawer-body"]');

    if (this._drawerOpen) {
      let liveEditor = drawerBody.querySelector('[data-role="live-editor"]');
      if (!liveEditor) {
        liveEditor = document.createElement(EDITOR_TAG);
        liveEditor.dataset.role = "live-editor";
        liveEditor.chronicleState =
          this._chronicleState || readHydratedChronicleSnapshot(this._hass);
        liveEditor.hass = this._hass;
        liveEditor.addEventListener("config-changed", (ev) => {
          this._handleLiveEditorConfigChanged(ev);
        });
        drawerBody.appendChild(liveEditor);
      }
      liveEditor.chronicleState =
        this._chronicleState || readHydratedChronicleSnapshot(this._hass);
      liveEditor.hass = this._hass;
      liveEditor.setConfig(this._config);
    }

    drawer.dataset.open = String(this._drawerOpen);
    backdrop.dataset.open = String(this._drawerOpen);
    gearBtn.dataset.active = String(this._drawerOpen);
  }

  _applyConfigToView() {
    if (!this._domBuilt) return;
    if (this._pickerPreviewMode) {
      this._applyPickerPreviewMode();
      return;
    }

    this._syncAdminLockUi();
    const viewport = this.shadowRoot.querySelector('[data-role="viewport"]');
    this._applyFullscreenHeight(viewport);
    this._renderContent();
  }

  /* ------------ Card-Owned Persistence (Live Settings Drawer) -------------- */

  _handleLiveEditorConfigChanged(event) {
    event.stopPropagation();
    const updated = event.detail?.config;
    const isResetToDefaults = Boolean(event.detail?.resetToDefaults);
    if (!updated || typeof updated !== "object") return;

    const cardId = this._config?.card_id || updated.card_id || "default";
    const isAdmin = this._isCurrentUserAdmin();
    const currentlyLocked = Boolean(this._config?.admin_lock);
    const prevLock = currentlyLocked;
    const prevPolicies = {};
    for (const pKey of ACCESS_POLICY_KEYS) {
      prevPolicies[pKey] = this._resolveEffectiveAccessPolicy(pKey);
    }

    if (!isAdmin && currentlyLocked) {
      if (!this._hasUserScopedSettingsForCaller()) {
        this._syncAdminLockUi();
        return;
      }
      const allowedUserUpdates = sanitizeOverrideForCaller(updated, true, false);
      this._config = {
        ...deepClone(this._baseConfig || DEFAULT_CONFIG),
        ...allowedUserUpdates,
        admin_lock: true,
        type: `custom:${CARD_TAG}`,
        card_id: cardId,
      };
      for (const pKey of ACCESS_POLICY_KEYS) {
        this._config[pKey] = prevPolicies[pKey];
      }
    } else if (!isAdmin) {
      const safeNonAdminUpdates = sanitizeOverrideForCaller(updated, false, false);
      this._config = {
        ...deepClone(this._baseConfig || DEFAULT_CONFIG),
        ...safeNonAdminUpdates,
        admin_lock: currentlyLocked,
        type: `custom:${CARD_TAG}`,
        card_id: cardId,
      };
      for (const pKey of ACCESS_POLICY_KEYS) {
        this._config[pKey] = prevPolicies[pKey];
      }
    } else {
      this._config = {
        ...deepClone(DEFAULT_CONFIG),
        ...stripUnknownConfigKeys(updated),
        admin_lock: Boolean(updated.admin_lock),
        type: `custom:${CARD_TAG}`,
        card_id: cardId,
      };
    }

    const now = Date.now();
    this._localOverrideUpdatedAt = now;
    if (isAdmin) {
      const nextAdminLock = Boolean(this._config.admin_lock);
      writeLocalAdminLockOverride(cardId, nextAdminLock, this._baseSig, now);

      const nextPolicies = {};
      let policiesChanged = false;
      for (const pKey of ACCESS_POLICY_KEYS) {
        nextPolicies[pKey] = normalizeAccessPolicy(this._config[pKey], DEFAULT_CONFIG[pKey]);
        if (nextPolicies[pKey] !== prevPolicies[pKey]) {
          policiesChanged = true;
        }
      }

      if (
        (isResetToDefaults || nextAdminLock !== prevLock || policiesChanged) &&
        cardId !== "__forge_admin_lock_probe" &&
        this._hass &&
        typeof this._hass.callWS === "function"
      ) {
        const wsPayload = {};
        if (isResetToDefaults) {
          wsPayload.reset_admin_lock_override = true;
          wsPayload.reset_access_policies_override = true;
          wsPayload.is_reset_to_defaults = true;
          wsPayload.admin_lock = nextAdminLock;
          Object.assign(wsPayload, nextPolicies);
        } else {
          if (nextAdminLock !== prevLock) {
            wsPayload.admin_lock = nextAdminLock;
          }
          if (policiesChanged) {
            Object.assign(wsPayload, nextPolicies);
          }
        }
        if (nextAdminLock !== prevLock || isResetToDefaults) {
          this._pendingAdminLockValue = nextAdminLock;
        }
        if (policiesChanged || isResetToDefaults) {
          this._pendingAccessPolicies = { ...nextPolicies };
        }
        Promise.resolve(
          this._hass.callWS({
            type: `${DOMAIN}/mutate`,
            action: "update_global_settings",
            payload: wsPayload,
            op_id: `admin_settings_${now}_${Math.random().toString(36).slice(2, 7)}`,
          })
        )
          .then((res) => {
            if (this._pendingAdminLockValue === nextAdminLock) {
              this._pendingAdminLockValue = null;
            }
            this._pendingAccessPolicies = null;
            if (res && res.state && res.state.house) {
              this._handleIncomingBackendState(res.state);
            }
          })
          .catch(() => {
            if (this._pendingAdminLockValue === nextAdminLock) {
              this._pendingAdminLockValue = null;
            }
            this._pendingAccessPolicies = null;
          });
      }
    }

    this._applyConfigToView();
    writeLocalConfigOverride(cardId, this._config, this._baseSig, now);

    if (this._saveDebounceTimer) {
      clearTimeout(this._saveDebounceTimer);
    }
    this._saveDebounceTimer = setTimeout(() => {
      this._saveDebounceTimer = null;
      this._persistUserConfigOverride();
    }, SAVE_DEBOUNCE_MS);
  }

  async _persistUserConfigOverride() {
    if (!this._hass || typeof this._hass.callWS !== "function") {
      return;
    }

    const cardId = this._config?.card_id || "default";
    const storageKey = getStorageKey(cardId);
    const payload = {
      base_sig: this._baseSig || computeConfigSignature(this._baseConfig || this._config),
      updated_at: this._localOverrideUpdatedAt || Date.now(),
      config: stripUnknownConfigKeys(this._config),
    };

    try {
      await this._hass.callWS({
        type: "frontend/set_user_data",
        key: storageKey,
        value: payload,
      });
    } catch (_) {}
  }

  async _hydrateUserConfigFromHass() {
    if (
      !this.isConnected ||
      this._pickerPreviewMode ||
      this._editPreview ||
      this._isInsideEditDialog() ||
      !this._hass ||
      typeof this._hass.callWS !== "function"
    ) {
      return;
    }

    const userId = this._hass.user?.id || "anon";
    const cardId = this._config?.card_id || "default";
    const hydrateKey = `${userId}|${cardId}|${this._baseSig || ""}`;
    if (
      this._hydratedUserDataKey === hydrateKey ||
      this._hydratingUserDataKey === hydrateKey
    ) {
      return;
    }
    this._hydratingUserDataKey = hydrateKey;

    try {
      const res = await this._hass.callWS({
        type: "frontend/get_user_data",
        key: getStorageKey(cardId),
      });
      this._hydratedUserDataKey = hydrateKey;
      this._hydratingUserDataKey = null;

      if (
        !this.isConnected ||
        this._pickerPreviewMode ||
        this._editPreview ||
        this._isInsideEditDialog() ||
        this._saveDebounceTimer
      ) {
        return;
      }

      const remoteEnv = parseOverrideEnvelope(res?.value, this._baseSig);
      if (
        res &&
        Object.prototype.hasOwnProperty.call(res, "value") &&
        res.value &&
        !remoteEnv
      ) {
        Promise.resolve(
          this._hass.callWS({
            type: "frontend/set_user_data",
            key: getStorageKey(cardId),
            value: null,
          })
        ).catch(() => {});
        return;
      }

      if (remoteEnv && remoteEnv.updated_at >= (this._localOverrideUpdatedAt || 0)) {
        const isAdmin = this._isCurrentUserAdmin();
        const effectiveLock = this._resolveEffectiveAdminLock(cardId, false);
        const safeRemote = sanitizeOverrideForCaller(remoteEnv.config, effectiveLock, isAdmin);
        const remoteGlobal = this._chronicleState?.global_settings;
        const lockControlledByBackend =
          cardId !== "__forge_admin_lock_probe" &&
          (typeof this._pendingAdminLockValue === "boolean" ||
            remoteGlobal?.admin_lock_overridden === true);
        const nextLock =
          !lockControlledByBackend && isAdmin && typeof safeRemote.admin_lock === "boolean"
            ? safeRemote.admin_lock
            : effectiveLock;
        const policiesControlledByBackend =
          cardId !== "__forge_admin_lock_probe" &&
          (Boolean(this._pendingAccessPolicies) ||
            this._backendHydrated ||
            remoteGlobal?.access_policies_overridden === true ||
            remoteGlobal?.access_policies_configured === true);
        this._localOverrideUpdatedAt = remoteEnv.updated_at;
        this._config = {
          ...deepClone(this._baseConfig || DEFAULT_CONFIG),
          ...safeRemote,
          admin_lock: nextLock,
          type: `custom:${CARD_TAG}`,
          card_id: cardId,
        };
        for (const pKey of ACCESS_POLICY_KEYS) {
          this._config[pKey] =
            !policiesControlledByBackend && isAdmin
              ? normalizeAccessPolicy(safeRemote[pKey] ?? this._config[pKey], DEFAULT_CONFIG[pKey])
              : this._resolveEffectiveAccessPolicy(pKey);
        }
        if (isAdmin && !lockControlledByBackend) {
          writeLocalAdminLockOverride(cardId, nextLock, this._baseSig, remoteEnv.updated_at);
        }
        writeLocalConfigOverride(cardId, this._config, this._baseSig, remoteEnv.updated_at);
        const liveEditor = this.shadowRoot?.querySelector('[data-role="live-editor"]');
        if (liveEditor && typeof liveEditor.setConfig === "function") {
          liveEditor.setConfig(this._config);
        }
        this._applyConfigToView();
      }
    } catch (_) {
      this._hydratingUserDataKey = null;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Custom Element & Home Assistant Card Picker Registration                   */
/* -------------------------------------------------------------------------- */

if (!customElements.get(EDITOR_TAG)) {
  customElements.define(EDITOR_TAG, HomeChronicleCardEditor);
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, HomeChronicleCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: CARD_TITLE,
    description: CARD_DESCRIPTION,
    preview: true,
    documentationURL: "https://github.com/neural-tinker/home-chronicle",
  });
}

if (typeof window !== "undefined") {
  window.__forgeHaLoggedCards = window.__forgeHaLoggedCards || new Set();
  if (!window.__forgeHaLoggedCards.has("home-chronicle")) {
    window.__forgeHaLoggedCards.add("home-chronicle");
    console.info(
      `%c ${"HomeChronicle"} %c v1.0.6 `,
      "background:#0ea5e9;color:#082f49;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
      "background:#1e293b;color:#f8fafc;font-weight:600;padding:2px 6px;border-radius:0 4px 4px 0;"
    );
  }
}
