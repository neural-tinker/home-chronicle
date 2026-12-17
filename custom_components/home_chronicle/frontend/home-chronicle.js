/*!
 * HomeChronicle (home-chronicle)
 * @version 1.0.0
 * @author neural-tinker
 * @license MIT
 * Copyright (c) 2026 neural-tinker
 * Bundled Lovelace card module for Home Assistant custom integration (HACS & HA Marketplace).
 */

const CARD_TAG = "home-chronicle";
const EDITOR_TAG = `${CARD_TAG}-editor`;
const CARD_TITLE = "HomeChronicle";
const CARD_VERSION = "1.0.0";
const CARD_DESCRIPTION =
  "Household RPG streaks, achievements, On This Day almanac, and Appliance Group Chat.";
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
  max_chat_messages: 20,
  height_mode: "auto",
  card_height: 520,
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
      { value: "chronicle", label: "Chronicle (Streaks & Active Quests)" },
      { value: "chat", label: "Appliance Group Chat" },
      { value: "almanac", label: "Almanac & Unlocked Achievements" },
    ],
  },
  {
    key: "hide_roasts",
    label: "Filter Roast Messages (Shared Dashboard)",
    type: "boolean",
  },
  {
    key: "show_streaks",
    label: "Show Household Streak Strip",
    type: "boolean",
  },
  {
    key: "show_budget_badge",
    label: "Show Mode & LLM Budget Pill",
    type: "boolean",
  },
  {
    key: "max_chat_messages",
    label: "Visible Group Chat Messages",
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
  off: "Off",
  home_narrator: "Home Narrator",
  victorian_butler: "Victorian Butler",
  ship_ai: "Starship AI",
  noir_detective: "Noir Detective",
  sarcastic_roommate: "Sarcastic Roommate",
  custom: "Custom Persona",
});

