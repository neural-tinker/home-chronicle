/*!
 * HomeChronicle (home-chronicle)
 * @version 1.0.1
 * @author neural-tinker
 * @license MIT
 * Copyright (c) 2026 neural-tinker
 * Bundled Lovelace card module for Home Assistant custom integration (HACS & HA Marketplace).
 */

const CARD_TAG = "home-chronicle";
const EDITOR_TAG = `${CARD_TAG}-editor`;
const CARD_TITLE = "HomeChronicle";
const CARD_VERSION = "1.0.1";
const CARD_DESCRIPTION =
  "Household RPG Spark Quests, streaks, On This Day almanac, and Appliance House Chat.";
const DOMAIN = "home_chronicle";
const CARD_PREFIX = "home_chronicle";
const STORAGE_PREFIX = CARD_TAG.replace(/-/g, "_");
const ASSET_BASE_URL = `/${DOMAIN}_static/assets`;
const SAVE_DEBOUNCE_MS = 400;

// Populated automatically by `/ha publish` if `frontend/assets/*` exists
const INLINE_ASSETS = Object.freeze({});

const DEFAULT_CONFIG = Object.freeze({
  type: `custom:${CARD_TAG}`,
  card_id: null,
  admin_lock: true,
  title: "HomeChronicle",
  show_header: true,
  haptics: true,
  default_tab: "chronicle",
  hide_roasts: false,
  show_streaks: true,
  show_budget_badge: true,
  show_setup_banner: true,
  max_chat_messages: 20,
  height_mode: "auto",
  card_height: 660,
});

