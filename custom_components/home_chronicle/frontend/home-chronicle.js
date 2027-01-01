/*!
 * HomeChronicle (home-chronicle)
 * @version 1.0.2
 * @author neural-tinker
 * @license MIT
 * Copyright (c) 2026 neural-tinker
 * Bundled Lovelace card module for Home Assistant custom integration (HACS & HA Marketplace).
 */

const CARD_TAG = "home-chronicle";
const EDITOR_TAG = `${CARD_TAG}-editor`;
const CARD_TITLE = "HomeChronicle";
const CARD_VERSION = "1.0.2";
const CARD_DESCRIPTION =
  "Household appliance group chat moderated in first person by your home itself.";
const DOMAIN = "home_chronicle";
const CARD_PREFIX = "home_chronicle";
const STORAGE_PREFIX = CARD_TAG.replace(/-/g, "_");
const ASSET_BASE_URL = `/${DOMAIN}_static/assets`;
const SAVE_DEBOUNCE_MS = 400;
const HOUSE_AVATAR_ICON = "mdi:home-heart";
const MAX_CAST_PERSONALITIES = 25;

// Populated automatically by `/ha publish` if `frontend/assets/*` exists
const INLINE_ASSETS = Object.freeze({});

const DEFAULT_CONFIG = Object.freeze({
  type: `custom:${CARD_TAG}`,
  card_id: null,
  admin_lock: true,
  title: "HomeChronicle",
  show_header: true,
  show_cast_bar: true,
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
    key: "show_cast_bar",
    label: "Show Appliance Cast Presence Strip",
    type: "boolean",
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

const FALLBACK_DEMO_STATE = Object.freeze({
  revision: 1,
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
    recommended_entity_ids: [
      "climate.living_room",
      "binary_sensor.kitchen_fridge",
      "binary_sensor.patio_door",
      "sensor.washer_power",
    ],
    selectable_entities: [],
    cast_members: [
      {
        entity_id: "climate.living_room",
        name: "Living Room Thermostat",
        role: "Hearth Keeper",
        persona: "Fussy temperature perfectionist outraged whenever doors open while heating",
        avatar: "mdi:thermostat",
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
        avatar: "mdi:door-open",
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
        avatar: "mdi:fridge-outline",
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
        avatar: "mdi:washing-machine",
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
      avatar: "mdi:door-open",
      accent_color: "#5e35b1",
      message: "Swung wide open! Letting a crisp breeze roll right into the living room.",
      trigger_context: "Patio Door → open",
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
      trigger_context: "Patio Door → open",
      ts: "Today",
      is_roast: false,
      dismissed: false,
    },
  ],
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
let haSelectorWarmPromise = null;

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

function stripUnknownConfigKeys(rawConfig) {
  if (!rawConfig || typeof rawConfig !== "object") return {};
  const cleaned = {};
  for (const key of Object.keys(rawConfig)) {
    if (ALLOWED_CONFIG_KEYS.has(key)) {
      cleaned[key] = deepClone(rawConfig[key]);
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
  if (isAdmin || !isLocked) {
    return cleaned;
  }
  const filtered = {};
  for (const key of USER_SPECIFIC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(cleaned, key)) {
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
/* Client-Side Archetype Preview Helper (Matches Backend `AUTO_CAST`)         */
/* -------------------------------------------------------------------------- */

const CLIENT_ARCHETYPES = Object.freeze([
  {
    keywords: ["fridge", "refrigerator", "freezer", "ice_maker"],
    domains: ["binary_sensor", "sensor", "switch", "climate"],
    role: "Frost Keeper",
    persona:
      "Crisp, snack-counting guardian of chilled shelves who hates indecisive door-staring and midnight raids",
    avatar: "mdi:fridge-outline",
    accent_color: "#0288d1",
  },
  {
    keywords: ["oven", "stove", "range", "cooktop", "microwave", "air_fryer", "grill"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Kitchen Furnace",
    persona:
      "Theatrical chef proud of roaring heat who feuds with the Thermostat and Fridge over kitchen temperatures",
    avatar: "mdi:stove",
    accent_color: "#e64a19",
  },
  {
    keywords: ["dishwasher", "dish_washer", "dishes"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Dish Admiral",
    persona:
      "Meticulous sanitize-cycle perfectionist judging anyone who leaves spoons in the sink",
    avatar: "mdi:dishwasher",
    accent_color: "#0097a7",
  },
  {
    keywords: ["coffee", "espresso", "kettle", "tea", "brewer"],
    domains: ["sensor", "switch", "binary_sensor"],
    role: "Brew Alchemist",
    persona:
      "Hyper-caffeinated morning barista convinced the entire household only functions because of its steam",
    avatar: "mdi:coffee-maker-outline",
    accent_color: "#8d6e63",
  },
  {
    keywords: ["dryer", "tumble"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Tumble Sage",
    persona:
      "Warm, dramatic lint-collector grumbling whenever the Washer dumps heavy wet towels on it",
    avatar: "mdi:tumble-dryer",
    accent_color: "#f57c00",
  },
  {
    keywords: ["washer", "washing", "laundry"],
    domains: ["sensor", "switch", "binary_sensor", "select"],
    role: "Suds Captain",
    persona:
      "Hardworking spin-cycle quartermaster who finishes loads loudly and passes the buck to the Dryer",
    avatar: "mdi:washing-machine",
    accent_color: "#00897b",
  },
  {
    keywords: ["vacuum", "roomba", "roborock", "dreame", "mower"],
    domains: ["vacuum", "lawn_mower", "sensor", "binary_sensor"],
    role: "Floor Ranger",
    persona:
      "Territorial crumb-hunter personally offended by stray cables, shoelaces, and muddy footprints",
    avatar: "mdi:robot-vacuum",
    accent_color: "#7cb342",
  },
  {
    keywords: ["water_heater", "boiler", "hot_water"],
    domains: ["water_heater", "climate", "sensor", "switch"],
    role: "Boiler Titan",
    persona:
      "Stoic utility-room tank grumbling whenever showers, dishes, and laundry demand hot water at once",
    avatar: "mdi:water-boiler",
    accent_color: "#d84315",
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
    persona:
      "Sharp-eyed watt accountant auditing every high-draw spike from the Dryer, Oven, and HVAC",
    avatar: "mdi:transmission-tower",
    accent_color: "#039be5",
  },
  {
    keywords: [],
    domains: ["climate"],
    role: "Hearth Keeper",
    persona:
      "Fussy temperature perfectionist outraged whenever doors or windows open while heating or cooling",
    avatar: "mdi:thermostat",
    accent_color: "#fb8c00",
  },
  {
    keywords: ["purifier", "humidifier", "dehumidifier", "fan", "air_quality"],
    domains: ["fan", "humidifier", "sensor", "switch"],
    role: "Breeze Weaver",
    persona:
      "Dramatic air-quality snob commentary-tracking cooking smoke, humidity, and stuffy rooms",
    avatar: "mdi:fan",
    accent_color: "#26a69a",
  },
  {
    keywords: [],
    domains: ["lock"],
    role: "Keymaster",
    persona:
      "No-nonsense deadbolt sentinel obsessed with perimeter security and bedtime lockups",
    avatar: "mdi:shield-lock-outline",
    accent_color: "#43a047",
  },
  {
    keywords: ["garage", "gate"],
    domains: ["cover", "binary_sensor"],
    role: "Bay Sentinel",
    persona:
      "Booming garage-bay watchman announcing arrivals and nagging if left wide open",
    avatar: "mdi:garage",
    accent_color: "#546e7a",
  },
  {
    keywords: ["door", "window", "patio", "entry", "porch"],
    domains: ["cover", "binary_sensor"],
    role: "Threshold Warden",
    persona:
      "Gossipy entryway lookout reporting breezes, deliveries, and constant in-and-out pacing",
    avatar: "mdi:door-open",
    accent_color: "#5e35b1",
  },
  {
    keywords: [],
    domains: ["media_player"],
    role: "Stage Director",
    persona:
      "Melodramatic lounge diva critiquing binge-watching marathons, playlists, and late-night pause screens",
    avatar: "mdi:television-classic",
    accent_color: "#e53935",
  },
  {
    keywords: [],
    domains: ["light", "switch"],
    role: "Lumen Sprite",
    persona:
      "Flamboyant mood-lighting diva annoyed whenever left blazing in an empty room",
    avatar: "mdi:lightbulb-on-outline",
    accent_color: "#f9a825",
  },
  {
    keywords: [],
    domains: ["sensor"],
    role: "Watt Watcher",
    persona:
      "Curious energy scout gossiping about sudden wattage surges across the house",
    avatar: "mdi:flash-outline",
    accent_color: "#039be5",
  },
  {
    keywords: [],
    domains: ["weather"],
    role: "Sky Watcher",
    persona:
      "Dramatic rooftop weather correspondent warning indoor appliances about storms, heatwaves, and frost",
    avatar: "mdi:weather-partly-cloudy",
    accent_color: "#1e88e5",
  },
]);

function inferClientCastPreview(entityId, friendlyName = "", deviceClass = "") {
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
  const hay = `${cleanId} ${cleanName} ${String(deviceClass || "")}`.toLowerCase();

  for (const arch of CLIENT_ARCHETYPES) {
    if (
      arch.keywords.length > 0 &&
      (arch.domains.length === 0 || arch.domains.includes(domain)) &&
      arch.keywords.some((kw) => hay.includes(kw))
    ) {
      return {
        entity_id: cleanId,
        name: cleanName,
        role: arch.role,
        persona: arch.persona,
        avatar: arch.avatar,
        accent_color: arch.accent_color,
      };
    }
  }
  for (const arch of CLIENT_ARCHETYPES) {
    if (arch.keywords.length === 0 && arch.domains.includes(domain)) {
      return {
        entity_id: cleanId,
        name: cleanName,
        role: arch.role,
        persona: arch.persona,
        avatar: arch.avatar,
        accent_color: arch.accent_color,
      };
    }
  }
  if (domain === "vacuum" || domain === "lawn_mower") {
    return {
      entity_id: cleanId,
      name: cleanName,
      role: "Floor Ranger",
      persona:
        "Territorial crumb-hunter personally offended by stray cables, shoelaces, and muddy footprints",
      avatar: "mdi:robot-vacuum",
      accent_color: "#7cb342",
    };
  }
  if (domain === "water_heater") {
    return {
      entity_id: cleanId,
      name: cleanName,
      role: "Boiler Titan",
      persona:
        "Stoic utility-room tank grumbling whenever showers, dishes, and laundry demand hot water at once",
      avatar: "mdi:water-boiler",
      accent_color: "#d84315",
    };
  }
  if (domain === "fan" || domain === "humidifier") {
    return {
      entity_id: cleanId,
      name: cleanName,
      role: "Breeze Weaver",
      persona:
        "Dramatic air-quality snob commentary-tracking cooking smoke, humidity, and stuffy rooms",
      avatar: "mdi:fan",
      accent_color: "#26a69a",
    };
  }
  if (domain === "cover" || domain === "binary_sensor") {
    return {
      entity_id: cleanId,
      name: cleanName,
      role: "Threshold Warden",
      persona:
        "Gossipy entryway lookout reporting breezes, deliveries, and constant in-and-out pacing",
      avatar: "mdi:door-open",
      accent_color: "#5e35b1",
    };
  }
  return {
    entity_id: cleanId,
    name: cleanName,
    role: "House Fixture",
    persona: "Opinionated household regular chiming in on daily routines",
    avatar: "mdi:robot-happy-outline",
    accent_color: "#03a9f4",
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
    this._rendered = false;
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

  set hass(hass) {
    const prevAdmin = this._hass?.user?.is_admin;
    const prevUserId = this._hass?.user?.id;
    this._hass = hass;
    if (this._rendered && (prevAdmin !== hass?.user?.is_admin || prevUserId !== hass?.user?.id)) {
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
          title="When checked, non-admin users cannot access card settings and the Settings Gear hides"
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

    this._rendered = true;
    this._syncAdminLockVisibility();
  }

  _syncAdminLockVisibility() {
    if (!this._rendered || !this.shadowRoot) return;
    const isAdminVisible = this._isVisibleAdminUser();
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
    for (const row of this.shadowRoot.querySelectorAll(".control-row")) {
      row.hidden = restrictToUserOnly && row.dataset.scope !== "user";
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
    if (key === "admin_lock" && !this._isCurrentUserAdmin()) {
      return;
    }
    if (this._isRestrictedNonAdmin() && !USER_SPECIFIC_KEYS.has(key)) {
      return;
    }
    const nextConfig = {
      ...deepClone(this._config),
      [key]: value,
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
    const preservedCardId = this._config?.card_id || generateUniqueCardId();
    const resetConfig = {
      ...deepClone(DEFAULT_CONFIG),
      type: `custom:${CARD_TAG}`,
      card_id: preservedCardId,
    };
    this._config = resetConfig;
    this._syncControlsFromConfig();
    this._emitConfigChanged(resetConfig);
  }

  _emitConfigChanged(updatedConfig) {
    if (this.dataset.role !== "live-editor" && this.dataset.liveDrawer !== "true") {
      clearUserConfigOverride(this._hass, updatedConfig.card_id || "default");
      if (
        this._hass?.user?.is_admin === true &&
        typeof this._hass.callWS === "function"
      ) {
        Promise.resolve(
          this._hass.callWS({
            type: `${DOMAIN}/mutate`,
            action: "update_global_settings",
            payload: {
              reset_admin_lock_override: true,
              admin_lock: Boolean(updatedConfig.admin_lock),
            },
            op_id: `editor_lock_${Date.now()}`,
          })
        ).catch(() => {});
      }
    }

    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: deepClone(updatedConfig) },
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
    this._chronicleState = null;
    this._statusBannerText = "";
    this._statusBannerTone = "info";
    this._statusBannerTimer = null;
    this._localBannerDismissed = false;
    this._setupSubmitting = false;
    this._setupDraftCast = [];
    this._waitingForHaSelectorDef = false;
    this._lastRenderedStateSig = "";
    this._lastChatTailId = "";
    this._stickToBottom = true;
    this._initialScrollDone = false;
    this._pendingAdminLockValue = null;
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

  _teardownModalHaSelectors() {
    for (const slotEl of this.shadowRoot?.querySelectorAll("[data-picker-slot-for]") || []) {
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
      return {
        ...member,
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
    const seen = new Set(baseIds);
    for (const item of castList) {
      const eid = String(item?.entity_id || "").trim();
      if (eid && !seen.has(eid)) {
        seen.add(eid);
        baseIds.push(eid);
      }
    }
    if (trackedMap && typeof trackedMap === "object") {
      for (const rawKey of Object.keys(trackedMap)) {
        const eid = String(rawKey || "").trim();
        if (eid && !seen.has(eid)) {
          seen.add(eid);
          baseIds.push(eid);
        }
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

    const userOrRoleChanged =
      !prevHass ||
      prevHass.user?.id !== hass?.user?.id ||
      prevHass.user?.is_admin !== hass?.user?.is_admin;
    if (userOrRoleChanged) {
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

    if (typeof customElements !== "undefined" && !customElements.get("ha-selector")) {
      ensureHaSelectorLoaded().then((loaded) => {
        const setupDlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
        if (loaded && this.isConnected && setupDlg?.open) {
          this._mountSetupEntityPicker();
        }
      });
      if (!this._waitingForHaSelectorDef && typeof customElements.whenDefined === "function") {
        this._waitingForHaSelectorDef = true;
        customElements.whenDefined("ha-selector").then(() => {
          const setupDlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
          if (this.isConnected && setupDlg?.open) {
            this._mountSetupEntityPicker();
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
    if (typeof this._pendingAdminLockValue === "boolean") {
      return;
    }
    const remoteGlobal = this._chronicleState?.global_settings;
    if (
      !remoteGlobal ||
      remoteGlobal.admin_lock_overridden !== true ||
      typeof remoteGlobal.admin_lock !== "boolean"
    ) {
      return;
    }
    const nextLock = Boolean(remoteGlobal.admin_lock);
    const isAdmin = this._isCurrentUserAdmin();
    if (Boolean(this._config?.admin_lock) === nextLock) {
      return;
    }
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
    this._syncAdminLockUi();
  }

  _computeVisibleRenderSignature(state) {
    const house = state?.house || {};
    const setup = state?.setup || {};
    const budget = state?.budget || {};
    const rawChat = Array.isArray(state?.group_chat) ? state.group_chat : [];
    const hideRoasts = Boolean(this._config?.hide_roasts);
    const maxChat = Math.max(10, Math.min(50, Number(this._config?.max_chat_messages) || 30));
    const visibleChat = rawChat
      .filter((m) => m && !m.dismissed && (!hideRoasts || !m.is_roast))
      .slice(-maxChat);
    const liveCast = this._resolveLiveCastMembers(setup);
    const activeCount = liveCast.filter((c) => c && c.is_active).length;

    return JSON.stringify({
      banner: `${this._statusBannerTone}:${this._statusBannerText}`,
      dismissed: Boolean(this._localBannerDismissed || setup.setup_banner_dismissed),
      isAdmin: this._isCurrentUserAdmin(),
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
      budget: {
        r: budget.remaining,
        c: budget.daily_cap,
      },
      cast: liveCast.map(
        (c) => `${c.entity_id}:${c.name}:${c.role}:${c.live_status}:${c.is_active}`
      ),
      chat: visibleChat.map((m) => `${m.id}:${m.message}`),
    });
  }

  _handleIncomingBackendState(snapshot, { forceRender = false } = {}) {
    if (!snapshot || typeof snapshot !== "object" || !snapshot.house) {
      return;
    }
    this._backendHydrated = true;
    this._chronicleState = snapshot;
    this._applyRemoteGlobalAdminLock();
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

    const includeRoasts = !this._config?.hide_roasts;

    if (!this._wsFetchedOnce) {
      this._wsFetchedOnce = true;
      Promise.resolve(
        this._hass.callWS({
          type: `${DOMAIN}/get_state`,
          include_roasts: includeRoasts,
        })
      )
        .then((snapshot) => {
          this._handleIncomingBackendState(snapshot);
        })
        .catch(() => {});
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
        base.house.operating_mode = String(budgetSensor.attributes?.operating_mode || "lite");
        base.setup.operating_mode = base.house.operating_mode;
        base.budget.remaining = Number(budgetSensor.state) || 0;
        base.budget.daily_cap = Number(budgetSensor.attributes?.daily_cap) || 40;
        base.budget.llm_calls_used = Number(budgetSensor.attributes?.calls_used) || 0;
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

  _showTransientBanner(text, tone = "info") {
    this._statusBannerText = String(text || "");
    this._statusBannerTone = tone;
    if (this._statusBannerTimer) {
      clearTimeout(this._statusBannerTimer);
    }
    this._renderContent();
    this._statusBannerTimer = setTimeout(() => {
      this._statusBannerTimer = null;
      this._statusBannerText = "";
      if (this.isConnected && !this._pickerPreviewMode) {
        this._renderContent();
      }
    }, 3800);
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
      if (!eid || seen.has(eid)) continue;
      seen.add(eid);
      const opt = document.createElement("option");
      opt.value = eid;
      opt.textContent = String(item.label || eid);
      selectEl.appendChild(opt);
    }

    const states = this._hass?.states || {};
    for (const eid of Object.keys(states).sort()) {
      if (seen.has(eid) || eid.includes(".home_chronicle_")) continue;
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
      sel.selector = CAST_ENTITY_SELECTOR_DESCRIPTOR;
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
    if (this._setupDraftCast.some((c) => c.entity_id === cleanId)) {
      this._haptic("selection");
      return;
    }
    if (this._setupDraftCast.length >= MAX_CAST_PERSONALITIES) {
      this._haptic("warning");
      const errBox = this.shadowRoot?.querySelector('[data-role="setup-form-error"]');
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = `Maximum of ${MAX_CAST_PERSONALITIES} personalities reached — remove one first.`;
      }
      return;
    }
    const st = this._hass?.states?.[cleanId];
    const fn = String(st?.attributes?.friendly_name || "");
    const dc = String(st?.attributes?.device_class || "");
    const preview = inferClientCastPreview(cleanId, fn, dc);
    this._setupDraftCast.push({
      entity_id: cleanId,
      default_name: preview.name,
      name: preview.name,
      role: preview.role,
      persona: "",
      default_persona: preview.persona,
      avatar: preview.avatar,
      accent_color: preview.accent_color,
      custom_role: "",
      custom_avatar: "",
      custom_accent_color: "",
    });
    this._haptic("selection");
    this._refreshSetupCastRosterDOM();
  }

  _refreshSetupCastRosterDOM() {
    const dlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    if (!dlg) return;
    const countPill = dlg.querySelector('[data-role="cast-count-pill"]');
    const rosterList = dlg.querySelector('[data-role="cast-roster-list"]');
    const quickChips = dlg.querySelector('[data-role="cast-recommended-chips"]');
    if (!rosterList) return;

    const count = this._setupDraftCast.length;
    if (countPill) {
      countPill.textContent = `${count} selected · 10–20 recommended`;
      countPill.dataset.tone =
        count >= 10 && count <= 20 ? "good" : count >= 5 ? "neutral" : "warn";
    }

    rosterList.replaceChildren();
    if (count === 0) {
      const empty = document.createElement("div");
      empty.className = "setup-empty-cast";
      empty.textContent =
        "No personalities selected yet — click Auto-Suggest Major Appliances or pick entities above.";
      rosterList.appendChild(empty);
    } else {
      this._setupDraftCast.forEach((member, idx) => {
        const row = document.createElement("div");
        row.className = "cast-edit-row";

        const iconBadge = document.createElement("div");
        iconBadge.className = "cast-edit-avatar";
        if (HEX_COLOR_RE.test(String(member.accent_color || ""))) {
          iconBadge.style.setProperty("--avatar-accent", member.accent_color);
        }
        iconBadge.appendChild(createIcon(member.avatar || "mdi:robot-happy-outline"));

        const fieldsCol = document.createElement("div");
        fieldsCol.className = "cast-edit-fields";

        const topLine = document.createElement("div");
        topLine.className = "cast-edit-top";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.className = "cast-name-input";
        nameInput.maxLength = 60;
        nameInput.placeholder = "Display Nickname";
        nameInput.setAttribute("aria-label", `Nickname for ${member.entity_id}`);
        nameInput.value = String(member.name || "");
        nameInput.addEventListener("input", () => {
          member.name = nameInput.value;
        });

        const roleTag = document.createElement("span");
        roleTag.className = "cast-role-tag";
        roleTag.textContent = String(member.role || "Appliance");
        roleTag.title = member.entity_id;

        topLine.append(nameInput, roleTag);

        const personaInput = document.createElement("input");
        personaInput.type = "text";
        personaInput.className = "cast-persona-input";
        personaInput.maxLength = 200;
        personaInput.placeholder = String(
          member.default_persona || "Optional custom personality / pet peeve…"
        );
        personaInput.setAttribute("aria-label", `Personality note for ${member.entity_id}`);
        personaInput.value = String(member.persona || "");
        personaInput.addEventListener("input", () => {
          member.persona = personaInput.value;
        });

        const idCaption = document.createElement("div");
        idCaption.className = "cast-id-caption";
        idCaption.textContent = member.entity_id;

        fieldsCol.append(topLine, personaInput, idCaption);

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "cast-remove-btn";
        removeBtn.dataset.haptic = "light";
        removeBtn.title = `Remove ${member.name || member.entity_id}`;
        removeBtn.setAttribute(
          "aria-label",
          `Remove ${member.name || member.entity_id} from group chat`
        );
        removeBtn.appendChild(createIcon("mdi:minus-circle-outline"));
        removeBtn.addEventListener("click", () => {
          this._setupDraftCast.splice(idx, 1);
          this._refreshSetupCastRosterDOM();
        });

        row.append(iconBadge, fieldsCol, removeBtn);
        rosterList.appendChild(row);
      });
    }

    if (quickChips) {
      quickChips.replaceChildren();
      const state = this._resolveEffectiveState();
      const selectable = Array.isArray(state.setup?.selectable_entities)
        ? state.setup.selectable_entities
        : [];
      const selectedSet = new Set(this._setupDraftCast.map((c) => c.entity_id));
      const unselectedRecommended = selectable
        .filter((item) => item && item.entity_id && !selectedSet.has(item.entity_id))
        .slice(0, 14);

      for (const cand of unselectedRecommended) {
        const preview = inferClientCastPreview(cand.entity_id, cand.label?.split(" — ")[0] || "");
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "quick-suggest-chip";
        chip.dataset.haptic = "light";
        chip.title = `Add ${cand.entity_id} (${preview.role})`;
        chip.setAttribute("aria-label", `Add ${preview.name} to group chat`);
        const lbl = document.createElement("span");
        lbl.textContent = `+ ${preview.name} · ${preview.role}`;
        chip.append(createIcon(preview.avatar), lbl);
        chip.addEventListener("click", () => {
          this._addEntityToSetupDraft(cand.entity_id);
        });
        quickChips.appendChild(chip);
      }
    }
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
      .filter((eid) => Boolean(eid && eid.includes(".")))
      .map((eid) => {
        const defaultName = this._resolveDefaultFriendlyName(eid, selectableById);
        const st = this._hass?.states?.[eid];
        const dc = String(st?.attributes?.device_class || "");
        const autoPreview = inferClientCastPreview(eid, defaultName, dc);
        const customEntry = customById.get(eid) || null;
        const effectiveEntry = effectiveById.get(eid) || null;
        const trackedAlias = hasTrackedMap
          ? String(setup.tracked_entities[eid] || "").trim()
          : "";
        const displayName = String(
          customEntry?.name || trackedAlias || effectiveEntry?.name || defaultName
        );
        const hasCustomPersona = Boolean(
          customEntry?.persona && customEntry.persona !== autoPreview.persona
        );
        const customRole =
          customEntry?.role && customEntry.role !== autoPreview.role
            ? String(customEntry.role)
            : "";
        const customAvatar =
          customEntry?.avatar && customEntry.avatar !== autoPreview.avatar
            ? String(customEntry.avatar)
            : "";
        const customAccent =
          customEntry?.accent_color &&
          customEntry.accent_color !== autoPreview.accent_color
            ? String(customEntry.accent_color)
            : "";

        return {
          entity_id: eid,
          default_name: defaultName,
          name: displayName,
          role: String(customRole || effectiveEntry?.role || autoPreview.role),
          persona: hasCustomPersona ? String(customEntry.persona) : "",
          default_persona: String(autoPreview.persona),
          avatar: String(customAvatar || effectiveEntry?.avatar || autoPreview.avatar),
          accent_color: String(
            customAccent || effectiveEntry?.accent_color || autoPreview.accent_color
          ),
          custom_role: customRole,
          custom_avatar: customAvatar,
          custom_accent_color: customAccent,
        };
      });

    // 1. Group Chat Personalities (~10-20 Entities)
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
    autoSuggestBtn.dataset.haptic = "light";
    const autoSuggestTxt = document.createElement("span");
    autoSuggestTxt.textContent = "Auto-Suggest Major Appliances";
    autoSuggestBtn.append(createIcon("mdi:auto-fix"), autoSuggestTxt);
    autoSuggestBtn.addEventListener("click", async () => {
      autoSuggestBtn.disabled = true;
      const res = await this._invokeBackendAction("suggest_cast_entities", {});
      autoSuggestBtn.disabled = false;
      const suggestions = Array.isArray(res?.meta?.suggestions)
        ? res.meta.suggestions
        : (setup.recommended_entity_ids || []).map((eid) =>
            inferClientCastPreview(eid, this._resolveDefaultFriendlyName(eid, selectableById))
          );
      for (const s of suggestions) {
        if (this._setupDraftCast.length >= 20) break;
        if (!s?.entity_id || this._setupDraftCast.some((c) => c.entity_id === s.entity_id)) {
          continue;
        }
        const sugId = String(s.entity_id);
        const sugDefaultName = String(
          s.name || this._resolveDefaultFriendlyName(sugId, selectableById)
        );
        this._setupDraftCast.push({
          entity_id: sugId,
          default_name: sugDefaultName,
          name: sugDefaultName,
          role: String(s.role || "Appliance"),
          persona: "",
          default_persona: String(s.persona || ""),
          avatar: String(s.avatar || "mdi:robot-happy-outline"),
          accent_color: String(s.accent_color || "#03a9f4"),
          custom_role: "",
          custom_avatar: "",
          custom_accent_color: "",
        });
      }
      this._haptic("success");
      this._refreshSetupCastRosterDOM();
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

    const quickWrap = document.createElement("div");
    quickWrap.className = "quick-suggest-wrap";
    quickWrap.dataset.role = "cast-recommended-chips";
    castSet.appendChild(quickWrap);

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
      "Automatically assign built-in appliance roles, rivalries & icons when left blank";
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
      buildNumberField("hc-batch-sec", "Scene Batch Window (sec)", curBatchSec, 10, 300)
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

    const trackedIds = [];
    const entityAliases = {};
    const customCastMembers = [];

    for (const item of this._setupDraftCast) {
      const eid = String(item.entity_id || "").trim();
      if (!eid) continue;
      trackedIds.push(eid);
      const cleanName = String(item.name || "").trim();
      const defaultName = String(item.default_name || "").trim();
      const cleanPersona = String(item.persona || "").trim();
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
    };

    this._setupSubmitting = true;
    if (confirmBtn) confirmBtn.disabled = true;
    if (errBox) errBox.hidden = true;
    this._expectHapticConfirmation("configure_chronicle_setup");

    try {
      const res = await this._hass.callWS({
        type: `${DOMAIN}/mutate`,
        action: "configure_chronicle_setup",
        payload,
        op_id: `setup_${Date.now()}`,
      });
      this._setupSubmitting = false;
      if (confirmBtn) confirmBtn.disabled = false;
      if (res && res.state && res.state.house) {
        this._backendHydrated = true;
        this._chronicleState = res.state;
      }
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
          padding: 11px 52px 10px 14px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-surface);
          background: linear-gradient(
            135deg,
            color-mix(in srgb, var(--hc-primary) 9%, var(--hc-bg)) 0%,
            color-mix(in srgb, var(--hc-info) 4%, var(--hc-bg)) 100%
          );
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          flex-shrink: 0;
        }
        .hero-header[hidden],
        .cast-bar-wrap[hidden],
        .status-banner[hidden],
        .jump-latest-btn[hidden] {
          display: none !important;
        }
        .hero-title-group {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .house-crest-btn {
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
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 0.15s ease;
        }
        .house-crest-btn:hover {
          background: color-mix(in srgb, var(--hc-primary) 22%, var(--hc-bg));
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
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }
        .meta-pill,
        .mode-pill-btn {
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
        .mode-pill-btn {
          appearance: none;
          cursor: pointer;
          color: var(--hc-text);
          border-color: color-mix(in srgb, var(--hc-primary) 35%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 9%, var(--hc-bg));
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .mode-pill-btn:hover {
          border-color: var(--hc-primary);
          background: color-mix(in srgb, var(--hc-primary) 16%, var(--hc-bg));
        }
        .meta-pill ha-icon,
        .mode-pill-btn ha-icon {
          --mdc-icon-size: 13px;
          color: var(--state-icon-color, var(--hc-primary));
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
        .icon-action-btn.subtle {
          width: 26px;
          height: 26px;
        }
        .cast-bar-wrap {
          padding: 7px 12px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-bg);
          flex-shrink: 0;
        }
        .cast-strip {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          scrollbar-width: thin;
          padding-bottom: 1px;
        }
        .cast-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 3px 9px 3px 5px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          color: var(--hc-text);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }
        .cast-chip[data-active="true"] {
          border-color: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 48%, var(--hc-border));
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 8%, var(--hc-bg));
        }
        .cast-chip:hover {
          border-color: var(--avatar-accent, var(--hc-primary));
        }
        .cast-chip-dot {
          position: relative;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 16%, var(--hc-bg));
          color: var(--avatar-accent, var(--hc-primary));
        }
        .cast-chip-dot ha-icon {
          --mdc-icon-size: 13px;
        }
        .cast-live-pip {
          position: absolute;
          right: -1px;
          bottom: -1px;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--hc-success);
          border: 1.5px solid var(--hc-bg);
        }
        .cast-chip-state {
          color: var(--hc-muted);
          font-weight: 500;
          max-width: 110px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .status-banner {
          padding: 7px 14px;
          font-size: 11.5px;
          font-weight: 600;
          background: color-mix(in srgb, var(--hc-info) 13%, var(--hc-bg));
          color: var(--hc-text);
          border-bottom: 1px solid var(--hc-border);
          flex-shrink: 0;
        }
        .status-banner[data-tone="success"] {
          background: color-mix(in srgb, var(--hc-success) 15%, var(--hc-bg));
        }
        .status-banner[data-tone="warn"] {
          background: color-mix(in srgb, var(--hc-warn) 15%, var(--hc-bg));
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
          display: inline-flex;
          align-items: center;
          gap: 5px;
          max-width: 100%;
          padding: 2px 10px;
          border-radius: 999px;
          background: var(--hc-surface);
          border: 1px solid var(--hc-border);
          color: var(--hc-muted);
          font-size: 10.5px;
          font-weight: 600;
        }
        .thread-trigger-pill ha-icon {
          --mdc-icon-size: 12px;
          color: var(--hc-primary);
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
        .chat-avatar-btn {
          appearance: none;
          padding: 0;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 15%, var(--hc-bg));
          border: 1.5px solid var(--avatar-accent, var(--hc-primary));
          color: var(--avatar-accent, var(--hc-primary));
          cursor: pointer;
          flex-shrink: 0;
          margin-top: 2px;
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
          bottom: 14px;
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
        .mode-pill-btn:focus-visible,
        .icon-action-btn:focus-visible,
        .cast-chip:focus-visible,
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
        .ha-modal-icon-btn:focus-visible,
        .ha-modal-confirm-btn:focus-visible,
        .setup-secondary-btn:focus-visible,
        .quick-suggest-chip:focus-visible,
        .cast-remove-btn:focus-visible {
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
        .quick-suggest-wrap {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }
        .quick-suggest-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px dashed var(--divider-color, rgba(0, 0, 0, 0.24));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--secondary-text-color, #727272);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .quick-suggest-chip:hover {
          border-color: var(--primary-color, #03a9f4);
          color: var(--primary-color, #03a9f4);
        }
        .quick-suggest-chip ha-icon {
          --mdc-icon-size: 13px;
        }
        .cast-roster-list {
          max-height: 270px;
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
        .cast-edit-row {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 8px 10px;
          border-radius: 9px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
        }
        .cast-edit-avatar {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--primary-color, #03a9f4)) 16%, transparent);
          color: var(--avatar-accent, var(--primary-color, #03a9f4));
          flex-shrink: 0;
          margin-top: 2px;
        }
        .cast-edit-avatar ha-icon {
          --mdc-icon-size: 16px;
        }
        .cast-edit-fields {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .cast-edit-top {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .cast-name-input,
        .cast-persona-input {
          width: 100%;
          box-sizing: border-box;
          padding: 5px 8px;
          border-radius: 6px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 12px;
        }
        .cast-name-input {
          font-weight: 600;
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
        .cast-id-caption {
          font-size: 10.5px;
          color: var(--secondary-text-color, #727272);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cast-remove-btn {
          appearance: none;
          width: 28px;
          height: 28px;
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
        }
        .cast-remove-btn:hover {
          color: var(--error-color, #db4437);
          background: color-mix(in srgb, var(--error-color, #db4437) 10%, transparent);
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
            <div class="cast-bar-wrap" data-role="cast-bar-wrap"></div>
            <div class="status-banner" data-role="status-banner" role="status" aria-live="polite" hidden></div>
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
              <ha-icon icon="mdi:arrow-down" aria-hidden="true"></ha-icon>
            </button>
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
        const distFromBottom =
          chatFeed.scrollHeight - chatFeed.scrollTop - chatFeed.clientHeight;
        this._stickToBottom = distFromBottom <= 72;
        if (jumpBtn) {
          jumpBtn.hidden = this._stickToBottom;
        }
      },
      { passive: true }
    );
    jumpBtn?.addEventListener("click", () => {
      this._stickToBottom = true;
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
        this._teardownModalHaSelectors();
        setupDlg.close();
      });
      setupDlg.addEventListener("close", () => {
        this._teardownModalHaSelectors();
      });
    }
    if (setupForm) {
      setupForm.addEventListener("submit", (ev) => {
        this._handleSetupFormSubmit(ev);
      });
    }

    this._domBuilt = true;
  }

  _scrollToLatestMessage() {
    const feed = this.shadowRoot?.querySelector('[data-role="chat-feed"]');
    if (!feed) return;
    feed.scrollTop = feed.scrollHeight;
  }

  async _handlePromptBanter() {
    const res = await this._invokeBackendAction("prompt_banter", {}, "prompt_banter");
    if (res) {
      this._stickToBottom = true;
      this._scrollToLatestMessage();
      const modeUsed = String(res.meta?.mode || "lite");
      if (modeUsed === "muted") {
        this._showTransientBanner(
          "House Voice is currently paused — enable a House Voice in Cast & AI Setup.",
          "warn"
        );
      } else {
        this._showTransientBanner(
          modeUsed === "full"
            ? "Assist / LLM posted a fresh household banter exchange!"
            : "Posted a live appliance roll-call exchange!",
          "success"
        );
      }
    }
  }

  async _handleClearChat() {
    const res = await this._invokeBackendAction("clear_chat_history", {}, "clear_chat_history");
    if (res) {
      this._stickToBottom = true;
      this._showTransientBanner("Cleared group chat history.", "info");
    }
  }

  _renderContent() {
    if (!this._domBuilt || this._pickerPreviewMode || !this.shadowRoot) return;

    const activeEl = this.shadowRoot.activeElement;
    let capturedFocusKey = "";
    if (activeEl && typeof activeEl.closest === "function") {
      const inSetupOrDrawer = activeEl.closest(
        '[data-role="setup-modal"], [data-role="settings-drawer"]'
      );
      if (!inSetupOrDrawer) {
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
    const visibleChat = rawChat
      .filter((m) => m && !m.dismissed && (!hideRoasts || !m.is_roast))
      .slice(-maxChat);
    const castMembers = this._resolveLiveCastMembers(setup);
    const isAdmin = this._isCurrentUserAdmin();

    // 1. Render Household Header & MDI-First Action Toolbar
    const headerEl = this.shadowRoot.querySelector('[data-role="hero-header"]');
    if (headerEl) {
      headerEl.hidden = !this._config.show_header;
      headerEl.replaceChildren();

      if (this._config.show_header) {
        const titleGroup = document.createElement("div");
        titleGroup.className = "hero-title-group";

        const houseBtn = document.createElement("button");
        houseBtn.type = "button";
        houseBtn.className = "house-crest-btn";
        houseBtn.dataset.haptic = "light";
        houseBtn.dataset.focusKey = "hero-house";
        houseBtn.title = `${String(house.name || "The House")} — Inspect House Voice Entity`;
        houseBtn.setAttribute("aria-label", "Inspect House Voice Entity");
        houseBtn.appendChild(createIcon(HOUSE_AVATAR_ICON));
        houseBtn.addEventListener("click", () => {
          dispatchHaMoreInfo(this, `select.${DOMAIN}_narrator_persona`);
        });

        const titlesWrap = document.createElement("div");
        titlesWrap.className = "hero-titles";

        const mainTitle = document.createElement("div");
        mainTitle.className = "card-main-title";
        mainTitle.textContent = String(this._config.title || house.name || CARD_TITLE);

        const subtitle = document.createElement("div");
        subtitle.className = "house-subtitle";
        const castTotal = castMembers.length || Number(house.cast_count) || 0;
        const activeTotal = castMembers.length
          ? castMembers.filter((c) => c && c.is_active).length
          : Number(house.active_cast_count) || 0;
        const houseNameStr = String(house.name || "The House");
        subtitle.textContent = `${houseNameStr} · ${castTotal} personalities · ${activeTotal} active`;

        titlesWrap.append(mainTitle, subtitle);
        titleGroup.append(houseBtn, titlesWrap);

        const controlsWrap = document.createElement("div");
        controlsWrap.className = "hero-controls";

        if (this._config.show_budget_badge) {
          const personaId = String(house.narrator_persona || "observant_home");
          const personaPill = document.createElement("span");
          personaPill.className = "meta-pill";
          personaPill.title = `House Narrator Voice: ${PERSONA_DISPLAY[personaId] || personaId}`;
          const personaSpan = document.createElement("span");
          personaSpan.textContent = PERSONA_DISPLAY[personaId] || personaId;
          personaPill.append(createIcon(HOUSE_AVATAR_ICON), personaSpan);
          controlsWrap.appendChild(personaPill);

          const modeEl = document.createElement(isAdmin ? "button" : "span");
          if (isAdmin) {
            modeEl.type = "button";
            modeEl.className = "mode-pill-btn";
            modeEl.dataset.haptic = "light";
            modeEl.dataset.focusKey = "hero-mode";
            modeEl.addEventListener("click", () => this._openSetupModal());
          } else {
            modeEl.className = "meta-pill";
          }

          if (house.operating_mode === "full") {
            const rem = Number(budget.remaining ?? 0);
            const cap = Number(budget.daily_cap ?? 40);
            const labelStr = isAdmin
              ? `Assist / LLM (${rem}/${cap} calls left) — Configure Cast & AI`
              : `Assist / LLM (${rem}/${cap} calls left)`;
            modeEl.title = labelStr;
            if (isAdmin) modeEl.setAttribute("aria-label", labelStr);
            const bSpan = document.createElement("span");
            bSpan.textContent = `AI · ${rem}/${cap}`;
            modeEl.append(createIcon("mdi:lightning-bolt-outline"), bSpan);
          } else {
            const labelStr = isAdmin
              ? "Built-in Local Banter — Tap to Pick Cast or Connect Assist / Ollama"
              : "Built-in Local Banter";
            modeEl.title = labelStr;
            if (isAdmin) modeEl.setAttribute("aria-label", labelStr);
            const bSpan = document.createElement("span");
            bSpan.textContent = "Local";
            modeEl.append(
              createIcon(isAdmin ? "mdi:tune-variant" : "mdi:shield-check-outline"),
              bSpan
            );
          }
          controlsWrap.appendChild(modeEl);
        }

        const nudgeBtn = document.createElement("button");
        nudgeBtn.type = "button";
        nudgeBtn.className = "icon-action-btn";
        nudgeBtn.dataset.focusKey = "toolbar:nudge";
        nudgeBtn.title = "Prompt Household Roll Call & Banter";
        nudgeBtn.setAttribute("aria-label", "Prompt Household Banter");
        nudgeBtn.appendChild(createIcon("mdi:forum-plus-outline"));
        nudgeBtn.addEventListener("click", () => {
          this._handlePromptBanter();
        });
        controlsWrap.appendChild(nudgeBtn);

        if (isAdmin) {
          const clearBtn = document.createElement("button");
          clearBtn.type = "button";
          clearBtn.className = "icon-action-btn";
          clearBtn.dataset.haptic = "heavy";
          clearBtn.dataset.focusKey = "toolbar:clear";
          clearBtn.title = "Clear Group Chat History";
          clearBtn.setAttribute("aria-label", "Clear Group Chat History");
          clearBtn.appendChild(createIcon("mdi:broom"));
          clearBtn.addEventListener("click", () => {
            this._handleClearChat();
          });

          const setupBtn = document.createElement("button");
          setupBtn.type = "button";
          setupBtn.className = "icon-action-btn";
          setupBtn.dataset.haptic = "light";
          setupBtn.dataset.focusKey = "toolbar:setup";
          setupBtn.title = "Manage 10–20 Cast Personalities & AI Setup";
          setupBtn.setAttribute("aria-label", "Open Household Cast and AI Setup");
          setupBtn.appendChild(createIcon("mdi:tune-variant"));
          setupBtn.addEventListener("click", () => {
            this._openSetupModal();
          });

          controlsWrap.append(clearBtn, setupBtn);
        }

        headerEl.append(titleGroup, controlsWrap);
      }
    }

    // 2. Render Live Cast Presence Bar
    const castBarWrap = this.shadowRoot.querySelector('[data-role="cast-bar-wrap"]');
    if (castBarWrap) {
      const showCast = Boolean(this._config.show_cast_bar) && castMembers.length > 0;
      castBarWrap.hidden = !showCast;
      castBarWrap.replaceChildren();
      if (showCast) {
        const strip = document.createElement("div");
        strip.className = "cast-strip";
        const sortedCast = [...castMembers].sort(
          (a, b) => Number(Boolean(b?.is_active)) - Number(Boolean(a?.is_active))
        );
        for (const member of sortedCast) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "cast-chip";
          chip.dataset.haptic = "light";
          chip.dataset.active = String(Boolean(member.is_active));
          chip.dataset.focusKey = `cast:${String(member.entity_id)}`;
          const accent = String(member.accent_color || "").trim();
          if (HEX_COLOR_RE.test(accent)) {
            chip.style.setProperty("--avatar-accent", accent);
          }
          const liveStr = String(member.live_status || member.state || "");
          chip.title = `${String(member.name)} (${String(member.role || "Appliance")}) — ${liveStr}`;
          chip.setAttribute(
            "aria-label",
            `Inspect ${String(member.name)}: ${liveStr || "idle"}`
          );

          const dot = document.createElement("span");
          dot.className = "cast-chip-dot";
          dot.appendChild(createIcon(member.avatar || "mdi:robot-happy-outline"));
          if (member.is_active) {
            const pip = document.createElement("span");
            pip.className = "cast-live-pip";
            dot.appendChild(pip);
          }

          const nm = document.createElement("span");
          nm.textContent = String(member.name || member.entity_id);
          chip.append(dot, nm);

          if (liveStr && liveStr !== "unknown") {
            const stSpan = document.createElement("span");
            stSpan.className = "cast-chip-state";
            stSpan.textContent = `· ${liveStr}`;
            chip.appendChild(stSpan);
          }

          chip.addEventListener("click", () => {
            dispatchHaMoreInfo(this, String(member.entity_id));
          });
          strip.appendChild(chip);
        }
        castBarWrap.appendChild(strip);
      }
    }

    // 3. Status Banner
    const bannerEl = this.shadowRoot.querySelector('[data-role="status-banner"]');
    if (bannerEl) {
      bannerEl.hidden = !this._statusBannerText;
      bannerEl.dataset.tone = this._statusBannerTone || "info";
      bannerEl.textContent = this._statusBannerText;
    }

    // 4. Chronological Group Chat Feed (Oldest -> Newest at Bottom)
    const feedEl = this.shadowRoot.querySelector('[data-role="chat-feed"]');
    if (!feedEl) return;
    const wasNearBottom =
      !this._initialScrollDone ||
      this._stickToBottom ||
      feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight <= 72;
    const prevScrollTop = feedEl.scrollTop;

    feedEl.replaceChildren();

    const bannerDismissed =
      this._localBannerDismissed || Boolean(setup.setup_banner_dismissed);
    const castCount = Number(house.cast_count ?? castMembers.length) || 0;
    if (
      isAdmin &&
      this._config.show_setup_banner !== false &&
      !bannerDismissed &&
      (house.operating_mode !== "full" || castCount < 6)
    ) {
      feedEl.appendChild(this._buildOnboardingCallout(house, castCount));
    }

    if (visibleChat.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const txt = document.createElement("span");
      txt.textContent =
        "The household chat is quiet — tap the chat-plus icon above to spark a live appliance roll call!";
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
        } else {
          threads.push({
            threadId: tid,
            trigger: String(msg.trigger_context || ""),
            ts: msg.ts,
            messages: [msg],
          });
        }
      }

      for (const thread of threads) {
        const threadEl = document.createElement("div");
        threadEl.className = "chat-thread";

        if (this._config.show_trigger_context && thread.trigger) {
          const trigRow = document.createElement("div");
          trigRow.className = "thread-trigger-row";
          const trigPill = document.createElement("div");
          trigPill.className = "thread-trigger-pill";
          const trigTxt = document.createElement("span");
          trigTxt.className = "thread-trigger-text";
          const shortTime = formatShortTimestamp(thread.ts);
          trigTxt.textContent = shortTime
            ? `${thread.trigger} · ${shortTime}`
            : thread.trigger;
          trigPill.append(createIcon("mdi:lightning-bolt-outline"), trigTxt);
          trigRow.appendChild(trigPill);
          threadEl.appendChild(trigRow);
        }

        for (const msg of thread.messages) {
          threadEl.appendChild(this._buildChatMessageRow(msg, house));
        }
        feedEl.appendChild(threadEl);
      }
    }

    const nextTailId = visibleChat.length
      ? String(visibleChat[visibleChat.length - 1]?.id || "")
      : "";
    const hasNewTail = nextTailId !== this._lastChatTailId;
    this._lastChatTailId = nextTailId;
    this._lastRenderedStateSig = this._computeVisibleRenderSignature(state);

    const jumpBtn = this.shadowRoot.querySelector('[data-role="jump-latest"]');
    if (wasNearBottom) {
      this._initialScrollDone = true;
      this._stickToBottom = true;
      this._scrollToLatestMessage();
      if (jumpBtn) jumpBtn.hidden = true;
    } else {
      feedEl.scrollTop = prevScrollTop;
      if (hasNewTail && jumpBtn) {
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

  _buildChatMessageRow(msg, house) {
    const isEntity = msg.sender_type === "entity" && Boolean(msg.sender_entity);
    const row = document.createElement("div");
    row.className = "chat-msg";
    row.dataset.sender = isEntity ? "entity" : "chronicle";

    const accent = String(msg.accent_color || "").trim();
    if (HEX_COLOR_RE.test(accent)) {
      row.style.setProperty("--avatar-accent", accent);
    }

    const rawAvatar = String(
      msg.avatar || (isEntity ? "mdi:robot-happy-outline" : HOUSE_AVATAR_ICON)
    ).trim();

    if (isEntity) {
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

    const displayName = String(
      msg.sender_name || (isEntity ? msg.sender_entity : house.name || "The House")
    );
    if (isEntity) {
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
      msg.sender_role || (!isEntity ? house.narrator_label || "The House" : "")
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

    if (msg.id) {
      const dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.className = "icon-action-btn subtle";
      dismissBtn.dataset.haptic = "light";
      dismissBtn.dataset.focusKey = `chat-dismiss:${String(msg.id)}`;
      dismissBtn.title = "Hide Message";
      dismissBtn.setAttribute("aria-label", `Hide message from ${displayName}`);
      dismissBtn.appendChild(createIcon("mdi:eye-off-outline"));
      dismissBtn.addEventListener("click", () => {
        this._invokeBackendAction("dismiss_chat_message", {
          message_id: String(msg.id),
        });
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
        ? `${countLabel} — tap tune to pick ~10–20 major household devices for richer group banter.`
        : `${countLabel} — tap tune to pick 10–20 cast devices or connect Ollama / Home Assistant Assist.`;
    copy.append(createIcon("mdi:account-group-outline"), span);

    const actions = document.createElement("div");
    actions.className = "onboarding-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "icon-action-btn subtle";
    openBtn.dataset.haptic = "light";
    openBtn.dataset.focusKey = "onboarding:setup";
    openBtn.title = "Open Household Cast & AI Setup";
    openBtn.setAttribute("aria-label", "Open Household Cast and AI Setup");
    openBtn.appendChild(createIcon("mdi:tune-variant"));
    openBtn.addEventListener("click", () => this._openSetupModal());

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
      this._invokeBackendAction("dismiss_setup_banner", { dismissed: true });
      this._renderContent();
    });

    actions.append(openBtn, closeBtn);
    box.append(copy, actions);
    return box;
  }

  _shouldHideGearForCaller() {
    if (!this._hass) return false;
    const isLocked = Boolean(this._config?.admin_lock);
    const isAdmin = this._isCurrentUserAdmin();
    return isLocked && !isAdmin && !HAS_USER_SPECIFIC_SETTINGS;
  }

  _syncAdminLockUi() {
    if (!this._domBuilt || !this.shadowRoot) return;
    const gearBtn = this.shadowRoot.querySelector('[data-role="settings-gear"]');
    const hideGear = this._shouldHideGearForCaller();
    if (gearBtn) {
      gearBtn.hidden = hideGear;
    }
    if (hideGear && this._drawerOpen) {
      this._toggleDrawer(false);
    }
    const liveEditor = this.shadowRoot.querySelector('[data-role="live-editor"]');
    if (liveEditor) {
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
        liveEditor.hass = this._hass;
        liveEditor.addEventListener("config-changed", (ev) => {
          this._handleLiveEditorConfigChanged(ev);
        });
        drawerBody.appendChild(liveEditor);
      }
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
    if (!updated || typeof updated !== "object") return;

    const cardId = this._config?.card_id || updated.card_id || "default";
    const isAdmin = this._isCurrentUserAdmin();
    const currentlyLocked = Boolean(this._config?.admin_lock);
    const prevLock = currentlyLocked;

    if (!isAdmin && currentlyLocked) {
      if (!HAS_USER_SPECIFIC_SETTINGS) {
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
    } else {
      this._config = {
        ...deepClone(DEFAULT_CONFIG),
        ...stripUnknownConfigKeys(updated),
        admin_lock: isAdmin ? Boolean(updated.admin_lock) : currentlyLocked,
        type: `custom:${CARD_TAG}`,
        card_id: cardId,
      };
    }

    this._applyConfigToView();

    const now = Date.now();
    this._localOverrideUpdatedAt = now;
    if (isAdmin) {
      const nextAdminLock = Boolean(this._config.admin_lock);
      writeLocalAdminLockOverride(cardId, nextAdminLock, this._baseSig, now);
      if (
        nextAdminLock !== prevLock &&
        cardId !== "__forge_admin_lock_probe" &&
        this._hass &&
        typeof this._hass.callWS === "function"
      ) {
        this._pendingAdminLockValue = nextAdminLock;
        Promise.resolve(
          this._hass.callWS({
            type: `${DOMAIN}/mutate`,
            action: "update_global_settings",
            payload: { admin_lock: nextAdminLock },
            op_id: `admin_lock_${now}_${Math.random().toString(36).slice(2, 7)}`,
          })
        )
          .then((res) => {
            if (this._pendingAdminLockValue === nextAdminLock) {
              this._pendingAdminLockValue = null;
            }
            if (res && res.state && res.state.house) {
              this._handleIncomingBackendState(res.state);
            }
          })
          .catch(() => {
            if (this._pendingAdminLockValue === nextAdminLock) {
              this._pendingAdminLockValue = null;
            }
          });
      }
    }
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
        const nextLock =
          isAdmin && typeof safeRemote.admin_lock === "boolean"
            ? safeRemote.admin_lock
            : effectiveLock;
        this._localOverrideUpdatedAt = remoteEnv.updated_at;
        this._config = {
          ...deepClone(this._baseConfig || DEFAULT_CONFIG),
          ...safeRemote,
          admin_lock: nextLock,
          type: `custom:${CARD_TAG}`,
          card_id: cardId,
        };
        if (isAdmin) {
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
    documentationURL: "https://github.com/neural-tinker/forge-ha",
  });
}

if (typeof window !== "undefined") {
  window.__forgeHaLoggedCards = window.__forgeHaLoggedCards || new Set();
  if (!window.__forgeHaLoggedCards.has("home-chronicle")) {
    window.__forgeHaLoggedCards.add("home-chronicle");
    console.info(
      `%c ${"HomeChronicle"} %c v1.0.2 `,
      "background:#0ea5e9;color:#082f49;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
      "background:#1e293b;color:#f8fafc;font-weight:600;padding:2px 6px;border-radius:0 4px 4px 0;"
    );
  }
}