const FALLBACK_DEMO_STATE = Object.freeze({
  revision: 1,
  house: {
    name: "Home",
    operating_mode: "lite",
    narrator_persona: "home_narrator",
    xp: 120,
    level: 1,
    xp_to_next_level: 130,
    title: "Humble Hearth",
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
      type: "avoidance",
      current: 2,
      best: 5,
      violated_today: false,
    },
    morning_ritual: {
      id: "morning_ritual",
      title: "Morning Spark",
      description: "Morning household activity recorded between 05:30 and 10:30.",
      type: "habit",
      current: 3,
      best: 4,
      completed_today: true,
    },
  },
  quests: {
    active: [
      {
        id: "core_portal_patrol",
        source: "core",
        title: "Portal Patrol",
        flavor: "Open or close household doors, windows, or gates 3 times within an hour.",
        xp: 100,
        rarity: "common",
        progress: { current: 1, target: 3 },
      },
      {
        id: "core_keeper_of_keys",
        source: "core",
        title: "Three-Night Watch",
        flavor: "Maintain any household habit or avoidance streak for 3 consecutive days.",
        xp: 250,
        rarity: "epic",
        progress: { current: 2, target: 3 },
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
        "The ledger lies open. Passive household streaks and domain quests are recording locally.",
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
  icon.setAttribute("icon", mdiName);
  if (ariaHidden) {
    icon.setAttribute("aria-hidden", "true");
  }
  return icon;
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
    this._statusBannerTimer = null;

    this._boundWindowResize = () => this._handleViewportEnvironmentChange();
    this._resolveAssetUrl = (relPath) => resolveAssetUrl(relPath, this._hass);
  }

  _isCurrentUserAdmin() {
    return Boolean(this._hass && this._hass.user && this._hass.user.is_admin === true);
  }

  _resolveEffectiveAdminLock(cardId, inEditDialog = false) {
    if (inEditDialog) {
      return Boolean(this._baseConfig?.admin_lock ?? DEFAULT_CONFIG.admin_lock);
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
    this._teardownBackendSubscription();
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", this._boundWindowResize);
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
          if (snapshot && typeof snapshot === "object" && snapshot.house) {
            this._backendHydrated = true;
            this._chronicleState = snapshot;
            if (this.isConnected && !this._pickerPreviewMode) {
              this._renderContent();
            }
          }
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
            if (eventState && typeof eventState === "object" && eventState.house) {
              this._backendHydrated = true;
              this._chronicleState = eventState;
              if (this.isConnected && !this._pickerPreviewMode) {
                this._renderContent();
              }
            }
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
      if (personaSelect && personaSelect.state) {
        base.house.narrator_persona = String(personaSelect.state);
      }
      if (budgetSensor) {
        base.house.operating_mode = String(budgetSensor.attributes?.operating_mode || "lite");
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
      return;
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
        this._backendHydrated = true;
        this._chronicleState = res.state;
        this._renderContent();
      }
      if (pendingHapticKey) {
        this._confirmPendingHaptic(pendingHapticKey, "success");
      }
    } catch (err) {
      if (pendingHapticKey) {
        this._pendingHaptics.delete(pendingHapticKey);
      }
      this._haptic("failure");
      this._showTransientBanner(String(err?.message || "Action unavailable"));
    }
  }

  _showTransientBanner(text) {
    this._statusBannerText = String(text || "");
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
    }, 3500);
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
          height: 520px;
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
          padding: 14px 52px 10px 14px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-surface);
          background: color-mix(in srgb, var(--hc-primary) 5%, var(--hc-bg));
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
          gap: 8px;
          min-width: 0;
        }
        .level-crest {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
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
        .meta-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid var(--hc-border);
          background: var(--hc-bg);
          color: var(--hc-muted);
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .meta-pill ha-icon {
          --mdc-icon-size: 13px;
          color: var(--state-icon-color, var(--hc-primary));
        }
        .meta-pill[data-tone="warn"] {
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
          height: 6px;
          border-radius: 999px;
          background: var(--hc-border);
          overflow: hidden;
        }
        .xp-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--hc-primary);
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
          padding: 8px 14px;
          border-bottom: 1px solid var(--hc-border);
          background: var(--hc-bg);
          flex-shrink: 0;
        }
        .nav-tabs {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px;
          border-radius: 10px;
          background: var(--hc-surface);
          border: 1px solid var(--hc-border);
        }
        .tab-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 30px;
          padding: 0 10px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: var(--hc-muted);
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .tab-btn[data-active="true"] {
          background: var(--hc-bg);
          color: var(--hc-primary);
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        }
        .tab-count {
          font-size: 10.5px;
          padding: 1px 5px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--hc-primary) 14%, transparent);
          color: var(--hc-text);
          font-variant-numeric: tabular-nums;
        }
        .toolbar-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .icon-action-btn {
          appearance: none;
          width: 32px;
          height: 32px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          color: var(--hc-text);
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .icon-action-btn:hover {
          border-color: var(--hc-primary);
          color: var(--hc-primary);
        }
        .icon-action-btn.subtle {
          width: 26px;
          height: 26px;
          border: none;
          background: transparent;
          color: var(--hc-muted);
        }
        .icon-action-btn.subtle:hover {
          background: var(--hc-surface);
          color: var(--hc-text);
        }
        .tab-btn:focus-visible,
        .icon-action-btn:focus-visible,
        .level-crest:focus-visible,
        .settings-gear-btn:focus-visible,
        .drawer-close-btn:focus-visible {
          outline: 2px solid var(--hc-primary);
          outline-offset: 2px;
        }
        .status-banner {
          padding: 6px 14px;
          font-size: 11.5px;
          font-weight: 600;
          background: color-mix(in srgb, var(--hc-warn) 14%, var(--hc-bg));
          color: var(--hc-text);
          border-bottom: 1px solid var(--hc-border);
          flex-shrink: 0;
        }
        .status-banner[hidden] {
          display: none !important;
        }
        .content-scroll {
          flex: 1;
          overflow-y: auto;
          padding: 12px 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-height: 0;
        }
        .streak-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
          gap: 8px;
        }
        .streak-chip {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 10px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
          min-width: 0;
        }
        .streak-icon {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: color-mix(in srgb, var(--hc-success) 15%, var(--hc-bg));
          color: var(--hc-success);
          flex-shrink: 0;
        }
        .streak-chip[data-broken="true"] .streak-icon {
          background: color-mix(in srgb, var(--hc-error) 14%, var(--hc-bg));
          color: var(--hc-error);
        }
        .streak-info {
          display: flex;
          flex-direction: column;
          min-width: 0;
          flex: 1;
        }
        .streak-title {
          font-size: 12px;
          font-weight: 600;
          color: var(--hc-text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .streak-days {
          font-size: 11px;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
        }
        .quest-card,
        .unlock-card,
        .almanac-card {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--hc-border);
          background: var(--hc-surface);
        }
        .unlock-card {
          background: color-mix(in srgb, var(--hc-primary) 8%, var(--hc-surface));
          border-color: color-mix(in srgb, var(--hc-primary) 32%, var(--hc-border));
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
          font-size: 12px;
          line-height: 1.4;
          color: var(--hc-muted);
        }
        .quest-progress-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .quest-progress-bar {
          flex: 1;
          height: 5px;
          border-radius: 999px;
          background: var(--hc-border);
          overflow: hidden;
        }
        .quest-progress-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--hc-success);
        }
        .quest-progress-label {
          font-size: 11px;
          font-weight: 600;
          color: var(--hc-muted);
          font-variant-numeric: tabular-nums;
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
          gap: 8px;
          padding: 12px;
          border-radius: 10px;
          border: 1px dashed var(--hc-border);
          color: var(--hc-muted);
          font-size: 12px;
        }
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
          opacity: 0.72;
          transition: opacity 0.2s ease, transform 0.2s ease, background-color 0.2s ease, color 0.2s ease;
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
        .settings-gear-btn:hover {
          transform: rotate(24deg);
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
          inset-inline-end: 0;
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
          transform: translateX(102%);
          transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0.22s;
        }
        .settings-drawer[data-open="true"] {
          transform: translateX(0);
          box-shadow: -8px 0 28px rgba(0, 0, 0, 0.2);
          pointer-events: auto;
          visibility: visible;
          transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0s;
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
          width: 30px;
          height: 30px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid var(--hc-border);
          background: transparent;
          color: var(--hc-muted);
          padding: 0;
          border-radius: 6px;
          cursor: pointer;
        }
        .drawer-close-btn:hover {
          color: var(--hc-text);
          background: var(--hc-surface);
        }
        .drawer-body {
          flex: 1;
          overflow-y: auto;
          padding: 12px 14px 16px;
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
            <nav class="toolbar-nav" data-role="toolbar-nav" aria-label="HomeChronicle Sections"></nav>
            <div class="status-banner" data-role="status-banner" hidden></div>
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
      </ha-card>
    `;

    this._initHaptics();

    const pickerTitle = this.shadowRoot.querySelector('[data-role="picker-title"]');
    if (pickerTitle) {
      pickerTitle.textContent = CARD_TITLE;
    }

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

    this._domBuilt = true;
  }

  _renderContent() {
    if (!this._domBuilt || this._pickerPreviewMode || !this.shadowRoot) return;

    const state = this._resolveEffectiveState();
    const house = state.house || {};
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
          personaPill.title = `Narrator Persona: ${PERSONA_DISPLAY[personaId] || personaId}`;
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

          const budgetPill = document.createElement("span");
          budgetPill.className = "meta-pill";
          if (house.operating_mode === "full") {
            const rem = Number(budget.remaining ?? 0);
            const cap = Number(budget.daily_cap ?? 20);
            if (budget.in_priority_reserve) {
              budgetPill.dataset.tone = "warn";
            }
            budgetPill.title = budget.in_priority_reserve
              ? `LLM Priority Reserve Active (${rem}/${cap} credits left)`
              : `LLM Daily Credits Remaining: ${rem}/${cap}`;
            const bSpan = document.createElement("span");
            bSpan.textContent = `${rem}/${cap}`;
            budgetPill.append(createIcon("mdi:lightning-bolt-outline"), bSpan);
          } else {
            budgetPill.title = "100% Local Path A Mode (0 external API calls)";
            const bSpan = document.createElement("span");
            bSpan.textContent = "Local";
            budgetPill.append(createIcon("mdi:shield-check-outline"), bSpan);
          }
          pillsWrap.appendChild(budgetPill);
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

    // 2. Render MDI-First Navigation & Action Bar
    const navEl = this.shadowRoot.querySelector('[data-role="toolbar-nav"]');
    if (navEl) {
      navEl.replaceChildren();

      const tabsWrap = document.createElement("div");
      tabsWrap.className = "nav-tabs";

      const tabSpecs = [
        {
          id: "chronicle",
          icon: "mdi:shield-sword-outline",
          label: "Chronicle: Streaks & Quests",
          count: activeQuests.length,
        },
        {
          id: "chat",
          icon: "mdi:forum-outline",
          label: "Appliance Group Chat",
          count: visibleChat.length,
        },
        {
          id: "almanac",
          icon: "mdi:book-open-page-variant-outline",
          label: "Almanac & Achievements",
          count: unlockedQuests.length,
        },
      ];

      for (const spec of tabSpecs) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab-btn";
        btn.dataset.tab = spec.id;
        btn.dataset.active = String(this._activeTab === spec.id);
        btn.dataset.haptic = "light";
        btn.title = spec.label;
        btn.setAttribute("aria-label", spec.label);
        btn.addEventListener("click", () => {
          this._userSelectedTab = true;
          this._activeTab = spec.id;
          this._renderContent();
        });
        const countBadge = document.createElement("span");
        countBadge.className = "tab-count";
        countBadge.textContent = String(spec.count);
        btn.append(createIcon(spec.icon), countBadge);
        tabsWrap.appendChild(btn);
      }

      const actionsWrap = document.createElement("div");
      actionsWrap.className = "toolbar-actions";

      const rerollBtn = document.createElement("button");
      rerollBtn.type = "button";
      rerollBtn.className = "icon-action-btn";
      rerollBtn.title =
        house.operating_mode === "full"
          ? "Reroll LLM Quests (1 Budget Credit)"
          : "Reroll LLM Quests (Full Mode Only)";
      rerollBtn.setAttribute("aria-label", "Reroll LLM Quests");
      rerollBtn.appendChild(createIcon("mdi:dice-multiple-outline"));
      rerollBtn.addEventListener("click", () => {
        if (house.operating_mode !== "full") {
          this._haptic("warning");
          this._showTransientBanner("Quest reroll requires Full Mode (Assist / LLM).");
          return;
        }
        if (Number(budget.remaining ?? 0) <= 0) {
          this._haptic("warning");
          this._showTransientBanner("Daily LLM budget reached; resets at midnight.");
          return;
        }
        this._invokeBackendAction("reroll_quests", {}, "reroll_quests");
      });

      const recapBtn = document.createElement("button");
      recapBtn.type = "button";
      recapBtn.className = "icon-action-btn";
      recapBtn.title = "Generate Household Recap";
      recapBtn.setAttribute("aria-label", "Generate Household Recap");
      recapBtn.appendChild(createIcon("mdi:script-text-play-outline"));
      recapBtn.addEventListener("click", () => {
        this._invokeBackendAction("trigger_weekly_recap", {}, "trigger_weekly_recap");
      });

      actionsWrap.append(rerollBtn, recapBtn);
      navEl.append(tabsWrap, actionsWrap);
    }

    // 3. Status Banner
    const bannerEl = this.shadowRoot.querySelector('[data-role="status-banner"]');
    if (bannerEl) {
      bannerEl.hidden = !this._statusBannerText;
      bannerEl.textContent = this._statusBannerText;
    }

    // 4. Main Tab Content
    const contentEl = this.shadowRoot.querySelector('[data-role="content-scroll"]');
    if (!contentEl) return;
    contentEl.replaceChildren();

    if (this._activeTab === "chronicle") {
      this._renderChronicleTab(contentEl, streaksMap, activeQuests, unlockedQuests);
    } else if (this._activeTab === "chat") {
      this._renderChatTab(contentEl, house, visibleChat);
    } else {
      this._renderAlmanacTab(contentEl, almanacToday, unlockedQuests, state.weekly_recap);
    }
  }

  _renderChronicleTab(container, streaksMap, activeQuests, unlockedQuests) {
    if (this._config.show_streaks) {
      const streakEntries = Object.values(streaksMap).filter(
        (item) => item && typeof item === "object"
      );
      if (streakEntries.length > 0) {
        const grid = document.createElement("div");
        grid.className = "streak-grid";

        for (const streak of streakEntries) {
          const chip = document.createElement("div");
          chip.className = "streak-chip";
          const isBroken = Boolean(streak.violated_today);
          chip.dataset.broken = String(isBroken);
          chip.title = String(streak.description || streak.title || "");

          const iconWrap = document.createElement("div");
          iconWrap.className = "streak-icon";
          iconWrap.appendChild(
            createIcon(
              streak.type === "avoidance" ? "mdi:shield-check-outline" : "mdi:fire"
            )
          );

          const info = document.createElement("div");
          info.className = "streak-info";

          const sTitle = document.createElement("div");
          sTitle.className = "streak-title";
          sTitle.textContent = String(streak.title || streak.id || "Streak");

          const sDays = document.createElement("div");
          sDays.className = "streak-days";
          const cur = Number(streak.current) || 0;
          const best = Number(streak.best) || 0;
          sDays.textContent = `${cur}d streak · Best ${best}d`;

          info.append(sTitle, sDays);
          chip.append(iconWrap, info);
          grid.appendChild(chip);
        }
        container.appendChild(grid);
      }
    }

    if (unlockedQuests.length > 0) {
      const latest = unlockedQuests[unlockedQuests.length - 1];
      container.appendChild(this._buildUnlockCard(latest, true));
    }

    if (activeQuests.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const txt = document.createElement("span");
      txt.textContent = "All active chronicle quests are complete.";
      empty.append(createIcon("mdi:check-decagram-outline"), txt);
      container.appendChild(empty);
      return;
    }

    for (const quest of activeQuests) {
      const qCard = document.createElement("div");
      qCard.className = "quest-card";

      const top = document.createElement("div");
      top.className = "quest-top";

      const titleWrap = document.createElement("div");
      titleWrap.className = "quest-title-wrap";
      titleWrap.appendChild(
        createIcon(
          quest.source === "llm" ? "mdi:auto-fix" : "mdi:compass-rose"
        )
      );
      const qTitle = document.createElement("span");
      qTitle.className = "quest-title";
      qTitle.textContent = String(quest.title || "Household Quest");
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

      if (quest.source === "llm" && quest.id) {
        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "icon-action-btn subtle";
        dismissBtn.dataset.haptic = "heavy";
        dismissBtn.title = "Dismiss LLM Quest";
        dismissBtn.setAttribute("aria-label", `Dismiss ${String(quest.title || "quest")}`);
        dismissBtn.appendChild(createIcon("mdi:close-circle-outline"));
        dismissBtn.addEventListener("click", () => {
          this._invokeBackendAction("dismiss_quest", { quest_id: String(quest.id) });
        });
        badges.appendChild(dismissBtn);
      }

      top.append(titleWrap, badges);

      const flavor = document.createElement("div");
      flavor.className = "quest-flavor";
      flavor.textContent = String(quest.flavor || "");

      const curP = Math.max(0, Number(quest.progress?.current) || 0);
      const tgtP = Math.max(1, Number(quest.progress?.target) || 1);
      const pct = Math.min(100, Math.round((curP / tgtP) * 100));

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
      progLbl.textContent = `${curP}/${tgtP}`;

      progRow.append(progBar, progLbl);
      qCard.append(top, flavor, progRow);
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
      ? `Latest: ${String(unlock.title || "Achievement")}`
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

  _renderChatTab(container, house, visibleChat) {
    if (house.operating_mode !== "full") {
      const modeNotice = document.createElement("div");
      modeNotice.className = "empty-note";
      const span = document.createElement("span");
      span.textContent =
        "Lite Mode active: showing local Home Narrator dispatches. Enable Full Mode in Integration Options for multi-appliance Group Chat banter.";
      modeNotice.append(createIcon("mdi:information-outline"), span);
      container.appendChild(modeNotice);
    }

    if (visibleChat.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      const txt = document.createElement("span");
      txt.textContent = "No active messages in the household ledger.";
      empty.append(createIcon("mdi:chat-sleep-outline"), txt);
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
        dismissBtn.title = "Dismiss Message";
        dismissBtn.setAttribute("aria-label", "Dismiss Message");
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
      const txt = document.createElement("span");
      txt.textContent =
        "Midnight Almanac snapshots build automatically over time without relying on Recorder history.";
      note.append(createIcon("mdi:book-clock-outline"), txt);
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
      writeLocalAdminLockOverride(cardId, Boolean(this._config.admin_lock), this._baseSig, now);
      if (
        Boolean(this._config.admin_lock) !== prevLock &&
        cardId !== "__forge_admin_lock_probe" &&
        this._hass &&
        typeof this._hass.callWS === "function"
      ) {
        Promise.resolve(
          this._hass.callWS({
            type: `${DOMAIN}/mutate`,
            action: "update_global_settings",
            payload: { admin_lock: Boolean(this._config.admin_lock) },
          })
        ).catch(() => {});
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
  });
}

if (typeof window !== "undefined") {
  window.__forgeHaLoggedCards = window.__forgeHaLoggedCards || new Set();
  if (!window.__forgeHaLoggedCards.has(CARD_TAG)) {
    window.__forgeHaLoggedCards.add(CARD_TAG);
    console.info(
      `%c ${CARD_TITLE} %c v${CARD_VERSION} `,
      "background:#03a9f4;color:#ffffff;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
      "background:#212121;color:#ffffff;font-weight:600;padding:2px 6px;border-radius:0 4px 4px 0;"
    );
  }
}