const EDITOR_SCHEMA = Object.freeze([
  {
    key: "title",
    label: "Card Title",
    type: "text",
    placeholder: "HomeChronicle",
  },
  {
    key: "show_header",
    label: "Show Header & XP Bar",
    type: "boolean",
  },
  {
    key: "haptics",
    label: "Haptic Feedback",
    type: "boolean",
  },
  {
    key: "default_tab",
    label: "Default View Tab",
    type: "select",
    options: [
      { value: "chronicle", label: "Chronicle (Streaks & Spark Quests)" },
      { value: "chat", label: "House Chat & Appliance Cast" },
      { value: "almanac", label: "Almanac & Unlocked Trophies" },
    ],
  },
  {
    key: "hide_roasts",
    label: "Filter Playful Roast Quips (Shared Dashboard)",
    type: "boolean",
  },
  {
    key: "show_streaks",
    label: "Show Household Streak Strip",
    type: "boolean",
  },
  {
    key: "show_budget_badge",
    label: "Show Storyteller Mode & Budget Pills",
    type: "boolean",
  },
  {
    key: "show_setup_banner",
    label: "Show Quick-Start & AI Setup Guide Banner",
    type: "boolean",
  },
  {
    key: "max_chat_messages",
    label: "Visible House Chat Messages",
    type: "range",
    min: 5,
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

const USER_SPECIFIC_KEYS = Object.freeze(
  new Set(
    EDITOR_SCHEMA.filter((field) => field && field.scope === "user" && field.key).map(
      (field) => field.key
    )
  )
);
const HAS_USER_SPECIFIC_SETTINGS = USER_SPECIFIC_KEYS.size > 0;

const PERSONA_DISPLAY = Object.freeze({
  off: "Off (Muted)",
  home_narrator: "Home Narrator",
  victorian_butler: "Victorian Butler",
  ship_ai: "Starship AI",
  noir_detective: "Noir Detective",
  sarcastic_roommate: "Sarcastic Roommate",
  custom: "Custom Persona",
});

const FULL_PERSONA_OPTIONS = Object.freeze([
  { value: "home_narrator", label: "Home Narrator (Warm RPG Keeper)" },
  { value: "victorian_butler", label: "Victorian Butler (Polite & Poised)" },
  { value: "ship_ai", label: "Starship AI (Orbital Telemetry)" },
  { value: "noir_detective", label: "Noir Detective (1940s Private Eye)" },
  { value: "sarcastic_roommate", label: "Sarcastic Roommate (Affectionate Wit)" },
  { value: "custom", label: "Custom Persona Prompt" },
  { value: "off", label: "Off (Mute Narration)" },
]);

const LITE_PERSONA_OPTIONS = Object.freeze([
  { value: "home_narrator", label: "Home Narrator (Built-in Local Voice)" },
  { value: "off", label: "Off (Mute Narration)" },
]);

const FALLBACK_DEMO_STATE = Object.freeze({
  revision: 1,
  house: {
    name: "Home",
    operating_mode: "lite",
    conversation_agent_id: null,
    narrator_persona: "home_narrator",
    xp: 120,
    level: 1,
    xp_to_next_level: 130,
    title: "Humble Hearth",
    tracked_count: 3,
    cast_count: 3,
    spark_pulse_ready: true,
  },
  setup: {
    operating_mode: "lite",
    conversation_agent_id: "",
    available_agents: [
      {
        id: "conversation.home_assistant",
        name: "Home Assistant Assist",
        kind: "built_in",
        hint: "Default Home Assistant Assist Pipeline",
      },
    ],
    narrator_persona: "home_narrator",
    custom_persona_prompt: "",
    auto_cast_appliances: true,
    tracked_devices: [
      {
        entity_id: "binary_sensor.front_door",
        alias: "Front Door",
        state: "off",
        icon: "mdi:door-closed",
      },
      {
        entity_id: "lock.front_lock",
        alias: "Front Lock",
        state: "locked",
        icon: "mdi:lock-outline",
      },
      {
        entity_id: "climate.living_room",
        alias: "Living Room",
        state: "heat",
        icon: "mdi:thermostat",
      },
    ],
    selectable_entities: [],
    cast_members: [
      {
        entity_id: "binary_sensor.front_door",
        name: "Front Door",
        role: "Threshold Warden",
        avatar: "mdi:door-open",
        accent_color: "#5e35b1",
      },
      {
        entity_id: "lock.front_lock",
        name: "Front Lock",
        role: "Keymaster",
        avatar: "mdi:shield-lock-outline",
        accent_color: "#43a047",
      },
      {
        entity_id: "climate.living_room",
        name: "Living Room",
        role: "Hearth Keeper",
        avatar: "mdi:thermostat",
        accent_color: "#fb8c00",
      },
    ],
    setup_banner_dismissed: false,
  },
  budget: {
    daily_cap: 20,
    llm_calls_used: 0,
    remaining: 20,
    in_priority_reserve: false,
    quiet_hours_active: false,
  },
  streaks: {
    secure_threshold: {
      id: "secure_threshold",
      title: "Sealed Thresholds",
      description: "No exterior door or garage left open longer than 15 minutes.",
      how_to_complete: "Keep tracked doors & garage closed (never open > 15 min) until midnight.",
      status_label: "Safe Today (+1d at 00:00)",
      status_tone: "success",
      type: "avoidance",
      current: 2,
      best: 5,
      violated_today: false,
      matched_devices: [
        {
          entity_id: "binary_sensor.front_door",
          alias: "Front Door",
          state: "off",
          icon: "mdi:door-closed",
        },
      ],
    },
    morning_ritual: {
      id: "morning_ritual",
      title: "Morning Spark",
      description: "Morning household activity recorded between 05:30 and 10:30.",
      how_to_complete: "Trigger any tracked door, light, climate, media, or sensor between 05:30 and 10:30.",
      status_label: "Done Today",
      status_tone: "success",
      type: "habit",
      current: 3,
      best: 4,
      completed_today: true,
      matched_devices: [
        {
          entity_id: "binary_sensor.front_door",
          alias: "Front Door",
          state: "off",
          icon: "mdi:door-closed",
        },
      ],
    },
  },
  quests: {
    active: [
      {
        id: "core_first_spark",
        source: "core",
        title: "First Spark Check-In",
        flavor: "Wake up the household ledger with a quick live check-in or device action.",
        how_to_complete: "Tap the Spark Pulse wand in the toolbar, or trigger any tracked home device once.",
        xp: 75,
        rarity: "common",
        is_completable: true,
        progress: { current: 0, target: 1 },
        progress_pct: 0,
        progress_label: "Ready · Tap Spark Pulse",
        matched_devices: [],
      },
      {
        id: "core_portal_patrol",
        source: "core",
        title: "Portal Patrol",
        flavor: "Footsteps and fresh air keep the manor lively.",
        how_to_complete: "Open or close Front Door 3 times within 60 min.",
        xp: 100,
        rarity: "common",
        is_completable: true,
        progress: { current: 1, target: 3 },
        progress_pct: 33,
        progress_label: "1 / 3 events · 60 min window",
        matched_devices: [
          {
            entity_id: "binary_sensor.front_door",
            alias: "Front Door",
            state: "off",
            icon: "mdi:door-closed",
          },
        ],
      },
      {
        id: "core_keeper_of_keys",
        source: "core",
        title: "Three-Night Watch",
        flavor: "Steady daily habits turn a house into a stronghold.",
        how_to_complete: "Reach 3 consecutive days on any household streak (rolls over at midnight).",
        xp: 250,
        rarity: "epic",
        is_completable: true,
        progress: { current: 2, target: 3 },
        progress_pct: 67,
        progress_label: "2 / 3 streak days",
        matched_devices: [],
      },
    ],
    unlocked: [
      {
        id: "core_dawn_chronicle",
        title: "Dawn Awakens",
        rarity: "common",
        xp: 120,
        unlocked_at: "Today · 07:45",
        flavor_text:
          "Home Narrator notes the first morning stirrings across the threshold (+120 XP).",
      },
    ],
  },
  group_chat: [
    {
      id: "welcome_chronicle",
      sender_type: "chronicle",
      sender_entity: null,
      sender_name: "Home Narrator",
      avatar: "mdi:book-open-page-variant-outline",
      accent_color: "",
      message:
        "Welcome to HomeChronicle! Tap Spark Pulse for +75 XP, tap any quest to inspect matching devices, or open AI Setup anytime.",
      ts: "Today",
      is_roast: false,
      dismissed: false,
    },
  ],
  almanac_today: [],
  weekly_recap: null,
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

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
    ...deepClone(config),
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
      config: deepClone(rawEntry.config),
    };
  }
  return {
    base_sig: "",
    updated_at: 0,
    config: deepClone(rawEntry),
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
    config: deepClone(config),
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
  if (isAdmin || !isLocked) {
    return deepClone(candidateConfig);
  }
  const filtered = {};
  for (const key of USER_SPECIFIC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(candidateConfig, key)) {
      filtered[key] = deepClone(candidateConfig[key]);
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
  icon.setAttribute("icon", String(mdiName || "mdi:star-four-points-outline"));
  if (ariaHidden) {
    icon.setAttribute("aria-hidden", "true");
  }
  return icon;
}

function isClickOutsideDialogBox(event, dialogEl) {
  if (!dialogEl || event.target !== dialogEl) return false;
  const rect = dialogEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const inside =
    rect.top <= event.clientY &&
    event.clientY <= rect.top + rect.height &&
    rect.left <= event.clientX &&
    event.clientX <= rect.left + rect.width;
  return !inside;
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
    const incoming = deepClone(config || {});
    this._config = {
      ...deepClone(DEFAULT_CONFIG),
      ...incoming,
      type: `custom:${CARD_TAG}`,
      card_id: incoming.card_id || this._config.card_id || null,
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
          margin-bottom: 12px;
          border-radius: 9px;
          border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.14)));
          background: var(--secondary-background-color, rgba(3, 169, 244, 0.08));
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 9%, var(--secondary-background-color, #f5f5f5));
        }
        .admin-lock-row[hidden],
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
    const adminLockRow = this.shadowRoot.querySelector('[data-role="admin-lock-row"]');
    if (adminLockRow) {
      adminLockRow.hidden = !this._isVisibleAdminUser();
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
/* Main Companion Custom Card (`<home-chronicle>`)                            */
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
    this._activeTab = "chronicle";
    this._userSelectedTab = false;
    this._statusBannerText = "";
    this._statusBannerTone = "info";
    this._statusBannerTimer = null;
    this._inspectedItem = null; // { kind: "quest" | "streak", id: string }
    this._localBannerDismissed = false;
    this._setupSubmitting = false;
    this._lastRenderedStateSig = "";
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

    const clonedIncoming = deepClone(config);
    const resolvedCardId = clonedIncoming.card_id || this._config?.card_id || "default";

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

    if (!this._userSelectedTab) {
      const candidateTab = String(this._config.default_tab || "chronicle");
      this._activeTab = ["chronicle", "chat", "almanac"].includes(candidateTab)
        ? candidateTab
        : "chronicle";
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

  _getWatchedEntityIds() {
    return [
      `sensor.${DOMAIN}_house_level`,
      `sensor.${DOMAIN}_latest_unlock`,
      `sensor.${DOMAIN}_llm_budget_remaining`,
      `select.${DOMAIN}_narrator_persona`,
      `switch.${DOMAIN}_notifications_enabled`,
    ];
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

    const watchedIds = this._getWatchedEntityIds();
    const watchedChanged = watchedIds.some(
      (entityId) => prevHass?.states?.[entityId] !== hass?.states?.[entityId]
    );
    if (watchedChanged && !this._backendHydrated) {
      this._renderContent();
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
    const streaksMap = state?.streaks || {};
    const activeQuests = Array.isArray(state?.quests?.active) ? state.quests.active : [];
    const unlockedQuests = Array.isArray(state?.quests?.unlocked) ? state.quests.unlocked : [];
    const rawChat = Array.isArray(state?.group_chat) ? state.group_chat : [];
    const hideRoasts = Boolean(this._config?.hide_roasts);
    const maxChat = Math.max(5, Math.min(50, Number(this._config?.max_chat_messages) || 20));
    const visibleChat = rawChat
      .filter((m) => m && !m.dismissed && (!hideRoasts || !m.is_roast))
      .slice(-maxChat);
    const almanacToday = Array.isArray(state?.almanac_today) ? state.almanac_today : [];
    const detailDlg = this.shadowRoot?.querySelector('[data-role="detail-modal"]');
    const openInsp =
      detailDlg && detailDlg.open && this._inspectedItem
        ? `${this._inspectedItem.kind}:${this._inspectedItem.id}`
        : "";

    const proj = {
      tab: this._activeTab,
      banner: `${this._statusBannerTone}:${this._statusBannerText}`,
      dismissed: Boolean(this._localBannerDismissed || setup.setup_banner_dismissed),
      isAdmin: this._isCurrentUserAdmin(),
      cfgSig: computeConfigSignature(this._config),
      openInsp,
      rev: Number(state?.revision) || 0,
      house: {
        n: house.name,
        m: house.operating_mode,
        a: house.conversation_agent_id,
        p: house.narrator_persona,
        x: house.xp,
        l: house.level,
        nx: house.xp_to_next_level,
        t: house.title,
        tc: house.tracked_count,
        sp: house.spark_pulse_ready,
      },
      budget: {
        r: budget.remaining,
        c: budget.daily_cap,
        pr: budget.in_priority_reserve,
      },
      chatCount: visibleChat.length,
      almanacCount: almanacToday.length,
      unlockedCount: unlockedQuests.length,
      latestUnlockId: unlockedQuests.length
        ? unlockedQuests[unlockedQuests.length - 1]?.id
        : "",
    };

    if (this._activeTab === "chronicle" || openInsp) {
      proj.streaks = Object.values(streaksMap)
        .filter((s) => s && typeof s === "object")
        .map((s) => [
          s.id,
          s.current,
          s.best,
          s.violated_today,
          s.completed_today,
          s.status_label,
          s.status_tone,
          s.last_broken_reason,
          openInsp.startsWith("streak:")
            ? (s.matched_devices || []).map((d) => `${d.entity_id}:${d.state}`)
            : "",
        ]);
      proj.quests = activeQuests.map((q) => [
        q.id,
        q.title,
        q.xp,
        q.rarity,
        q.how_to_complete,
        q.progress_pct,
        q.progress_label,
        (q.matched_devices || []).slice(0, openInsp ? 8 : 3).map((d) => `${d.entity_id}:${d.alias}:${d.state}`),
      ]);
    }
    if (this._activeTab === "chat") {
      proj.cast = (setup.cast_members || []).map((c) => `${c.entity_id}:${c.name}:${c.role}`);
      proj.chat = visibleChat.map((m) => `${m.id}:${m.message}`);
    }
    if (this._activeTab === "almanac") {
      proj.almanac = almanacToday.map((a) => `${a.year}:${JSON.stringify(a.highlights || {})}`);
      proj.unlocked = unlockedQuests.map((u) => `${u.id}:${u.unlocked_at}`);
      proj.recap = state?.weekly_recap?.summary || "";
    }
    return JSON.stringify(proj);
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
          ? "Default Home Assistant Assist Pipeline"
          : "Local / Cloud LLM Conversation Agent",
      });
    }
    if (out.length === 0) {
      out.push({
        id: "conversation.home_assistant",
        name: "Home Assistant Assist",
        kind: "built_in",
        hint: "Default Home Assistant Assist Pipeline",
      });
    }
    return out;
  }

  _resolveEffectiveState() {
    if (this._chronicleState && typeof this._chronicleState === "object") {
      return this._chronicleState;
    }

    const lvlSensor = this._hass?.states?.[`sensor.${DOMAIN}_house_level`];
    if (lvlSensor) {
      const unlockSensor = this._hass?.states?.[`sensor.${DOMAIN}_latest_unlock`];
      const budgetSensor = this._hass?.states?.[`sensor.${DOMAIN}_llm_budget_remaining`];
      const personaSelect = this._hass?.states?.[`select.${DOMAIN}_narrator_persona`];
      const base = deepClone(FALLBACK_DEMO_STATE);
      base.house.level = Number(lvlSensor.state) || 1;
      base.house.xp = Number(lvlSensor.attributes?.xp) || 0;
      base.house.xp_to_next_level = Number(lvlSensor.attributes?.xp_to_next_level) || 250;
      base.house.title = String(lvlSensor.attributes?.title || "Humble Hearth");
      base.setup.available_agents = this._discoverClientConversationAgents();
      if (personaSelect && personaSelect.state) {
        base.house.narrator_persona = String(personaSelect.state);
        base.setup.narrator_persona = String(personaSelect.state);
      }
      if (budgetSensor) {
        base.house.operating_mode = String(budgetSensor.attributes?.operating_mode || "lite");
        base.setup.operating_mode = base.house.operating_mode;
        base.budget.remaining = Number(budgetSensor.state) || 0;
        base.budget.daily_cap = Number(budgetSensor.attributes?.daily_cap) || 20;
        base.budget.llm_calls_used = Number(budgetSensor.attributes?.calls_used) || 0;
        base.budget.in_priority_reserve = Boolean(budgetSensor.attributes?.in_priority_reserve);
      }
      if (unlockSensor && unlockSensor.state && unlockSensor.state !== "Awaiting First Chronicle") {
        base.quests.unlocked = [
          {
            id: "latest_sensor_unlock",
            title: String(unlockSensor.state),
            rarity: String(unlockSensor.attributes?.rarity || "common"),
            xp: Number(unlockSensor.attributes?.xp) || 100,
            unlocked_at: String(unlockSensor.attributes?.unlocked_at || ""),
            flavor_text: String(unlockSensor.attributes?.flavor_text || ""),
          },
        ];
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

    // Skip soft-keyboard resize collapse when drawer or top-layer modal holds focus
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

  /* ----------------------- Top-Layer `<dialog>` Modals --------------------- */

  _closeOverflowMenu(dialogEl) {
    if (!dialogEl) return;
    const menu = dialogEl.querySelector('[data-role="modal-overflow-menu"]');
    const trigger = dialogEl.querySelector('[data-modal-action="overflow"]');
    if (menu) menu.hidden = true;
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  _openModalDialog(dialogEl) {
    if (!dialogEl || dialogEl.open) return;
    this._closeOverflowMenu(dialogEl);
    if (typeof dialogEl.showModal === "function") {
      dialogEl.showModal();
    } else {
      dialogEl.setAttribute("open", "");
    }
  }

  _openInspectorModal(kind, itemId) {
    this._inspectedItem = { kind, id: String(itemId || "") };
    this._populateInspectorModal();
    const dlg = this.shadowRoot?.querySelector('[data-role="detail-modal"]');
    this._openModalDialog(dlg);
  }

  _populateInspectorModal() {
    const dlg = this.shadowRoot?.querySelector('[data-role="detail-modal"]');
    if (!dlg || !this._inspectedItem) return;

    const state = this._resolveEffectiveState();
    const { kind, id } = this._inspectedItem;
    const titleEl = dlg.querySelector('[data-role="detail-modal-title"]');
    const bodyEl = dlg.querySelector('[data-role="detail-modal-body"]');
    const deleteMenuRow = dlg.querySelector('[data-menu-action="delete"]');
    const deleteDivider = dlg.querySelector('[data-role="delete-menu-divider"]');
    if (!titleEl || !bodyEl) return;

    bodyEl.replaceChildren();

    let item = null;
    if (kind === "quest") {
      const active = Array.isArray(state.quests?.active) ? state.quests.active : [];
      item = active.find((q) => String(q?.id) === id) || null;
    } else {
      const streaks = state.streaks || {};
      item = streaks[id] || Object.values(streaks).find((s) => String(s?.id) === id) || null;
    }

    if (!item) {
      titleEl.textContent = "Completed!";
      const doneNote = document.createElement("div");
      doneNote.className = "inspector-callout";
      doneNote.textContent = "This chronicle milestone has been completed or refreshed.";
      bodyEl.appendChild(doneNote);
      if (deleteMenuRow) deleteMenuRow.hidden = true;
      if (deleteDivider) deleteDivider.hidden = true;
      return;
    }

    const canDismissQuest = kind === "quest" && item.source === "llm" && Boolean(item.id);
    if (deleteMenuRow) deleteMenuRow.hidden = !canDismissQuest;
    if (deleteDivider) deleteDivider.hidden = !canDismissQuest;

    titleEl.textContent = String(item.title || (kind === "quest" ? "Spark Quest" : "Household Streak"));

    // Top summary pills
    const metaRow = document.createElement("div");
    metaRow.className = "inspector-meta-row";

    if (kind === "quest") {
      const rarity = String(item.rarity || "common").toLowerCase();
      const rarityPill = document.createElement("span");
      rarityPill.className = "rarity-pill";
      rarityPill.dataset.rarity = rarity;
      rarityPill.textContent = rarity;

      const xpPill = document.createElement("span");
      xpPill.className = "xp-pill";
      xpPill.textContent = `+${Number(item.xp) || 100} XP`;

      const srcPill = document.createElement("span");
      srcPill.className = "meta-pill";
      srcPill.textContent = item.source === "llm" ? "AI Quest" : "Spark Quest";
      metaRow.append(rarityPill, xpPill, srcPill);
    } else {
      const typePill = document.createElement("span");
      typePill.className = "meta-pill";
      typePill.textContent =
        item.type === "avoidance" ? "Daily Guard Streak" : "Daily Habit Streak";

      const countPill = document.createElement("span");
      countPill.className = "xp-pill";
      countPill.textContent = `${Number(item.current) || 0}d · Best ${Number(item.best) || 0}d`;

      const statusPill = document.createElement("span");
      statusPill.className = "streak-status-pill";
      statusPill.dataset.tone = String(item.status_tone || "idle");
      statusPill.textContent = String(item.status_label || "Active");

      metaRow.append(typePill, countPill, statusPill);
    }
    bodyEl.appendChild(metaRow);

    if (item.flavor || item.description) {
      const flavorP = document.createElement("p");
      flavorP.className = "inspector-flavor";
      flavorP.textContent = String(item.flavor || item.description || "");
      bodyEl.appendChild(flavorP);
    }

    // How-to-Complete Checklist Box
    const howBox = document.createElement("section");
    howBox.className = "inspector-section";
    const howHeading = document.createElement("h2");
    howHeading.className = "inspector-heading";
    howHeading.textContent = "What Is Needed to Complete It";
    howBox.appendChild(howHeading);

    const stepList = document.createElement("ol");
    stepList.className = "inspector-steps";
    const steps =
      Array.isArray(item.steps) && item.steps.length > 0
        ? item.steps
        : [
            `How to complete: ${String(item.how_to_complete || item.description || item.flavor || "")}`,
          ];
    for (const sText of steps) {
      const li = document.createElement("li");
      li.textContent = String(sText);
      stepList.appendChild(li);
    }
    howBox.appendChild(stepList);

    if (kind === "quest") {
      const pct = Math.min(
        100,
        Math.max(
          0,
          Number.isFinite(Number(item.progress_pct))
            ? Number(item.progress_pct)
            : Math.round(
                ((Number(item.progress?.current) || 0) /
                  Math.max(1, Number(item.progress?.target) || 1)) *
                  100
              )
        )
      );
      const progRow = document.createElement("div");
      progRow.className = "quest-progress-row";
      const progBar = document.createElement("div");
      progBar.className = "quest-progress-bar";
      const progFill = document.createElement("div");
      progFill.className = "quest-progress-fill";
      progFill.style.width = `${pct}%`;
      progBar.appendChild(progFill);
      const progLbl = document.createElement("span");
      progLbl.className = "quest-progress-label";
      progLbl.textContent = String(
        item.progress_label ||
          `${Number(item.progress?.current) || 0} / ${Math.max(1, Number(item.progress?.target) || 1)}`
      );
      progRow.append(progBar, progLbl);
      howBox.appendChild(progRow);
    }
    bodyEl.appendChild(howBox);

    // Quick Spark Pulse CTA if this is the starter check-in quest
    if (kind === "quest" && (item.id === "core_first_spark" || item.rule?.allow_spark_pulse)) {
      const pulseCta = document.createElement("button");
      pulseCta.type = "button";
      pulseCta.className = "inspector-cta-btn";
      pulseCta.dataset.focusKey = "insp-pulse";
      const lbl = document.createElement("span");
      lbl.textContent = "Complete Now with Spark Pulse (+75 XP)";
      pulseCta.append(createIcon("mdi:auto-fix"), lbl);
      pulseCta.addEventListener("click", async () => {
        await this._invokeBackendAction("spark_pulse", {}, "spark_pulse");
        dlg.close();
        this._showTransientBanner("First Spark Check-In unlocked! (+75 XP)", "success");
      });
      bodyEl.appendChild(pulseCta);
    }

    // Eligible Home Devices section
    const devSection = document.createElement("section");
    devSection.className = "inspector-section";
    const devHeading = document.createElement("h2");
    devHeading.className = "inspector-heading";
    devHeading.textContent = "Matching Watched Devices in Your Home";
    devSection.appendChild(devHeading);

    const matched = Array.isArray(item.matched_devices) ? item.matched_devices : [];
    if (matched.length > 0) {
      const devList = document.createElement("div");
      devList.className = "device-chip-grid";
      for (const dev of matched) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "device-state-chip";
        chip.dataset.haptic = "light";
        chip.dataset.focusKey = `insp-dev:${String(dev.entity_id)}`;
        chip.title = `Inspect ${String(dev.alias || dev.entity_id)}`;
        chip.setAttribute(
          "aria-label",
          `Inspect ${String(dev.alias || dev.entity_id)} (${String(dev.state || "unknown")})`
        );
        const nameSpan = document.createElement("span");
        nameSpan.className = "device-chip-name";
        nameSpan.textContent = String(dev.alias || dev.entity_id);
        const stateSpan = document.createElement("span");
        stateSpan.className = "device-chip-val";
        stateSpan.textContent = String(dev.state || "unknown");
        chip.append(createIcon(dev.icon || "mdi:cube-outline"), nameSpan, stateSpan);
        chip.addEventListener("click", () => {
          dlg.close();
          dispatchHaMoreInfo(this, String(dev.entity_id));
        });
        devList.appendChild(chip);
      }
      devSection.appendChild(devList);
    } else {
      const helper = document.createElement("div");
      helper.className = "inspector-callout";
      helper.textContent =
        kind === "quest" && item.rule?.primitive === "streak_days"
          ? "Progress advances automatically whenever any household Habit or Guard streak increments at midnight."
          : "No specific device is needed for Spark Pulse, or open AI & Household Setup (tune icon) to add more rooms and sensors.";
      devSection.appendChild(helper);
    }
    bodyEl.appendChild(devSection);
  }

  _openSetupModal() {
    if (!this._isCurrentUserAdmin()) {
      this._haptic("warning");
      this._showTransientBanner("Only Home Assistant Admins can change AI & device setup.", "warn");
      return;
    }
    const dlg = this.shadowRoot?.querySelector('[data-role="setup-modal"]');
    if (!dlg) return;
    this._populateSetupModal(dlg);
    this._openModalDialog(dlg);
  }

  _populateSetupModal(dlg) {
    const bodyEl = dlg.querySelector('[data-role="setup-modal-body"]');
    if (!bodyEl) return;
    bodyEl.replaceChildren();

    const state = this._resolveEffectiveState();
    const house = state.house || {};
    const setup = state.setup || {};
    const curMode = String(setup.operating_mode || house.operating_mode || "lite");
    const curAgent = String(setup.conversation_agent_id || house.conversation_agent_id || "");
    const curPersona = String(setup.narrator_persona || house.narrator_persona || "home_narrator");
    const curCustomPrompt = String(setup.custom_persona_prompt || "");
    const curAutoCast = setup.auto_cast_appliances !== false;
    const curHouseName = String(house.name || "Home");

    const agents =
      Array.isArray(setup.available_agents) && setup.available_agents.length > 0
        ? setup.available_agents
        : this._discoverClientConversationAgents();
    const knownAgentIds = new Set(agents.map((a) => String(a.id)));
    const initialSelectVal =
      curAgent && !knownAgentIds.has(curAgent)
        ? "__custom__"
        : curAgent || String(agents[0]?.id || "conversation.home_assistant");

    // 1. Mode Choice Fieldset (2 radio options per Modern Web Guidance Forms rule)
    const modeSet = document.createElement("fieldset");
    modeSet.className = "setup-fieldset";
    const modeLegend = document.createElement("legend");
    modeLegend.className = "setup-legend";
    modeLegend.textContent = "1. Choose Your Storyteller Engine";
    modeSet.appendChild(modeLegend);

    const modeOptions = [
      {
        value: "lite",
        title: "Built-in Local Storyteller (No AI Needed)",
        desc: "100% local & zero external APIs. Includes device-matched Spark Quests, streaks, and auto-cast appliance quips right away.",
        icon: "mdi:shield-check-outline",
      },
      {
        value: "full",
        title: "Assist / Local LLM Mode (Ollama, HA Assist, OpenAI, Gemini)",
        desc: "Connects a Home Assistant Conversation Agent for dynamic multi-appliance AI group chat, custom voices, and AI-crafted quests.",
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
    bodyEl.appendChild(modeSet);

    // 2. Local / Assist LLM Connection Box
    const aiSet = document.createElement("fieldset");
    aiSet.className = "setup-fieldset";
    aiSet.dataset.role = "ai-agent-section";
    const aiLegend = document.createElement("legend");
    aiLegend.className = "setup-legend";
    aiLegend.textContent = "2. Connect & Test a Local LLM (Ollama) or Assist Agent";
    aiSet.appendChild(aiLegend);

    const howGuide = document.createElement("div");
    howGuide.className = "setup-guide-steps";
    const guideTitle = document.createElement("div");
    guideTitle.className = "setup-guide-title";
    guideTitle.textContent = "How to add Ollama (Local LLM) or an Assist AI in Home Assistant:";
    const guideOl = document.createElement("ol");
    guideOl.className = "inspector-steps";
    for (const line of [
      "Go to Home Assistant Settings → Devices & Services → + Add Integration, then add Ollama (for a local LLM) or OpenAI / Google Gemini / Anthropic.",
      "Make sure Conversation / Assist is enabled on that integration (or create a pipeline in Settings → Voice Assistants).",
      "Pick your agent from the dropdown below, click Test Agent to verify, then tap the top-right checkmark to save!",
    ]) {
      const li = document.createElement("li");
      li.textContent = line;
      guideOl.appendChild(li);
    }
    howGuide.append(guideTitle, guideOl);
    aiSet.appendChild(howGuide);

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
      const tag = ag.kind === "llm" ? "LLM Agent" : "HA Pipeline";
      o.textContent = `${String(ag.name || ag.id)} — ${tag} (${String(ag.id)})`;
      agentSelect.appendChild(o);
    }
    const customOpt = document.createElement("option");
    customOpt.value = "__custom__";
    customOpt.textContent = "Enter Custom Conversation Agent ID…";
    agentSelect.appendChild(customOpt);
    agentSelect.value = initialSelectVal;
    agentField.append(agentLabel, agentSelect);
    aiSet.appendChild(agentField);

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
    aiSet.appendChild(customAgentWrap);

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
          meta.error || "Could not reach agent. Check Settings → Devices & Services."
        );
      }
    });

    testRow.append(testBtn, testStatus);
    aiSet.appendChild(testRow);
    bodyEl.appendChild(aiSet);

    // 3. Narrator Voice, Household Name & Auto-Cast
    const voiceSet = document.createElement("fieldset");
    voiceSet.className = "setup-fieldset";
    const voiceLegend = document.createElement("legend");
    voiceLegend.className = "setup-legend";
    voiceLegend.textContent = "3. Narrator Voice & Appliance Auto-Cast";
    voiceSet.appendChild(voiceLegend);

    const houseField = document.createElement("div");
    houseField.className = "setup-field";
    const houseLbl = document.createElement("label");
    houseLbl.className = "setup-label";
    houseLbl.setAttribute("for", "hc-house-name");
    houseLbl.textContent = "Household Name";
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
    personaLbl.textContent = "Narrator Personality";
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
    customPromptLbl.textContent = "Custom Persona Voice Prompt (max 350 chars)";
    const customPromptArea = document.createElement("textarea");
    customPromptArea.id = "hc-custom-prompt";
    customPromptArea.name = "custom_persona_prompt";
    customPromptArea.rows = 2;
    customPromptArea.maxLength = 350;
    customPromptArea.placeholder = "Example: Cheerful dungeon master narrating household quests…";
    customPromptArea.value = curCustomPrompt;
    customPromptWrap.append(customPromptLbl, customPromptArea);
    voiceSet.appendChild(customPromptWrap);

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
      "Automatically cast tracked appliances with playful roles & icons (no JSON needed)";
    autoCastRow.append(autoCastInput, autoCastTxt);
    voiceSet.appendChild(autoCastRow);
    bodyEl.appendChild(voiceSet);

    const syncModeDependentFields = () => {
      const selectedMode =
        bodyEl.querySelector('input[name="operating_mode"]:checked')?.value || "lite";
      aiSet.dataset.inactive = String(selectedMode !== "full");
      const opts = selectedMode === "full" ? FULL_PERSONA_OPTIONS : LITE_PERSONA_OPTIONS;
      const prevVal = personaSelect.value || curPersona;
      personaSelect.replaceChildren();
      for (const p of opts) {
        const o = document.createElement("option");
        o.value = p.value;
        o.textContent = p.label;
        personaSelect.appendChild(o);
      }
      personaSelect.value = opts.some((p) => p.value === prevVal) ? prevVal : "home_narrator";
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

    // 4. Watched Home Devices multi-select checklist
    const selectable = Array.isArray(setup.selectable_entities) ? setup.selectable_entities : [];
    if (selectable.length > 0) {
      const devSet = document.createElement("fieldset");
      devSet.className = "setup-fieldset";
      const devLegend = document.createElement("legend");
      devLegend.className = "setup-legend";
      devLegend.textContent = `4. Watched Home Devices (${selectable.filter((s) => s.selected).length} selected)`;
      devSet.appendChild(devLegend);

      const devGrid = document.createElement("div");
      devGrid.className = "setup-device-checklist";
      selectable.forEach((item, idx) => {
        const row = document.createElement("label");
        row.className = "setup-device-item";
        const cbId = `hc-track-ent-${idx}`;
        row.setAttribute("for", cbId);
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.id = cbId;
        cb.name = "tracked_entity";
        cb.value = String(item.entity_id);
        cb.checked = Boolean(item.selected);
        cb.addEventListener("change", () => {
          const checkedCount = devGrid.querySelectorAll('input[name="tracked_entity"]:checked').length;
          devLegend.textContent = `4. Watched Home Devices (${checkedCount} selected)`;
        });
        const span = document.createElement("span");
        span.textContent = String(item.label || item.entity_id);
        row.append(cb, span);
        devGrid.appendChild(row);
      });
      devSet.appendChild(devGrid);
      bodyEl.appendChild(devSet);
    }

    // Inline form validation error box
    const errBox = document.createElement("div");
    errBox.className = "setup-status-msg";
    errBox.dataset.role = "setup-form-error";
    errBox.dataset.tone = "error";
    errBox.setAttribute("role", "alert");
    errBox.hidden = true;
    bodyEl.appendChild(errBox);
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
          "Pick an Assist or Local LLM Conversation Agent, or select Built-in Local Storyteller.";
      }
      this._haptic("warning");
      return;
    }

    const houseName = String(bodyEl.querySelector("#hc-house-name")?.value || "").trim();
    const persona = String(bodyEl.querySelector("#hc-persona-select")?.value || "home_narrator");
    const customPrompt = String(bodyEl.querySelector("#hc-custom-prompt")?.value || "").trim();
    const autoCast = Boolean(bodyEl.querySelector("#hc-auto-cast")?.checked);

    const payload = {
      house_name: houseName || "Home",
      operating_mode: selectedMode,
      conversation_agent_id: selectedMode === "full" ? chosenAgent : "",
      narrator_persona: persona,
      custom_persona_prompt: customPrompt,
      auto_cast_appliances: autoCast,
    };

    const entityBoxes = bodyEl.querySelectorAll('input[name="tracked_entity"]');
    if (entityBoxes.length > 0) {
      payload.tracked_entity_ids = Array.from(entityBoxes)
        .filter((cb) => cb.checked)
        .map((cb) => cb.value);
    }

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
      dlg.close();
      this._renderContent();
      this._showTransientBanner(
        selectedMode === "full"
          ? `Assist / LLM connected (${chosenAgent})!`
          : "Saved Built-in Local Storyteller & device settings!",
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
          height: 660px;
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
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          min-width: 0;
        }
        .hero-header {
          padding: 13px 52px 10px 14px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-surface);
          background: linear-gradient(
            135deg,
            color-mix(in srgb, var(--hc-primary) 10%, var(--hc-bg)) 0%,
            color-mix(in srgb, var(--hc-success) 5%, var(--hc-bg)) 100%
          );
          display: flex;
          flex-direction: column;
          gap: 8px;
          flex-shrink: 0;
        }
        .hero-header[hidden] {
          display: none !important;
        }
        .hero-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-width: 0;
          flex-wrap: wrap;
        }
        .hero-title-group {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }
        .level-crest {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--hc-primary);
          color: var(--hc-on-primary);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          border: none;
          flex-shrink: 0;
        }
        .level-crest ha-icon {
          --mdc-icon-size: 15px;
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
        .hero-pills {
          display: flex;
          align-items: center;
          gap: 6px;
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
        .meta-pill[data-tone="warn"],
        .mode-pill-btn[data-tone="warn"] {
          border-color: color-mix(in srgb, var(--hc-warn) 50%, var(--hc-border));
          color: var(--hc-warn);
        }
        .xp-track-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .xp-bar {
          flex: 1;
          height: 7px;
          border-radius: 999px;
          background: var(--hc-border);
          overflow: hidden;
        }
        .xp-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, var(--hc-primary), var(--hc-success));
          transition: width 0.25s ease;
        }
        .xp-caption {
          font-size: 11px;
          font-weight: 600;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
          flex-shrink: 0;
        }
        .toolbar-nav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 12px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-bg);
          flex-shrink: 0;
        }
        .nav-tabs {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          overflow-x: auto;
        }
        .tab-btn {
          position: relative;
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 34px;
          padding: 0 11px;
          border: none;
          border-radius: 8px 8px 0 0;
          background: transparent;
          color: var(--hc-muted);
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .tab-btn:hover {
          color: var(--hc-text);
          background: color-mix(in srgb, var(--hc-text) 5%, transparent);
        }
        .tab-btn[aria-selected="true"] {
          color: var(--hc-primary);
        }
        .tab-btn[aria-selected="true"]::after {
          content: "";
          position: absolute;
          inset: auto 4px 0;
          border-block-end: 3px solid var(--hc-primary);
        }
        .tab-count {
          font-size: 10.5px;
          padding: 1px 6px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--hc-primary) 14%, transparent);
          color: var(--hc-text);
          font-variant-numeric: tabular-nums;
        }
        .toolbar-actions {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          flex-shrink: 0;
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
        .icon-action-btn[data-spark-ready="true"] {
          color: var(--hc-primary);
        }
        .icon-action-btn[data-spark-ready="true"]::after {
          content: "";
          position: absolute;
          top: 6px;
          inset-inline-end: 6px;
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--hc-success);
        }
        .icon-action-btn.subtle {
          width: 28px;
          height: 28px;
        }
        .tab-btn:focus-visible,
        .icon-action-btn:focus-visible,
        .level-crest:focus-visible,
        .mode-pill-btn:focus-visible,
        .streak-chip:focus-visible,
        .quest-card:focus-visible,
        .device-mini-chip:focus-visible,
        .cast-chip:focus-visible,
        .settings-gear-btn:focus-visible,
        .drawer-close-btn:focus-visible {
          outline: 2px solid var(--hc-primary);
          outline-offset: 2px;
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
        .status-banner[hidden] {
          display: none !important;
        }
        .content-scroll {
          flex: 1;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          padding: 12px 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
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
        .section-caption-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 2px 2px 0;
        }
        .section-caption {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--hc-muted);
        }
        .section-hint {
          font-size: 11px;
          color: var(--hc-muted);
        }
        .streak-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(205px, 1fr));
          gap: 8px;
        }
        .streak-chip {
          appearance: none;
          text-align: start;
          font: inherit;
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 8px 10px;
          border-radius: 11px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          color: var(--hc-text);
          min-width: 0;
          cursor: pointer;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }
        .streak-chip:hover {
          border-color: color-mix(in srgb, var(--hc-primary) 45%, var(--hc-border));
        }
        .streak-top-row {
          display: flex;
          align-items: center;
          gap: 7px;
          width: 100%;
          min-width: 0;
        }
        .streak-icon {
          width: 26px;
          height: 26px;
          border-radius: 7px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--hc-success) 15%, var(--hc-bg));
          color: var(--hc-success);
          flex-shrink: 0;
        }
        .streak-icon ha-icon {
          --mdc-icon-size: 16px;
        }
        .streak-chip[data-broken="true"] .streak-icon {
          background: color-mix(in srgb, var(--hc-error) 14%, var(--hc-bg));
          color: var(--hc-error);
        }
        .streak-title {
          flex: 1;
          min-width: 0;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .streak-meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          width: 100%;
          min-width: 0;
        }
        .streak-days {
          font-size: 10.5px;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .streak-status-pill {
          font-size: 10px;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 999px;
          background: var(--hc-bg);
          border: 1px solid var(--hc-border);
          color: var(--hc-muted);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .streak-status-pill[data-tone="success"] {
          color: var(--hc-success);
          border-color: color-mix(in srgb, var(--hc-success) 40%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-success) 10%, var(--hc-bg));
        }
        .streak-status-pill[data-tone="active"] {
          color: var(--hc-primary);
          border-color: color-mix(in srgb, var(--hc-primary) 40%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-primary) 10%, var(--hc-bg));
        }
        .streak-status-pill[data-tone="error"] {
          color: var(--hc-error);
          border-color: color-mix(in srgb, var(--hc-error) 40%, var(--hc-border));
          background: color-mix(in srgb, var(--hc-error) 10%, var(--hc-bg));
        }
        .streak-how {
          font-size: 11px;
          line-height: 1.32;
          color: var(--hc-muted);
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .quest-card,
        .unlock-card,
        .almanac-card {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 11px 12px;
          border-radius: 11px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
        }
        .quest-card {
          cursor: pointer;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }
        .quest-card:hover {
          border-color: color-mix(in srgb, var(--hc-primary) 48%, var(--hc-border));
        }
        .unlock-card {
          background: color-mix(in srgb, var(--hc-success) 8%, var(--hc-surface));
          border-color: color-mix(in srgb, var(--hc-success) 34%, var(--hc-border));
        }
        .quest-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .quest-title-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .quest-title-wrap ha-icon {
          --mdc-icon-size: 16px;
          color: var(--hc-primary);
        }
        .unlock-card .quest-title-wrap ha-icon {
          color: var(--hc-success);
        }
        .quest-title {
          font-size: 13px;
          font-weight: 700;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .quest-badges {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
        }
        .xp-pill,
        .rarity-pill {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }
        .xp-pill {
          background: color-mix(in srgb, var(--hc-primary) 15%, var(--hc-bg));
          color: var(--hc-primary);
        }
        .rarity-pill {
          background: var(--hc-bg);
          border: 1px solid var(--hc-border);
          color: var(--hc-muted);
        }
        .rarity-pill[data-rarity="rare"],
        .rarity-pill[data-rarity="epic"],
        .rarity-pill[data-rarity="legendary"] {
          border-color: color-mix(in srgb, var(--hc-warn) 50%, var(--hc-border));
          color: var(--hc-warn);
        }
        .quest-flavor {
          font-size: 11.5px;
          line-height: 1.38;
          color: var(--hc-muted);
        }
        .quest-how-box {
          display: flex;
          align-items: flex-start;
          gap: 7px;
          padding: 7px 9px;
          border-radius: 8px;
          background: var(--hc-bg);
          border: 1px solid var(--hc-border);
          font-size: 12px;
          line-height: 1.38;
          color: var(--hc-text);
        }
        .quest-how-box ha-icon {
          --mdc-icon-size: 15px;
          color: var(--hc-success);
          margin-top: 1px;
        }
        .quest-devices-row {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }
        .device-mini-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-bg);
          color: var(--hc-text);
          font: inherit;
          font-size: 11px;
          cursor: pointer;
        }
        .device-mini-chip:hover {
          border-color: var(--hc-primary);
          color: var(--hc-primary);
        }
        .device-mini-chip ha-icon {
          --mdc-icon-size: 12px;
          color: var(--hc-muted);
        }
        .device-mini-state {
          color: var(--hc-muted);
          font-size: 10.5px;
        }
        .quest-progress-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .quest-progress-bar {
          flex: 1;
          height: 6px;
          border-radius: 999px;
          background: var(--hc-border);
          overflow: hidden;
        }
        .quest-progress-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--hc-success);
          transition: width 0.2s ease;
        }
        .quest-progress-label {
          font-size: 11px;
          font-weight: 600;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
          flex-shrink: 0;
        }
        .cast-strip {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          padding-bottom: 2px;
        }
        .cast-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px 4px 6px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          color: var(--hc-text);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
        }
        .cast-chip:hover {
          border-color: var(--avatar-accent, var(--hc-primary));
        }
        .cast-chip-dot {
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
        .cast-chip-role {
          color: var(--hc-muted);
          font-weight: 500;
        }
        .chat-row {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 9px 11px;
          border-radius: 11px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
        }
        .chat-row[data-sender="chronicle"] {
          background: color-mix(in srgb, var(--hc-primary) 7%, var(--hc-surface));
        }
        .chat-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--avatar-accent, var(--hc-primary)) 16%, var(--hc-bg));
          border: 1.5px solid var(--avatar-accent, var(--hc-primary));
          color: var(--avatar-accent, var(--hc-primary));
          font-size: 15px;
          flex-shrink: 0;
        }
        .chat-body {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .chat-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .chat-sender {
          font-size: 12px;
          font-weight: 700;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .chat-time {
          font-size: 10.5px;
          color: var(--hc-muted);
          flex-shrink: 0;
        }
        .chat-text {
          font-size: 12.5px;
          line-height: 1.42;
          color: var(--hc-text);
          word-break: break-word;
        }
        .empty-note {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px dashed var(--hc-border);
          color: var(--hc-muted);
          font-size: 12px;
        }
        .empty-note-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        /* -------------------- Live Settings Drawer ----------------------- */
        .settings-gear-btn {
          position: absolute;
          top: 12px;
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
          width: min(540px, calc(100vw - 32px));
          max-width: min(540px, calc(100vw - 32px));
          max-height: min(86vh, calc(100dvh - 32px));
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
        .ha-modal-menu-item:focus-visible,
        .inspector-cta-btn:focus-visible,
        .device-state-chip:focus-visible,
        .setup-secondary-btn:focus-visible {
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
        .ha-modal-menu {
          position: absolute;
          top: calc(100% + 4px);
          inset-inline-end: 0;
          z-index: 20;
          min-width: 190px;
          padding: 4px 0;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          box-shadow: var(--ha-card-box-shadow, 0 8px 24px rgba(0, 0, 0, 0.22));
        }
        .ha-modal-menu[hidden],
        .ha-modal-menu-item[hidden],
        .ha-modal-menu-divider[hidden] {
          display: none !important;
        }
        .ha-modal-menu-divider {
          height: 1px;
          margin: 4px 0;
          background: var(--divider-color, rgba(0, 0, 0, 0.12));
        }
        .ha-modal-menu-item {
          appearance: none;
          width: 100%;
          padding: 9px 14px;
          border: none;
          background: transparent;
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 13.5px;
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          text-align: start;
        }
        .ha-modal-menu-item ha-icon {
          --mdc-icon-size: 18px;
          color: var(--secondary-text-color, #727272);
        }
        .ha-modal-menu-item:hover {
          background: var(--secondary-background-color, rgba(0, 0, 0, 0.05));
        }
        .ha-modal-menu-item[data-destructive="true"],
        .ha-modal-menu-item[data-destructive="true"] ha-icon {
          color: var(--error-color, #db4437);
        }

        /* ---------------- Inspector & Setup Modal Body Controls ---------- */
        .inspector-meta-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .inspector-flavor {
          margin: 0;
          font-size: 13px;
          line-height: 1.45;
          color: var(--secondary-text-color, #727272);
        }
        .inspector-section {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px;
          border-radius: 11px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--secondary-background-color, #f5f5f5);
        }
        .inspector-heading {
          margin: 0;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
        }
        .inspector-steps {
          margin: 0;
          padding-inline-start: 18px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          font-size: 12.5px;
          line-height: 1.42;
          color: var(--primary-text-color, #212121);
        }
        .inspector-callout {
          padding: 10px 12px;
          border-radius: 9px;
          border: 1px dashed var(--divider-color, rgba(0, 0, 0, 0.18));
          font-size: 12px;
          line-height: 1.4;
          color: var(--secondary-text-color, #727272);
        }
        .inspector-cta-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 10px 14px;
          border: none;
          border-radius: 10px;
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }
        .device-chip-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .device-state-chip {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          border-radius: 9px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 12px;
          cursor: pointer;
        }
        .device-state-chip:hover {
          border-color: var(--primary-color, #03a9f4);
        }
        .device-chip-name {
          font-weight: 600;
        }
        .device-chip-val {
          padding: 1px 6px;
          border-radius: 999px;
          background: var(--secondary-background-color, #f5f5f5);
          color: var(--secondary-text-color, #727272);
          font-size: 11px;
        }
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
        .setup-fieldset[data-inactive="true"] {
          opacity: 0.72;
        }
        .setup-legend {
          padding: 0 6px;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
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
        .setup-guide-steps {
          padding: 9px 11px;
          border-radius: 9px;
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .setup-guide-title {
          font-size: 12px;
          font-weight: 700;
          color: var(--primary-text-color, #212121);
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
          padding: 7px 12px;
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
        .setup-checkbox-row input[type="checkbox"],
        .setup-device-item input[type="checkbox"] {
          width: 16px;
          height: 16px;
          accent-color: var(--primary-color, #03a9f4);
          flex-shrink: 0;
        }
        .setup-device-checklist {
          max-height: 165px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 8px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--card-background-color, var(--ha-card-background, #ffffff));
        }
        .setup-device-item {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: var(--primary-text-color, #212121);
          cursor: pointer;
        }
      </style>
      <ha-card>
        <div class="viewport" data-role="viewport">
          <div class="picker-preview" data-role="picker-preview" aria-hidden="true">
            <svg viewBox="0 0 400 180" preserveAspectRatio="none">
              <rect x="24" y="24" width="352" height="44" rx="10" fill="currentColor" opacity="0.10"/>
              <rect x="24" y="80" width="168" height="52" rx="10" fill="currentColor" opacity="0.14"/>
              <rect x="208" y="80" width="168" height="52" rx="10" fill="currentColor" opacity="0.09"/>
              <circle cx="50" cy="46" r="11" fill="currentColor" opacity="0.45"/>
              <rect x="72" y="41" width="190" height="10" rx="5" fill="currentColor" opacity="0.35"/>
            </svg>
            <div class="picker-badge" data-role="picker-title"></div>
          </div>

          <div class="card-shell" data-role="card-shell">
            <header class="hero-header" data-role="hero-header"></header>
            <div class="toolbar-nav" data-role="toolbar-nav"></div>
            <div class="status-banner" data-role="status-banner" role="status" aria-live="polite" hidden></div>
            <main class="content-scroll" data-role="content-scroll"></main>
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
          data-role="detail-modal"
          data-modal-kind="view"
          closedby="any"
          aria-labelledby="detail-modal-title"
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
              <h1 class="ha-modal-title" id="detail-modal-title" data-role="detail-modal-title"></h1>
              <div class="ha-modal-actions">
                <button
                  type="button"
                  class="ha-modal-icon-btn"
                  data-modal-action="overflow"
                  data-haptic="light"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  aria-label="More actions"
                  title="More actions"
                >
                  <ha-icon icon="mdi:dots-horizontal" aria-hidden="true"></ha-icon>
                </button>
                <div class="ha-modal-menu" data-role="modal-overflow-menu" role="menu" hidden>
                  <button
                    type="button"
                    class="ha-modal-menu-item"
                    role="menuitem"
                    data-menu-action="shuffle"
                  >
                    <ha-icon icon="mdi:dice-multiple-outline" aria-hidden="true"></ha-icon>
                    <span>Shuffle Spark Quests</span>
                  </button>
                  <div class="ha-modal-menu-divider" data-role="delete-menu-divider" role="separator"></div>
                  <button
                    type="button"
                    class="ha-modal-menu-item"
                    role="menuitem"
                    data-menu-action="delete"
                    data-destructive="true"
                    data-haptic="heavy"
                  >
                    <ha-icon icon="mdi:delete-outline" aria-hidden="true"></ha-icon>
                    <span>Dismiss AI Quest</span>
                  </button>
                </div>
              </div>
            </header>
            <div class="ha-modal-body" data-role="detail-modal-body"></div>
          </div>
        </dialog>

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
              <h1 class="ha-modal-title" id="setup-modal-title">AI &amp; Household Setup</h1>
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
    const detailModalEl = this.shadowRoot.querySelector('[data-role="detail-modal"]');
    const markPointerDown = () => {
      this._pointerInteracting = true;
    };
    cardShell?.addEventListener("pointerdown", markPointerDown, { passive: true });
    detailModalEl?.addEventListener("pointerdown", markPointerDown, { passive: true });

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

    this.shadowRoot.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && this._drawerOpen) {
        ev.stopPropagation();
        this._toggleDrawer(false);
      }
    });

    this._bindModalEvents();
    this._domBuilt = true;
  }

  _bindModalEvents() {
    const detailDlg = this.shadowRoot.querySelector('[data-role="detail-modal"]');
    const setupDlg = this.shadowRoot.querySelector('[data-role="setup-modal"]');
    const setupForm = this.shadowRoot.querySelector('[data-role="setup-form"]');
    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

    if (detailDlg) {
      const closeBtn = detailDlg.querySelector('[data-modal-action="close"]');
      const overflowBtn = detailDlg.querySelector('[data-modal-action="overflow"]');
      const menu = detailDlg.querySelector('[data-role="modal-overflow-menu"]');
      const shuffleItem = detailDlg.querySelector('[data-menu-action="shuffle"]');
      const deleteItem = detailDlg.querySelector('[data-menu-action="delete"]');

      closeBtn?.addEventListener("click", () => {
        this._closeOverflowMenu(detailDlg);
        detailDlg.close();
      });

      overflowBtn?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (!menu) return;
        const willOpen = menu.hidden;
        menu.hidden = !willOpen;
        overflowBtn.setAttribute("aria-expanded", String(willOpen));
      });

      shuffleItem?.addEventListener("click", async () => {
        this._closeOverflowMenu(detailDlg);
        detailDlg.close();
        await this._handleShuffleQuests();
      });

      deleteItem?.addEventListener("click", async () => {
        const qid = this._inspectedItem?.kind === "quest" ? this._inspectedItem.id : "";
        this._closeOverflowMenu(detailDlg);
        detailDlg.close();
        if (qid) {
          await this._invokeBackendAction("dismiss_quest", { quest_id: qid });
        }
      });

      detailDlg.addEventListener("click", (ev) => {
        if (!supportsClosedBy && isClickOutsideDialogBox(ev, detailDlg)) {
          this._closeOverflowMenu(detailDlg);
          detailDlg.close();
          return;
        }
        if (menu && !menu.hidden && !menu.contains(ev.target) && !overflowBtn?.contains(ev.target)) {
          this._closeOverflowMenu(detailDlg);
        }
      });

      detailDlg.addEventListener("cancel", (ev) => {
        if (menu && !menu.hidden) {
          ev.preventDefault();
          this._closeOverflowMenu(detailDlg);
        }
      });
    }

    if (setupDlg) {
      const closeBtn = setupDlg.querySelector('[data-modal-action="close"]');
      closeBtn?.addEventListener("click", () => {
        setupDlg.close();
      });
    }

    if (setupForm) {
      setupForm.addEventListener("submit", (ev) => {
        this._handleSetupFormSubmit(ev);
      });
    }
  }

  async _handleShuffleQuests() {
    const state = this._resolveEffectiveState();
    const house = state.house || {};
    const res = await this._invokeBackendAction("reroll_quests", {}, "reroll_quests");
    if (res) {
      const modeUsed = res.meta?.mode || house.operating_mode || "lite";
      this._showTransientBanner(
        modeUsed === "full"
          ? "Assist / LLM crafted fresh household quests!"
          : "Shuffled fresh device-matched Spark Quests!",
        "success"
      );
    }
  }

  async _handleSparkPulse() {
    const res = await this._invokeBackendAction("spark_pulse", {}, "spark_pulse");
    if (res) {
      const xp = Number(res.meta?.xp_awarded) || 0;
      const outcome = String(res.meta?.outcome || "");
      if (outcome === "quest_unlocked") {
        this._showTransientBanner(
          `Unlocked "${String(res.meta?.title || "First Spark Check-In")}" (+${xp || 75} XP)!`,
          "success"
        );
      } else if (xp > 0) {
        this._showTransientBanner(
          `Daily Spark Pulse logged in House Chat (+${xp} XP)!`,
          "success"
        );
      } else {
        this._showTransientBanner("Live Spark Pulse check-in posted to House Chat!", "info");
      }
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
    const streaksMap = state.streaks || {};
    const activeQuests = Array.isArray(state.quests?.active) ? state.quests.active : [];
    const unlockedQuests = Array.isArray(state.quests?.unlocked) ? state.quests.unlocked : [];
    const rawChat = Array.isArray(state.group_chat) ? state.group_chat : [];
    const hideRoasts = Boolean(this._config.hide_roasts);
    const maxChat = Math.max(5, Math.min(50, Number(this._config.max_chat_messages) || 20));
    const visibleChat = rawChat
      .filter((m) => m && !m.dismissed && (!hideRoasts || !m.is_roast))
      .slice(-maxChat);
    const almanacToday = Array.isArray(state.almanac_today) ? state.almanac_today : [];
    const isAdmin = this._isCurrentUserAdmin();

    // Refresh open detail modal live (never clobber open setup form inputs)
    const detailDlg = this.shadowRoot.querySelector('[data-role="detail-modal"]');
    if (detailDlg && detailDlg.open && this._inspectedItem) {
      this._populateInspectorModal();
    }

    // 1. Render Header Hero Bar
    const headerEl = this.shadowRoot.querySelector('[data-role="hero-header"]');
    if (headerEl) {
      headerEl.hidden = !this._config.show_header;
      headerEl.replaceChildren();

      if (this._config.show_header) {
        const topRow = document.createElement("div");
        topRow.className = "hero-top";

        const titleGroup = document.createElement("div");
        titleGroup.className = "hero-title-group";

        const levelBtn = document.createElement("button");
        levelBtn.type = "button";
        levelBtn.className = "level-crest";
        levelBtn.dataset.haptic = "light";
        levelBtn.dataset.focusKey = "hero-level";
        const lvlNum = Number(house.level) || 1;
        levelBtn.title = `House Level ${lvlNum} — Inspect Sensor`;
        levelBtn.setAttribute("aria-label", `House Level ${lvlNum}`);
        levelBtn.addEventListener("click", () => {
          dispatchHaMoreInfo(this, `sensor.${DOMAIN}_house_level`);
        });
        const lvlLabel = document.createElement("span");
        lvlLabel.textContent = `Lv. ${lvlNum}`;
        levelBtn.append(createIcon("mdi:shield-crown-outline"), lvlLabel);

        const titlesWrap = document.createElement("div");
        titlesWrap.className = "hero-titles";

        const mainTitle = document.createElement("div");
        mainTitle.className = "card-main-title";
        mainTitle.textContent = String(this._config.title || house.name || CARD_TITLE);

        const subtitle = document.createElement("div");
        subtitle.className = "house-subtitle";
        const houseTitleStr = String(house.title || "Humble Hearth");
        const houseNameStr = String(house.name || "Home");
        subtitle.textContent = `${houseNameStr} · ${houseTitleStr}`;

        titlesWrap.append(mainTitle, subtitle);
        titleGroup.append(levelBtn, titlesWrap);

        const pillsWrap = document.createElement("div");
        pillsWrap.className = "hero-pills";

        if (this._config.show_budget_badge) {
          const personaId = String(house.narrator_persona || "home_narrator");
          const personaPill = document.createElement("span");
          personaPill.className = "meta-pill";
          personaPill.title = `Narrator Voice: ${PERSONA_DISPLAY[personaId] || personaId}`;
          const personaSpan = document.createElement("span");
          personaSpan.textContent = PERSONA_DISPLAY[personaId] || personaId;
          personaPill.append(
            createIcon(
              house.operating_mode === "full"
                ? "mdi:robot-happy-outline"
                : "mdi:book-open-page-variant-outline"
            ),
            personaSpan
          );
          pillsWrap.appendChild(personaPill);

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
            const cap = Number(budget.daily_cap ?? 20);
            if (budget.in_priority_reserve) {
              modeEl.dataset.tone = "warn";
            }
            const labelStr = isAdmin
              ? `Assist AI (${rem}/${cap}) — Configure`
              : `Assist AI (${rem}/${cap})`;
            modeEl.title = labelStr;
            if (isAdmin) modeEl.setAttribute("aria-label", labelStr);
            const bSpan = document.createElement("span");
            bSpan.textContent = `AI · ${rem}/${cap}`;
            modeEl.append(createIcon("mdi:lightning-bolt-outline"), bSpan);
          } else {
            const labelStr = isAdmin
              ? "Built-in Local Mode — Tap to Connect Ollama or Assist LLM"
              : "Built-in Local Storyteller";
            modeEl.title = labelStr;
            if (isAdmin) modeEl.setAttribute("aria-label", labelStr);
            const bSpan = document.createElement("span");
            bSpan.textContent = "Local";
            modeEl.append(
              createIcon(isAdmin ? "mdi:tune-variant" : "mdi:shield-check-outline"),
              bSpan
            );
          }
          pillsWrap.appendChild(modeEl);
        }

        topRow.append(titleGroup, pillsWrap);

        const xp = Math.max(0, Number(house.xp) || 0);
        const xpToNext = Math.max(1, Number(house.xp_to_next_level) || 250);
        const xpPct = Math.min(100, Math.max(4, Math.round((xp / (xp + xpToNext)) * 100)));

        const xpRow = document.createElement("div");
        xpRow.className = "xp-track-row";

        const xpBar = document.createElement("div");
        xpBar.className = "xp-bar";
        const xpFill = document.createElement("div");
        xpFill.className = "xp-fill";
        xpFill.style.width = `${xpPct}%`;
        xpBar.appendChild(xpFill);

        const xpCaption = document.createElement("span");
        xpCaption.className = "xp-caption";
        xpCaption.textContent = `${xp} XP · ${xpToNext} to Lv. ${lvlNum + 1}`;

        xpRow.append(xpBar, xpCaption);
        headerEl.append(topRow, xpRow);
      }
    }

    // 2. Render MDI-First Tablist & Action Toolbar
    const navEl = this.shadowRoot.querySelector('[data-role="toolbar-nav"]');
    if (navEl) {
      navEl.replaceChildren();

      const tabsWrap = document.createElement("div");
      tabsWrap.className = "nav-tabs";
      tabsWrap.setAttribute("role", "tablist");
      tabsWrap.setAttribute("aria-label", "HomeChronicle Sections");

      const tabSpecs = [
        {
          id: "chronicle",
          icon: "mdi:shield-sword-outline",
          label: "Quests & Streaks",
          count: activeQuests.length,
        },
        {
          id: "chat",
          icon: "mdi:forum-outline",
          label: "House Chat & Appliance Cast",
          count: visibleChat.length,
        },
        {
          id: "almanac",
          icon: "mdi:book-open-page-variant-outline",
          label: "Almanac & Unlocked Trophies",
          count: unlockedQuests.length,
        },
      ];

      tabSpecs.forEach((spec, idx) => {
        const isSelected = this._activeTab === spec.id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab-btn";
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(isSelected));
        btn.tabIndex = isSelected ? 0 : -1;
        btn.dataset.tab = spec.id;
        btn.dataset.focusKey = `tab:${spec.id}`;
        btn.dataset.haptic = "light";
        btn.title = spec.label;
        btn.setAttribute("aria-label", `${spec.label} (${spec.count})`);
        btn.addEventListener("click", () => {
          this._userSelectedTab = true;
          this._activeTab = spec.id;
          this._renderContent();
        });
        btn.addEventListener("keydown", (ev) => {
          if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
          ev.preventDefault();
          const dir = ev.key === "ArrowRight" ? 1 : -1;
          const nextIdx = (idx + dir + tabSpecs.length) % tabSpecs.length;
          this._userSelectedTab = true;
          this._activeTab = tabSpecs[nextIdx].id;
          this._renderContent();
          const nextBtn = this.shadowRoot?.querySelector(
            `[data-tab="${tabSpecs[nextIdx].id}"]`
          );
          nextBtn?.focus();
        });
        const countBadge = document.createElement("span");
        countBadge.className = "tab-count";
        countBadge.textContent = String(spec.count);
        btn.append(createIcon(spec.icon), countBadge);
        tabsWrap.appendChild(btn);
      });

      const actionsWrap = document.createElement("div");
      actionsWrap.className = "toolbar-actions";

      // Spark Pulse button (instant starter XP or daily check-in)
      const pulseBtn = document.createElement("button");
      pulseBtn.type = "button";
      pulseBtn.className = "icon-action-btn";
      pulseBtn.dataset.focusKey = "toolbar:pulse";
      pulseBtn.dataset.sparkReady = String(Boolean(house.spark_pulse_ready));
      pulseBtn.title = house.spark_pulse_ready
        ? "Spark Pulse Check-In (Claim XP & Log Live Device Pulse)"
        : "Spark Pulse Check-In (Log Live Device Pulse)";
      pulseBtn.setAttribute("aria-label", "Trigger Spark Pulse Check-In");
      pulseBtn.appendChild(createIcon("mdi:auto-fix"));
      pulseBtn.addEventListener("click", () => {
        this._handleSparkPulse();
      });

      // Shuffle Quests button (works in BOTH Local Mode and Assist/LLM Mode!)
      const rerollBtn = document.createElement("button");
      rerollBtn.type = "button";
      rerollBtn.className = "icon-action-btn";
      rerollBtn.dataset.focusKey = "toolbar:reroll";
      rerollBtn.title =
        house.operating_mode === "full"
          ? "Generate or Shuffle Quests (Assist / LLM)"
          : "Shuffle Device-Matched Spark Quests";
      rerollBtn.setAttribute("aria-label", "Shuffle Spark Quests");
      rerollBtn.appendChild(createIcon("mdi:dice-multiple-outline"));
      rerollBtn.addEventListener("click", () => {
        this._handleShuffleQuests();
      });

      const recapBtn = document.createElement("button");
      recapBtn.type = "button";
      recapBtn.className = "icon-action-btn";
      recapBtn.dataset.focusKey = "toolbar:recap";
      recapBtn.title = "Generate Household Recap";
      recapBtn.setAttribute("aria-label", "Generate Household Recap");
      recapBtn.appendChild(createIcon("mdi:script-text-play-outline"));
      recapBtn.addEventListener("click", () => {
        this._invokeBackendAction("trigger_weekly_recap", {}, "trigger_weekly_recap");
      });

      actionsWrap.append(pulseBtn, rerollBtn, recapBtn);

      if (isAdmin) {
        const setupBtn = document.createElement("button");
        setupBtn.type = "button";
        setupBtn.className = "icon-action-btn";
        setupBtn.dataset.haptic = "light";
        setupBtn.dataset.focusKey = "toolbar:setup";
        setupBtn.title = "AI, Assist LLM & Household Setup";
        setupBtn.setAttribute("aria-label", "Open AI and Household Setup");
        setupBtn.appendChild(createIcon("mdi:tune-variant"));
        setupBtn.addEventListener("click", () => {
          this._openSetupModal();
        });
        actionsWrap.appendChild(setupBtn);
      }

      navEl.append(tabsWrap, actionsWrap);
    }

    // 3. Status Banner
    const bannerEl = this.shadowRoot.querySelector('[data-role="status-banner"]');
    if (bannerEl) {
      bannerEl.hidden = !this._statusBannerText;
      bannerEl.dataset.tone = this._statusBannerTone || "info";
      bannerEl.textContent = this._statusBannerText;
    }

    // 4. Main Tab Content
    const contentEl = this.shadowRoot.querySelector('[data-role="content-scroll"]');
    if (!contentEl) return;
    contentEl.setAttribute("role", "tabpanel");
    contentEl.replaceChildren();

    // Optional guided Quick-Start & AI Setup banner for HA Admins in Lite Mode
    const bannerDismissed =
      this._localBannerDismissed || Boolean(setup.setup_banner_dismissed);
    if (
      isAdmin &&
      this._config.show_setup_banner !== false &&
      !bannerDismissed &&
      house.operating_mode !== "full"
    ) {
      contentEl.appendChild(this._buildOnboardingCallout(house));
    }

    if (this._activeTab === "chronicle") {
      this._renderChronicleTab(contentEl, streaksMap, activeQuests, unlockedQuests);
    } else if (this._activeTab === "chat") {
      this._renderChatTab(contentEl, house, setup, visibleChat);
    } else {
      this._renderAlmanacTab(contentEl, almanacToday, unlockedQuests, state.weekly_recap);
    }

    this._lastRenderedStateSig = this._computeVisibleRenderSignature(state);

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

  _buildOnboardingCallout(house) {
    const box = document.createElement("div");
    box.className = "onboarding-callout";

    const copy = document.createElement("div");
    copy.className = "onboarding-copy";
    const span = document.createElement("span");
    const devCount = Number(house.tracked_count) || 0;
    span.textContent =
      devCount > 0
        ? `Watching ${devCount} device(s) locally — tap any quest to inspect, spark wand for XP, or tune to connect Ollama / Assist.`
        : "Tap the spark wand for +75 XP, or tap tune to pick home devices & optionally connect Ollama or Home Assistant Assist.";
    copy.append(createIcon("mdi:creation-outline"), span);

    const actions = document.createElement("div");
    actions.className = "onboarding-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "icon-action-btn subtle";
    openBtn.dataset.haptic = "light";
    openBtn.dataset.focusKey = "onboarding:setup";
    openBtn.title = "Open AI & Household Setup";
    openBtn.setAttribute("aria-label", "Open AI and Household Setup");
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

  _renderChronicleTab(container, streaksMap, activeQuests, unlockedQuests) {
    if (this._config.show_streaks) {
      const streakEntries = Object.values(streaksMap).filter(
        (item) => item && typeof item === "object"
      );
      if (streakEntries.length > 0) {
        const hdr = document.createElement("div");
        hdr.className = "section-caption-row";
        const cap = document.createElement("span");
        cap.className = "section-caption";
        cap.textContent = "Daily Household Streaks";
        const hint = document.createElement("span");
        hint.className = "section-hint";
        hint.textContent = "Tap any streak for device checklist";
        hdr.append(cap, hint);
        container.appendChild(hdr);

        const grid = document.createElement("div");
        grid.className = "streak-grid";

        for (const streak of streakEntries) {
          const sid = String(streak.id || "");
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "streak-chip";
          chip.dataset.haptic = "light";
          chip.dataset.focusKey = `streak:${sid}`;
          const isBroken = Boolean(streak.violated_today);
          chip.dataset.broken = String(isBroken);
          chip.title = "Tap to view completion requirements & watched devices";
          chip.setAttribute(
            "aria-label",
            `${String(streak.title || "Streak")}: ${Number(streak.current) || 0} day streak. ${String(
              streak.how_to_complete || streak.description || ""
            )}`
          );
          chip.addEventListener("click", () => {
            this._openInspectorModal("streak", sid);
          });

          const topRow = document.createElement("div");
          topRow.className = "streak-top-row";

          const iconWrap = document.createElement("div");
          iconWrap.className = "streak-icon";
          iconWrap.appendChild(
            createIcon(
              streak.type === "avoidance" ? "mdi:shield-check-outline" : "mdi:fire"
            )
          );

          const sTitle = document.createElement("div");
          sTitle.className = "streak-title";
          sTitle.textContent = String(streak.title || sid || "Streak");

          topRow.append(iconWrap, sTitle);

          const metaRow = document.createElement("div");
          metaRow.className = "streak-meta-row";

          const sDays = document.createElement("span");
          sDays.className = "streak-days";
          const cur = Number(streak.current) || 0;
          const best = Number(streak.best) || 0;
          sDays.textContent = `${cur}d · Best ${best}d`;

          const statusPill = document.createElement("span");
          statusPill.className = "streak-status-pill";
          statusPill.dataset.tone = String(
            streak.status_tone ||
              (isBroken ? "error" : streak.completed_today ? "success" : "idle")
          );
          statusPill.textContent = String(
            streak.status_label ||
              (isBroken
                ? "Broken Today"
                : streak.type === "avoidance"
                  ? "Safe Today"
                  : streak.completed_today
                    ? "Done Today"
                    : "Pending")
          );

          metaRow.append(sDays, statusPill);

          const howLine = document.createElement("div");
          howLine.className = "streak-how";
          howLine.textContent = String(
            (isBroken && streak.last_broken_reason) ||
              streak.how_to_complete ||
              streak.description ||
              ""
          );

          chip.append(topRow, metaRow, howLine);
          grid.appendChild(chip);
        }
        container.appendChild(grid);
      }
    }

    if (unlockedQuests.length > 0) {
      const latest = unlockedQuests[unlockedQuests.length - 1];
      container.appendChild(this._buildUnlockCard(latest, true));
    }

    const qHdr = document.createElement("div");
    qHdr.className = "section-caption-row";
    const qCap = document.createElement("span");
    qCap.className = "section-caption";
    qCap.textContent = "Active Spark Quests";
    const qHint = document.createElement("span");
    qHint.className = "section-hint";
    qHint.textContent = "Tap any quest to inspect live progress";
    qHdr.append(qCap, qHint);
    container.appendChild(qHdr);

    if (activeQuests.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const txt = document.createElement("span");
      txt.textContent = "All active Spark Quests are complete! Tap the dice icon above to deal a fresh set.";
      left.append(createIcon("mdi:check-decagram-outline"), txt);
      empty.appendChild(left);
      container.appendChild(empty);
      return;
    }

    for (const quest of activeQuests) {
      const qid = String(quest.id || "");
      const qCard = document.createElement("div");
      qCard.className = "quest-card";
      qCard.tabIndex = 0;
      qCard.setAttribute("role", "button");
      qCard.dataset.haptic = "light";
      qCard.dataset.focusKey = `quest:${qid}`;
      qCard.setAttribute(
        "aria-label",
        `Inspect quest ${String(quest.title || "Spark Quest")}: ${String(
          quest.how_to_complete || quest.flavor || ""
        )}`
      );
      qCard.addEventListener("click", () => {
        this._openInspectorModal("quest", qid);
      });
      qCard.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          this._openInspectorModal("quest", qid);
        } else if (ev.key === " ") {
          ev.preventDefault();
        }
      });
      qCard.addEventListener("keyup", (ev) => {
        if (ev.key === " ") {
          ev.preventDefault();
          this._openInspectorModal("quest", qid);
        }
      });

      const top = document.createElement("div");
      top.className = "quest-top";

      const titleWrap = document.createElement("div");
      titleWrap.className = "quest-title-wrap";
      const qIcon =
        qid === "core_first_spark"
          ? "mdi:flash-outline"
          : quest.source === "llm"
            ? "mdi:auto-fix"
            : "mdi:compass-rose";
      titleWrap.appendChild(createIcon(qIcon));
      const qTitle = document.createElement("span");
      qTitle.className = "quest-title";
      qTitle.textContent = String(quest.title || "Spark Quest");
      titleWrap.appendChild(qTitle);

      const badges = document.createElement("div");
      badges.className = "quest-badges";

      const rarity = String(quest.rarity || "common").toLowerCase();
      const rarityPill = document.createElement("span");
      rarityPill.className = "rarity-pill";
      rarityPill.dataset.rarity = rarity;
      rarityPill.textContent = rarity;

      const xpPill = document.createElement("span");
      xpPill.className = "xp-pill";
      xpPill.textContent = `+${Number(quest.xp) || 100} XP`;

      badges.append(rarityPill, xpPill);

      if (quest.source === "llm" && qid) {
        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "icon-action-btn subtle";
        dismissBtn.dataset.haptic = "heavy";
        dismissBtn.dataset.focusKey = `quest-dismiss:${qid}`;
        dismissBtn.title = "Dismiss AI Quest";
        dismissBtn.setAttribute("aria-label", `Dismiss ${String(quest.title || "quest")}`);
        dismissBtn.appendChild(createIcon("mdi:close-circle-outline"));
        dismissBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._invokeBackendAction("dismiss_quest", { quest_id: qid });
        });
        badges.appendChild(dismissBtn);
      }

      top.append(titleWrap, badges);

      const howBox = document.createElement("div");
      howBox.className = "quest-how-box";
      const howTxt = document.createElement("span");
      howTxt.textContent = String(
        quest.how_to_complete || quest.flavor || "Complete the household device trigger."
      );
      howBox.append(createIcon("mdi:check-circle-outline"), howTxt);

      qCard.append(top);

      if (quest.flavor && quest.how_to_complete && quest.flavor !== quest.how_to_complete) {
        const flavor = document.createElement("div");
        flavor.className = "quest-flavor";
        flavor.textContent = String(quest.flavor);
        qCard.appendChild(flavor);
      }

      qCard.appendChild(howBox);

      const matched = Array.isArray(quest.matched_devices) ? quest.matched_devices : [];
      if (matched.length > 0) {
        const devRow = document.createElement("div");
        devRow.className = "quest-devices-row";
        for (const dev of matched.slice(0, 3)) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "device-mini-chip";
          chip.dataset.haptic = "light";
          chip.dataset.focusKey = `qdev:${qid}:${String(dev.entity_id)}`;
          chip.title = `Inspect ${String(dev.alias || dev.entity_id)}`;
          chip.setAttribute(
            "aria-label",
            `Inspect ${String(dev.alias || dev.entity_id)} (${String(dev.state || "unknown")})`
          );
          const nm = document.createElement("span");
          nm.textContent = String(dev.alias || dev.entity_id);
          const st = document.createElement("span");
          st.className = "device-mini-state";
          st.textContent = `· ${String(dev.state || "unknown")}`;
          chip.append(createIcon(dev.icon || "mdi:cube-outline"), nm, st);
          chip.addEventListener("click", (ev) => {
            ev.stopPropagation();
            dispatchHaMoreInfo(this, String(dev.entity_id));
          });
          devRow.appendChild(chip);
        }
        if (matched.length > 3) {
          const more = document.createElement("span");
          more.className = "section-hint";
          more.textContent = `+${matched.length - 3} more`;
          devRow.appendChild(more);
        }
        qCard.appendChild(devRow);
      }

      const curP = Math.max(0, Number(quest.progress?.current) || 0);
      const tgtP = Math.max(1, Number(quest.progress?.target) || 1);
      const pct = Number.isFinite(Number(quest.progress_pct))
        ? Math.min(100, Math.max(0, Number(quest.progress_pct)))
        : Math.min(100, Math.round((curP / tgtP) * 100));

      const progRow = document.createElement("div");
      progRow.className = "quest-progress-row";

      const progBar = document.createElement("div");
      progBar.className = "quest-progress-bar";
      const progFill = document.createElement("div");
      progFill.className = "quest-progress-fill";
      progFill.style.width = `${pct}%`;
      progBar.appendChild(progFill);

      const progLbl = document.createElement("span");
      progLbl.className = "quest-progress-label";
      progLbl.textContent = String(quest.progress_label || `${curP} / ${tgtP}`);

      progRow.append(progBar, progLbl);
      qCard.appendChild(progRow);
      container.appendChild(qCard);
    }
  }

  _buildUnlockCard(unlock, isLatestBanner = false) {
    const card = document.createElement("div");
    card.className = "unlock-card";

    const top = document.createElement("div");
    top.className = "quest-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "quest-title-wrap";
    titleWrap.appendChild(createIcon("mdi:trophy-award"));
    const titleSpan = document.createElement("span");
    titleSpan.className = "quest-title";
    titleSpan.textContent = isLatestBanner
      ? `Latest Trophy: ${String(unlock.title || "Achievement")}`
      : String(unlock.title || "Achievement");
    titleWrap.appendChild(titleSpan);

    const badges = document.createElement("div");
    badges.className = "quest-badges";
    const xpPill = document.createElement("span");
    xpPill.className = "xp-pill";
    xpPill.textContent = `+${Number(unlock.xp) || 100} XP`;
    badges.appendChild(xpPill);

    top.append(titleWrap, badges);

    const flavor = document.createElement("div");
    flavor.className = "quest-flavor";
    flavor.textContent = String(unlock.flavor_text || unlock.description || "");

    card.append(top, flavor);
    return card;
  }

  _renderChatTab(container, house, setup, visibleChat) {
    const castMembers = Array.isArray(setup?.cast_members) ? setup.cast_members : [];
    if (castMembers.length > 0) {
      const strip = document.createElement("div");
      strip.className = "cast-strip";
      for (const member of castMembers) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "cast-chip";
        chip.dataset.haptic = "light";
        chip.dataset.focusKey = `cast:${String(member.entity_id)}`;
        const accent = String(member.accent_color || "").trim();
        if (HEX_COLOR_RE.test(accent)) {
          chip.style.setProperty("--avatar-accent", accent);
        }
        chip.title = `${String(member.name)} · ${String(member.role || "Cast")} — Tap to inspect device`;
        chip.setAttribute("aria-label", `Inspect ${String(member.name)}`);
        const dot = document.createElement("span");
        dot.className = "cast-chip-dot";
        dot.appendChild(createIcon(member.avatar || "mdi:robot-happy-outline"));
        const nm = document.createElement("span");
        nm.textContent = String(member.name || member.entity_id);
        const role = document.createElement("span");
        role.className = "cast-chip-role";
        role.textContent = member.role ? `· ${String(member.role)}` : "";
        chip.append(dot, nm, role);
        chip.addEventListener("click", () => {
          dispatchHaMoreInfo(this, String(member.entity_id));
        });
        strip.appendChild(chip);
      }
      container.appendChild(strip);
    }

    if (house.operating_mode !== "full") {
      const modeNotice = document.createElement("div");
      modeNotice.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const span = document.createElement("span");
      span.textContent =
        "Local Appliance Quips active! Connect Ollama or an Assist LLM via the tune icon anytime for multi-appliance AI banter threads.";
      left.append(createIcon("mdi:sparkles"), span);
      modeNotice.appendChild(left);
      container.appendChild(modeNotice);
    }

    if (visibleChat.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const txt = document.createElement("span");
      txt.textContent =
        "House Chat is quiet — tap the spark wand above to log a live device pulse!";
      left.append(createIcon("mdi:chat-sleep-outline"), txt);
      empty.appendChild(left);
      container.appendChild(empty);
      return;
    }

    const reversed = [...visibleChat].reverse();
    for (const msg of reversed) {
      const row = document.createElement("div");
      row.className = "chat-row";
      row.dataset.sender = msg.sender_type === "entity" ? "entity" : "chronicle";

      const avatar = document.createElement("div");
      avatar.className = "chat-avatar";
      const accent = String(msg.accent_color || "").trim();
      if (HEX_COLOR_RE.test(accent)) {
        avatar.style.setProperty("--avatar-accent", accent);
      }
      const rawAvatar = String(msg.avatar || "mdi:book-open-page-variant-outline").trim();
      if (rawAvatar.startsWith("mdi:")) {
        avatar.appendChild(createIcon(rawAvatar));
      } else {
        avatar.textContent = rawAvatar.slice(0, 2);
      }

      const body = document.createElement("div");
      body.className = "chat-body";

      const meta = document.createElement("div");
      meta.className = "chat-meta";

      const sender = document.createElement("span");
      sender.className = "chat-sender";
      sender.textContent = String(msg.sender_name || "Home Narrator");

      const rightMeta = document.createElement("div");
      rightMeta.className = "quest-badges";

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
        dismissBtn.title = "Dismiss Message";
        dismissBtn.setAttribute(
          "aria-label",
          `Dismiss message from ${String(msg.sender_name || "Home Narrator")}`
        );
        dismissBtn.appendChild(createIcon("mdi:eye-off-outline"));
        dismissBtn.addEventListener("click", () => {
          this._invokeBackendAction("dismiss_chat_message", {
            message_id: String(msg.id),
          });
        });
        rightMeta.appendChild(dismissBtn);
      }

      meta.append(sender, rightMeta);

      const textEl = document.createElement("div");
      textEl.className = "chat-text";
      textEl.textContent = String(msg.message || "");

      body.append(meta, textEl);
      row.append(avatar, body);
      container.appendChild(row);
    }
  }

  _renderAlmanacTab(container, almanacToday, unlockedQuests, weeklyRecap) {
    if (weeklyRecap && typeof weeklyRecap === "object" && weeklyRecap.summary) {
      const recapCard = document.createElement("div");
      recapCard.className = "almanac-card";
      const top = document.createElement("div");
      top.className = "quest-title-wrap";
      top.appendChild(createIcon("mdi:script-text-outline"));
      const tSpan = document.createElement("span");
      tSpan.className = "quest-title";
      tSpan.textContent = "Household Weekly Recap";
      top.appendChild(tSpan);

      const summary = document.createElement("div");
      summary.className = "quest-flavor";
      summary.textContent = String(weeklyRecap.summary);
      recapCard.append(top, summary);
      container.appendChild(recapCard);
    }

    if (almanacToday.length > 0) {
      for (const snap of almanacToday) {
        const card = document.createElement("div");
        card.className = "almanac-card";

        const top = document.createElement("div");
        top.className = "quest-title-wrap";
        top.appendChild(createIcon("mdi:calendar-clock-outline"));
        const title = document.createElement("span");
        title.className = "quest-title";
        title.textContent = `On This Day · ${String(snap.year || "")}`;
        top.appendChild(title);

        const hl = snap.highlights || {};
        const summaryParts = [];
        if (hl.door_opens) summaryParts.push(`${hl.door_opens} doorway crossings`);
        if (hl.fridge_opens) summaryParts.push(`${hl.fridge_opens} fridge visits`);
        if (hl.climate_changes) summaryParts.push(`${hl.climate_changes} climate tweaks`);
        if (hl.peak_power_w) summaryParts.push(`${hl.peak_power_w} W peak power`);
        if (hl.notable_event) summaryParts.push(String(hl.notable_event));

        const body = document.createElement("div");
        body.className = "quest-flavor";
        body.textContent =
          summaryParts.join(" · ") || "Quiet day recorded in the household almanac.";

        card.append(top, body);
        container.appendChild(card);
      }
    } else {
      const note = document.createElement("div");
      note.className = "empty-note";
      const left = document.createElement("div");
      left.className = "empty-note-left";
      const txt = document.createElement("span");
      txt.textContent =
        "Midnight Almanac snapshots build automatically over time without relying on Recorder history.";
      left.append(createIcon("mdi:book-clock-outline"), txt);
      note.appendChild(left);
      container.appendChild(note);
    }

    const recentUnlocks = [...unlockedQuests].reverse();
    for (const unlock of recentUnlocks) {
      container.appendChild(this._buildUnlockCard(unlock, false));
    }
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

    if (!this._userSelectedTab) {
      const candidateTab = String(this._config.default_tab || "chronicle");
      if (["chronicle", "chat", "almanac"].includes(candidateTab)) {
        this._activeTab = candidateTab;
      }
    }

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
        ...deepClone(updated),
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
      config: deepClone(this._config),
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
      `%c ${"HomeChronicle"} %c v1.0.1 `,
      "background:#0ea5e9;color:#082f49;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
      "background:#1e293b;color:#f8fafc;font-weight:600;padding:2px 6px;border-radius:0 4px 4px 0;"
    );
  }
}
