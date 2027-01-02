/**
 * forge-ha Static GitHub Pages Home Assistant Sandbox Harness
 *
 * Runs 100% in-memory in any static browser environment (GitHub Pages / local HTTP)
 * with zero external CDN imports:
 *   1. Registers lightweight `<ha-card>`, `<ha-icon>`, `<hui-panel-view>`, `<ha-entity-picker>`,
 *      `<ha-icon-picker>`, and `<ha-selector>` shims + `window.loadCardHelpers()`.
 *   2. Emulates a reference-diffed Home Assistant `hass` object with 5 interactive fake entity
 *      domains (`light`, `weather` + `sun`, `sensor` + `binary_sensor`, `climate`, `media_player`),
 *      localized `formatEntity*` helpers, and `sessionStorage`-backed `frontend/*_user_data`.
 *   3. Emulates Python Custom Integration WebSocket APIs (`<domain>/get_state`, `<domain>/subscribe`,
 *      `<domain>/mutate`, `<domain>/household_users`), custom `<domain>.*` Python services, ACLs, and
 *      authenticated `/api/<domain>/image` uploads & signed URLs in memory.
 */

function deepClone(val) {
  if (val === null || typeof val !== "object") return val;
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(val);
    } catch (_) {}
  }
  return JSON.parse(JSON.stringify(val));
}

function nowIso() {
  return new Date().toISOString();
}

function escapeSandboxHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* -------------------------------------------------------------------------- */
/* 1. Lightweight `<ha-card>`, `<ha-icon>`, `<hui-panel-view>` & Selectors    */
/* -------------------------------------------------------------------------- */

const SANDBOX_FALLBACK_MDI_PATH =
  "M12,2A10,10 0 1,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 1,1 4,12A8,8 0 0,1 12,4M12,9A3,3 0 1,0 15,12A3,3 0 0,0 12,9Z";

const SANDBOX_MDI_PATHS = Object.freeze({
  "mdi:cog":
    "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z",
  "mdi:close":
    "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
  "mdi:restore":
    "M13,3A9,9 0 0,0 4,12H1L4.89,15.89L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3Z",
  "mdi:shield-lock":
    "M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z",
  "mdi:shield-lock-outline":
    "M21,11C21,16.55 17.16,21.74 12,23C6.84,21.74 3,16.55 3,11V5L12,1L21,5V11M12,21C15.75,20 19,15.54 19,11.22V6.3L12,3.18L5,6.3V11.22C5,15.54 8.25,20 12,21M14.8,11V9.5C14.8,8.1 13.4,7 12,7C10.6,7 9.2,8.1 9.2,9.5V11C8.6,11 8,11.6 8,12.2V15.7C8,16.4 8.6,17 9.2,17H14.7C15.4,17 16,16.4 16,15.8V12.3C16,11.6 15.4,11 14.8,11M13.5,11H10.5V9.5C10.5,8.7 11.2,8.2 12,8.2C12.8,8.2 13.5,8.7 13.5,9.5V11Z",
  "mdi:lock":
    "M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z",
  "mdi:lock-open-variant":
    "M18,1C15.24,1 13,3.24 13,6V8H4A2,2 0 0,0 2,10V20A2,2 0 0,0 4,22H16A2,2 0 0,0 18,20V10A2,2 0 0,0 16,8H15V6A3,3 0 0,1 18,3A3,3 0 0,1 21,6V8H23V6C23,3.24 20.76,1 18,1M10,13A2,2 0 0,1 12,15A2,2 0 0,1 10,17A2,2 0 0,1 8,15A2,2 0 0,1 10,13Z",
  "mdi:plus": "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
  "mdi:minus": "M19,13H5V11H19V13Z",
  "mdi:check": "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z",
  "mdi:delete": "M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z",
  "mdi:pencil":
    "M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z",
  "mdi:refresh":
    "M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z",
  "mdi:magnify":
    "M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z",
  "mdi:filter-variant": "M6,13H18V11H6M3,6V8H21V6M10,18H14V16H10V18Z",
  "mdi:tune":
    "M3,17V19H9V17H3M3,5V7H13V5H3M13,21V19H21V17H13V15H11V21H13M7,9V11H3V13H7V15H9V9H7M21,13V11H11V13H21M15,9H17V7H21V5H17V3H15V9Z",
  "mdi:tune-variant":
    "M8,13C6.14,13 4.59,14.28 4.14,16H2V18H4.14C4.59,19.72 6.14,21 8,21C9.86,21 11.41,19.72 11.86,18H22V16H11.86C11.41,14.28 9.86,13 8,13M8,19A2,2 0 0,1 6,17A2,2 0 0,1 8,15A2,2 0 0,1 10,17A2,2 0 0,1 8,19M19.86,6C19.41,4.28 17.86,3 16,3C14.14,3 12.59,4.28 12.14,6H2V8H12.14C12.59,9.72 14.14,11 16,11C17.86,11 19.41,9.72 19.86,8H22V6H19.86M16,9A2,2 0 0,1 14,7A2,2 0 0,1 16,5A2,2 0 0,1 18,7A2,2 0 0,1 16,9Z",
  "mdi:home-heart":
    "M12,3L2,12H5V20H19V12H22L12,3M12,18C12,18 7.5,14.9 7.5,12.1C7.5,10.7 8.6,9.5 10,9.5C10.9,9.5 11.6,10 12,10.6C12.4,10 13.1,9.5 14,9.5C15.4,9.5 16.5,10.7 16.5,12.1C16.5,14.9 12,18 12,18Z",
  "mdi:forum-plus-outline":
    "M20,2H8A2,2 0 0,0 6,4V12A2,2 0 0,0 8,14H18L22,18V4A2,2 0 0,0 20,2M20,13.17L18.83,12H8V4H20V13.17M4,6H2V16A2,2 0 0,0 4,18H16V16H4V6M15,7H13V5H11V7H9V9H11V11H13V9H15V7Z",
  "mdi:broom":
    "M19.36,2.72L20.78,4.14L15.06,9.85C16.13,11.39 16.28,13.24 15.38,14.44L9.06,8.12C10.26,7.22 12.11,7.37 13.65,8.44L19.36,2.72M5.93,17.57C3.92,15.56 2.69,13.16 2.35,10.92L7.23,8.83L14.67,16.27L12.58,21.15C10.34,20.81 7.94,19.58 5.93,17.57Z",
  "mdi:tumble-dryer":
    "M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M7,4A1,1 0 0,0 6,5A1,1 0 0,0 7,6A1,1 0 0,0 8,5A1,1 0 0,0 7,4M10,4A1,1 0 0,0 9,5A1,1 0 0,0 10,6A1,1 0 0,0 11,5A1,1 0 0,0 10,4M12,8A6,6 0 0,0 6,14A6,6 0 0,0 12,20A6,6 0 0,0 18,14A6,6 0 0,0 12,8M12,10A4,4 0 0,1 16,14A4,4 0 0,1 12,18A4,4 0 0,1 8,14A4,4 0 0,1 12,10Z",
  "mdi:dishwasher":
    "M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M6,4V7H18V4H6M6,9V20H18V9H6M8,11H16V13H8V11M8,15H16V17H8V15Z",
  "mdi:robot-vacuum":
    "M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,11A1,1 0 0,1 13,12A1,1 0 0,1 12,13A1,1 0 0,1 11,12A1,1 0 0,1 12,11Z",
  "mdi:television":
    "M21,17H3V5H21M21,3H3A2,2 0 0,0 1,5V17A2,2 0 0,0 3,19H8V21H16V19H21A2,2 0 0,0 23,17V5A2,2 0 0,0 21,3Z",
  "mdi:minus-circle-outline":
    "M7,11H17V13H7V11M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z",
  "mdi:connection":
    "M21.4,7.5C22.2,8.3 22.2,9.6 21.4,10.3L18.6,13.1L10.8,5.3L13.6,2.5C14.4,1.7 15.7,1.7 16.4,2.5L18.2,4.3L21.2,1.3L22.6,2.7L19.6,5.7L21.4,7.5M15.6,13.3L14.2,11.9L11.4,14.7L9.3,12.6L12.1,9.8L10.7,8.4L7.9,11.2L6.4,9.8L3.6,12.6C2.8,13.4 2.8,14.7 3.6,15.4L5.4,17.2L1.4,21.2L2.8,22.6L6.8,18.6L8.6,20.4C9.4,21.2 10.7,21.2 11.4,20.4L14.2,17.6L12.8,16.2L15.6,13.3Z",
  "mdi:arrow-down":
    "M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z",
  "mdi:play": "M8,5.14V19.14L19,12.14L8,5.14Z",
  "mdi:pause": "M14,19H18V5H14M6,19H10V5H6V19Z",
  "mdi:stop": "M18,18H6V6H18V18Z",
  "mdi:chevron-left": "M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z",
  "mdi:chevron-right": "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z",
  "mdi:chevron-up": "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z",
  "mdi:chevron-down": "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z",
  "mdi:dots-vertical":
    "M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z",
  "mdi:eye":
    "M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z",
  "mdi:eye-off":
    "M11.83,9L15,12.16C15,12.11 15,12.05 15,12A3,3 0 0,0 12,9C11.94,9 11.89,9 11.83,9M7.53,9.8L9.08,11.35C9.03,11.56 9,11.77 9,12A3,3 0 0,0 12,15C12.22,15 12.44,14.97 12.65,14.92L14.2,16.47C13.53,16.8 12.79,17 12,17A5,5 0 0,1 7,12C7,11.21 7.2,10.47 7.53,9.8M2,4.27L4.28,6.55L4.73,7C3.08,8.3 1.78,10 1,12C2.73,16.39 7,19.5 12,19.5C13.55,19.5 15.03,19.2 16.38,18.66L16.81,19.08L19.73,22L21,20.73L3.27,3M12,7A5,5 0 0,1 17,12C17,12.64 16.87,13.26 16.64,13.82L19.57,16.75C21.07,15.5 22.27,13.86 23,12C21.27,7.61 17,4.5 12,4.5C10.6,4.5 9.26,4.75 8,5.2L10.17,7.35C10.74,7.13 11.35,7 12,7Z",
  "mdi:information-outline":
    "M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z",
  "mdi:alert-circle-outline":
    "M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z",
  "mdi:upload": "M9,16V10H5L12,3L19,10H15V16H9M5,20V18H19V20H5Z",
  "mdi:download": "M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z",
  "mdi:star-four-points": "M12,1L9,9L1,12L9,15L12,23L15,15L23,12L15,9L12,1Z",
  "mdi:ceiling-light": "M8 9H16L21 16H3L8 9M11 2H13V7H11V2M12 19A3 3 0 0 0 15 16H9A3 3 0 0 0 12 19Z",
  "mdi:flash": "M7 2V13H10V22L17 10H13L17 2H7Z",
  "mdi:lightning-bolt": "M11 15H6L13 1V9H18L11 23V15Z",
  "mdi:motion-sensor":
    "M10 2A2 2 0 0 1 12 4A2 2 0 0 1 10 6A2 2 0 0 1 8 4A2 2 0 0 1 10 2M15.89 8.11C15.5 7.72 14.83 7 13.53 7H11C9.6 7 8.5 5.9 8.5 4.5H7C7 6.45 8.27 8.1 10 8.7V13.5L7.2 16.3L8.6 17.7L12 14.3V10H13.1L15.1 12H18V10.5H15.8L14.5 9.2M18.5 3.5L17.4 4.6C18.4 5.6 19 7 19 8.5H20.5C20.5 6.6 19.7 4.8 18.5 3.5M16.3 5.7L15.2 6.8C15.7 7.3 16 8 16 8.5H17.5C17.5 7.4 17 6.4 16.3 5.7Z",
  "mdi:speaker-wireless":
    "M12 12A3 3 0 0 0 9 15A3 3 0 0 0 12 18A3 3 0 0 0 15 15A3 3 0 0 0 12 12M12 20A5 5 0 0 1 7 15A5 5 0 0 1 12 10A5 5 0 0 1 17 15A5 5 0 0 1 12 20M12 4A2 2 0 0 1 14 6A2 2 0 0 1 12 8C10.89 8 10 7.1 10 6C10 4.89 10.89 4 12 4M17 2H7C5.89 2 5 2.89 5 4V20A2 2 0 0 0 7 22H17A2 2 0 0 0 19 20V4C19 2.89 18.1 2 17 2Z",
  "mdi:thermometer":
    "M15 13V5A3 3 0 0 0 9 5V13A5 5 0 1 0 15 13M12 4A1 1 0 0 1 13 5V8H11V5A1 1 0 0 1 12 4Z",
  "mdi:weather-partly-cloudy":
    "M12.74 5.47C15.1 6.5 16.35 9.03 15.92 11.46C17.19 12.56 18 14.19 18 16V16.17C19.65 16.58 21 18.14 21 20A4 4 0 0 1 17 24H6A5 5 0 0 1 1 19C1 16.36 3.06 14.22 5.65 14.03C6.63 11.67 8.95 10 11.67 10C12.35 10 13 10.11 13.62 10.31C13.86 8.7 13 7.05 11.45 6.37C9.9 5.69 8.1 6.24 7.21 7.64L5.53 6.57C7 4.24 10.03 4.29 12.74 5.47M12 2L13.09 4.26L15.5 4.63L13.75 6.34L14.18 8.75L12 7.61L9.82 8.75L10.25 6.34L8.5 4.63L10.91 4.26L12 2Z",
  "mdi:white-balance-sunny":
    "M3.55 19.09L4.96 20.5L6.76 18.71L5.34 17.29M12 6C8.69 6 6 8.69 6 12S8.69 18 12 18 18 15.31 18 12C18 8.68 15.31 6 12 6M20 13H23V11H20M17.24 18.71L19.04 20.5L20.45 19.09L18.66 17.29M20.45 5L19.04 3.6L17.24 5.39L18.66 6.81M13 1H11V4H13M6.76 5.39L4.96 3.6L3.55 5L5.34 6.81L6.76 5.39M1 13H4V11H1M13 20H11V23H13",
  "mdi:gauge":
    "M12 16A3 3 0 0 1 9 13C9 11.88 9.61 10.9 10.5 10.39L20.21 4.77L14.68 14.35C14.18 15.33 13.17 16 12 16M12 3C13.81 3 15.5 3.5 16.97 4.32L14.87 5.53C14 5.19 13 5 12 5A8 8 0 0 0 4 13C4 15.21 4.89 17.21 6.34 18.65H6.35C6.74 19.04 6.74 19.67 6.35 20.06C5.96 20.45 5.32 20.45 4.93 20.07V20.07C3.12 18.26 2 15.76 2 13A10 10 0 0 1 12 3M22 13C22 15.76 20.88 18.26 19.07 20.07V20.07C18.68 20.45 18.05 20.45 17.66 20.06C17.27 19.67 17.27 19.04 17.66 18.65V18.65C19.11 17.2 20 15.21 20 13C20 12 19.81 11 19.46 10.1L20.67 8C21.5 9.5 22 11.18 22 13Z",
  "mdi:water-percent":
    "M12 3.25C12 3.25 6 10 6 14C6 17.32 8.69 20 12 20A6 6 0 0 0 18 14C18 10 12 3.25 12 3.25M14.47 9.97L15.53 11.03L9.53 17.03L8.47 15.97M9.75 10A1.25 1.25 0 0 1 11 11.25A1.25 1.25 0 0 1 9.75 12.5A1.25 1.25 0 0 1 8.5 11.25A1.25 1.25 0 0 1 9.75 10M14.25 14.5A1.25 1.25 0 0 1 15.5 15.75A1.25 1.25 0 0 1 14.25 17A1.25 1.25 0 0 1 13 15.75A1.25 1.25 0 0 1 14.25 14.5Z",
  "mdi:battery-high":
    "M16 18H8V6H16M16.67 4H15V2H9V4H7.33A1.33 1.33 0 0 0 6 5.33V20.67C6 21.4 6.6 22 7.33 22H16.67A1.33 1.33 0 0 0 18 20.67V5.33C18 4.6 17.4 4 16.67 4M15 14H9V17H15V14M15 10H9V13H15V10Z",
  "mdi:solar-power":
    "M4 2H20L22 14H2L4 2M4.24 10H9.67L9.89 6H4.91L4.24 10M14.11 6L14.33 10H19.76L19.09 6H14.11M11.67 10H12.33L12.11 6H11.89L11.67 10M11 16H13V20H17V22H7V20H11V16Z",
  "mdi:hvac":
    "M12 2A10 10 0 1 0 22 12A10 10 0 0 0 12 2M12 4A8 8 0 0 1 19.93 11H15.82A4 4 0 0 0 13 8.18V4.07A8 8 0 0 1 12 4M11 4.07V8.18A4 4 0 0 0 8.18 11H4.07A8 8 0 0 1 11 4.07M12 10A2 2 0 1 1 10 12A2 2 0 0 1 12 10M4.07 13H8.18A4 4 0 0 0 11 15.82V19.93A8 8 0 0 1 4.07 13M13 19.93V15.82A4 4 0 0 0 15.82 13H19.93A8 8 0 0 1 13 19.93Z",
  "mdi:chart-bar": "M22 21H2V3H4V19H6V10H10V19H12V6H16V19H18V14H22V21Z",
  "mdi:chart-line": "M16 11.78L20.24 4.45L21.97 5.45L16.74 14.5L10.23 10.75L5.46 19H22V21H2V3H4V17.54L9.5 8L16 11.78Z",
  "mdi:chart-donut":
    "M13 2.05V5.08C16.39 5.57 19 8.47 19 12C19 12.9 18.82 13.75 18.5 14.54L21.12 16.07C21.68 14.83 22 13.45 22 12C22 6.82 18.05 2.55 13 2.05M12 19A7 7 0 0 1 5 12C5 8.47 7.61 5.57 11 5.08V2.05C5.94 2.55 2 6.81 2 12A10 10 0 0 0 17.66 20.24L16.05 17.57C14.9 18.47 13.5 19 12 19Z",
  "mdi:home-lightning-bolt": "M12 3L2 12H5V20H19V12H22L12 3M11.5 18V14H9L12.5 7V11H15L11.5 18Z",
  "mdi:sofa":
    "M4 11V8A3 3 0 0 1 7 5H17A3 3 0 0 1 20 8V11A2 2 0 0 1 22 13V18H20V16H4V18H2V13A2 2 0 0 1 4 11M6 8V11H18V8A1 1 0 0 0 17 7H7A1 1 0 0 0 6 8Z",
  "mdi:cart-outline":
    "M17 18A2 2 0 0 1 19 20A2 2 0 0 1 17 22C15.89 22 15 21.1 15 20C15 18.89 15.89 18 17 18M1 2H4.27L5.21 4H20A1 1 0 0 1 21 5C21 5.17 20.95 5.34 20.88 5.5L17.3 11.97C16.96 12.58 16.3 13 15.55 13H8.1L7.2 14.63L7.17 14.75A0.25 0.25 0 0 0 7.42 15H19V17H7C5.89 17 5 16.1 5 15C5 14.65 5.09 14.32 5.24 14.04L6.6 11.59L3 4H1V2M7 18A2 2 0 0 1 9 20A2 2 0 0 1 7 22C5.89 22 5 21.1 5 20C5 18.89 5.89 18 7 18M16 11L18.78 6H6.14L8.5 11H16Z",
  "mdi:shield-crown-outline":
    "M21 11C21 16.55 17.16 21.74 12 23C6.84 21.74 3 16.55 3 11V5L12 1L21 5V11M12 21C15.75 20 19 15.54 19 11.22V6.3L12 3.18L5 6.3V11.22C5 15.54 8.25 20 12 21M16 14H8V15H16V14M16 9L14 11L12 8L10 11L8 9V13H16V9Z",
  "mdi:shield-sword-outline":
    "M21 11C21 16.55 17.16 21.74 12 23C6.84 21.74 3 16.55 3 11V5L12 1L21 5V11M12 21C15.75 20 19 15.54 19 11.22V6.3L12 3.18L5 6.3V11.22C5 15.54 8.25 20 12 21M12.75 6L13.5 12H15V13.5H13V17H11V13.5H9V12H10.5L11.25 6H12.75Z",
  "mdi:shield-check-outline":
    "M21 11C21 16.55 17.16 21.74 12 23C6.84 21.74 3 16.55 3 11V5L12 1L21 5V11M12 21C15.75 20 19 15.54 19 11.22V6.3L12 3.18L5 6.3V11.22C5 15.54 8.25 20 12 21M10 17L6 13L7.41 11.59L10 14.17L16.59 7.58L18 9L10 17Z",
  "mdi:forum-outline":
    "M15 4V11H5.17L4 12.17V4H15M16 2H3C2.45 2 2 2.45 2 3V17L6 13H16C16.55 13 17 12.55 17 12V3C17 2.45 16.55 2 16 2M21 6H19V15H6V17C6 17.55 6.45 18 7 18H18L22 22V7C22 6.45 21.55 6 21 6Z",
  "mdi:book-open-page-variant-outline":
    "M19 2L14 6.5V17.5L19 13V2M6.5 5C4.55 5 2.45 5.4 1 6.5V21.16C1 21.41 1.25 21.66 1.5 21.66C1.6 21.66 1.65 21.59 1.75 21.59C3.1 20.94 5.05 20.5 6.5 20.5C8.45 20.5 10.55 20.9 12 22C13.35 21.15 15.8 20.5 17.5 20.5C19.15 20.5 20.85 20.81 22.25 21.56C22.35 21.61 22.4 21.59 22.5 21.59C22.75 21.59 23 21.34 23 21.09V6.5C22.4 6.05 21.75 5.75 21 5.5V7.5L21 19C19.9 18.65 18.7 18.5 17.5 18.5C15.8 18.5 13.35 19.15 12 20V6.5C10.55 5.4 8.45 5 6.5 5Z",
  "mdi:dice-multiple-outline":
    "M5 3C3.9 3 3 3.9 3 5V15C3 16.1 3.9 17 5 17H7V15H5V5H15V7H17V5C17 3.9 16.1 3 15 3H5M9 7C7.9 7 7 7.9 7 9V19C7 20.1 7.9 21 9 21H19C20.1 21 21 20.1 21 19V9C21 7.9 20.1 7 19 7H9M9 9H19V19H9V9M11.5 10.5A1.25 1.25 0 0 0 10.25 11.75A1.25 1.25 0 0 0 11.5 13A1.25 1.25 0 0 0 12.75 11.75A1.25 1.25 0 0 0 11.5 10.5M16.5 10.5A1.25 1.25 0 0 0 15.25 11.75A1.25 1.25 0 0 0 16.5 13A1.25 1.25 0 0 0 17.75 11.75A1.25 1.25 0 0 0 16.5 10.5M14 13A1.25 1.25 0 0 0 12.75 14.25A1.25 1.25 0 0 0 14 15.5A1.25 1.25 0 0 0 15.25 14.25A1.25 1.25 0 0 0 14 13M11.5 15.5A1.25 1.25 0 0 0 10.25 16.75A1.25 1.25 0 0 0 11.5 18A1.25 1.25 0 0 0 12.75 16.75A1.25 1.25 0 0 0 11.5 15.5M16.5 15.5A1.25 1.25 0 0 0 15.25 16.75A1.25 1.25 0 0 0 16.5 18A1.25 1.25 0 0 0 17.75 16.75A1.25 1.25 0 0 0 16.5 15.5Z",
  "mdi:script-text-play-outline":
    "M17.8 20C17.4 21.2 16.3 22 15 22H5C3.3 22 2 20.7 2 19V18H5L14.2 18C14.6 19.2 15.7 20 17 20H17.8M19 2C20.7 2 22 3.3 22 5V6H20V5C20 4.4 19.6 4 19 4C18.4 4 18 4.4 18 5V13.1C17.4 13 16.7 13 16 13.1V5C16 3.9 16.5 2.9 17.3 2.3L19 2M7 4H15V6H7V4M7 8H14V10H7V8M7 12H13V14H7V12M5 16V4C5 2.9 5.9 2 7 2H17.3C16.5 2.6 16 3.6 16 4.7V13.1C14.8 13.4 13.9 14.3 13.4 15.4L13.1 16H5M17 15L22 18L17 21V15Z",
  "mdi:script-text-outline":
    "M15 20A1 1 0 0 0 16 19V4H8A1 1 0 0 0 7 5V16H5V5A3 3 0 0 1 8 2H19A3 3 0 0 1 22 5V6H20V5A1 1 0 0 0 19 4A1 1 0 0 0 18 5V9L18 19A3 3 0 0 1 15 22H5A3 3 0 0 1 2 19V18H13A2 2 0 0 0 15 20M9 6H14V8H9V6M9 10H14V12H9V10M9 14H14V16H9V14Z",
  "mdi:fire":
    "M17.66 11.2C17.43 10.9 17.15 10.64 16.89 10.38C16.22 9.78 15.46 9.35 14.82 8.72C13.33 7.26 13 4.85 13.95 3C13 3.23 12.17 3.75 11.46 4.32C8.87 6.4 7.85 10.07 9.07 13.22C9.11 13.32 9.15 13.42 9.15 13.55C9.15 13.77 9 13.97 8.8 14.05C8.57 14.15 8.33 14.09 8.14 13.93C8.08 13.88 8.04 13.83 8 13.76C6.87 12.33 6.69 10.28 7.45 8.64C5.78 10 4.87 12.3 5 14.47C5.06 14.97 5.12 15.47 5.29 15.97C5.43 16.57 5.7 17.17 6 17.7C7.08 19.43 8.95 20.67 10.96 20.92C13.1 21.19 15.39 20.8 17.03 19.32C18.86 17.66 19.5 15 18.56 12.72L18.43 12.46C18.22 12 17.66 11.2 17.66 11.2Z",
  "mdi:compass-rose":
    "M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2M12 8.5A3.5 3.5 0 0 0 8.5 12A3.5 3.5 0 0 0 12 15.5A3.5 3.5 0 0 0 15.5 12A3.5 3.5 0 0 0 12 8.5Z",
  "mdi:auto-fix":
    "M7.5 5.6L5 7L6.4 4.5L5 2L7.5 3.4L10 2L8.6 4.5L10 7L7.5 5.6M19.5 15.4L22 14L20.6 16.5L22 19L19.5 17.6L17 19L18.4 16.5L17 14L19.5 15.4M22 2L20.6 4.5L22 7L19.5 5.6L17 7L18.4 4.5L17 2L19.5 3.4L22 2M13.34 12.78L15.78 10.34L13.66 8.22L11.22 10.66L13.34 12.78M14.37 7.29L16.71 9.63C17.1 10 17.1 10.65 16.71 11.04L5.04 22.71C4.65 23.1 4 23.1 3.63 22.71L1.29 20.37C0.9 20 0.9 19.35 1.29 18.96L12.96 7.29C13.35 6.9 14 6.9 14.37 7.29Z",
  "mdi:close-circle-outline":
    "M12 20C7.59 20 4 16.41 4 12C4 7.59 7.59 4 12 4C16.41 4 20 7.59 20 12C20 16.41 16.41 20 12 20M12 2C6.47 2 2 6.47 2 12C2 17.53 6.47 22 12 22C17.53 22 22 17.53 22 12C22 6.47 17.53 2 12 2M14.59 8L12 10.59L9.41 8L8 9.41L10.59 12L8 14.59L9.41 16L12 13.41L14.59 16L16 14.59L13.41 12L16 9.41L14.59 8Z",
  "mdi:trophy-award":
    "M15.2 10.7L16.6 16L12 12.2L7.4 16L8.8 10.8L4.6 7.3L10 7L12 2L14 7L19.4 7.3L15.2 10.7M14 19H13V16L12 15L11 16V19H10C8.9 19 8 19.9 8 21V22H16V21C16 19.9 15.1 19 14 19Z",
  "mdi:robot-happy-outline":
    "M12 2A2 2 0 0 1 14 4C14 4.74 13.6 5.39 13 5.73V7H14A7 7 0 0 1 21 14H22A1 1 0 0 1 23 15V18A1 1 0 0 1 22 19H21V20A2 2 0 0 1 19 22H5A2 2 0 0 1 3 20V19H2A1 1 0 0 1 1 18V15A1 1 0 0 1 2 14H3A7 7 0 0 1 10 7H11V5.73C10.4 5.39 10 4.74 10 4A2 2 0 0 1 12 2M10 9A5 5 0 0 0 5 14V20H19V14A5 5 0 0 0 14 9H10M8.5 13A1.5 1.5 0 0 1 10 14.5A1.5 1.5 0 0 1 8.5 16A1.5 1.5 0 0 1 7 14.5A1.5 1.5 0 0 1 8.5 13M15.5 13A1.5 1.5 0 0 1 17 14.5A1.5 1.5 0 0 1 15.5 16A1.5 1.5 0 0 1 14 14.5A1.5 1.5 0 0 1 15.5 13M12 18.5C10.5 18.5 9.2 17.8 8.5 16.8L9.8 15.9C10.3 16.5 11.1 17 12 17C12.9 17 13.7 16.5 14.2 15.9L15.5 16.8C14.8 17.8 13.5 18.5 12 18.5Z",
  "mdi:lightning-bolt-outline":
    "M11 9.47V11H14.76L13 14.53V13H9.24L11 9.47M13 1L6 15H11V23L18 9H13V1Z",
  "mdi:calendar-clock-outline":
    "M15 13H16.5V15.82L18.94 17.23L18.19 18.53L15 16.69V13M19 8H5V19H9.67C9.24 18.09 9 17.07 9 16A7 7 0 0 1 16 9C17.07 9 18.09 9.24 19 9.67V8M5 21C3.89 21 3 20.1 3 19V5C3 3.89 3.89 3 5 3H6V1H8V3H16V1H18V3H19A2 2 0 0 1 21 5V11.1C22.24 12.36 23 14.09 23 16A7 7 0 0 1 16 23C14.09 23 12.36 22.24 11.1 21H5M16 11A5 5 0 0 0 11 16A5 5 0 0 0 16 21A5 5 0 0 0 21 16A5 5 0 0 0 16 11Z",
  "mdi:book-clock-outline":
    "M20 11.26V4C20 2.9 19.11 2 18 2H6C4.9 2 4 2.9 4 4V20C4 21.11 4.9 22 6 22H11.11C12.37 23.24 14.09 24 16 24A7 7 0 0 0 23 17C23 14.5 21.69 12.3 20 11.26M18 4V10.29C17.37 10.11 16.7 10 16 10C12.13 10 9 13.13 9 17C9 18.1 9.26 19.14 9.72 20H6V4H9V11L11.5 9.5L14 11V4H18M16 22A5 5 0 0 1 11 17A5 5 0 0 1 16 12A5 5 0 0 1 21 17A5 5 0 0 1 16 22M16.5 13V17.25L19.36 18.94L18.61 20.16L15 18V13H16.5Z",
  "mdi:chat-sleep-outline":
    "M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2M20 16H5.17L4 17.17V4H20V16M9 7H15V9L11.5 13H15V15H9V13L12.5 9H9V7Z",
  "mdi:check-decagram-outline":
    "M23 12L20.56 9.22L20.9 5.54L17.29 4.72L15.4 1.54L12 3L8.6 1.54L6.71 4.72L3.1 5.53L3.44 9.21L1 12L3.44 14.78L3.1 18.47L6.71 19.29L8.6 22.47L12 21L15.4 22.46L17.29 19.28L20.9 18.46L20.56 14.78L23 12M19.38 14.27L18.54 15.22L18.66 16.47L17.43 16.75L16.79 17.83L15.63 17.34L14.47 17.83L13.83 16.75L12.6 16.47L12.72 15.22L11.88 14.27L12.72 13.32L12.6 12.07L13.83 11.79L14.47 10.71L15.63 11.2L16.79 10.71L17.43 11.79L18.66 12.07L18.54 13.32L19.38 14.27M10.09 16.72L6.29 12.91L7.77 11.43L10.09 13.76L15.94 7.89L17.42 9.37L10.09 16.72Z",
  "mdi:fridge-outline":
    "M7 2H17A2 2 0 0 1 19 4V20A2 2 0 0 1 17 22H7A2 2 0 0 1 5 20V4A2 2 0 0 1 7 2M7 4V9H17V4H7M7 11V20H17V11H7M8 5H10V8H8V5M8 12H10V17H8V12Z",
  "mdi:washing-machine":
    "M18 2.01L6 2C4.89 2 4 2.89 4 4V20C4 21.11 4.89 22 6 22H18C19.11 22 20 21.11 20 20V4C20 2.89 19.11 2.01 18 2.01M18 20H6V4H18V20M10 6A1 1 0 0 1 9 7A1 1 0 0 1 8 6A1 1 0 0 1 9 5A1 1 0 0 1 10 6M14 6A1 1 0 0 1 13 7A1 1 0 0 1 12 6A1 1 0 0 1 13 5A1 1 0 0 1 14 6M12 9A5 5 0 0 0 7 14A5 5 0 0 0 12 19A5 5 0 0 0 17 14A5 5 0 0 0 12 9M12 17A3 3 0 0 1 9 14A3 3 0 0 1 12 11A3 3 0 0 1 15 14A3 3 0 0 1 12 17Z",
  "mdi:thermostat":
    "M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2M12 4A8 8 0 0 1 20 12A8 8 0 0 1 12 20A8 8 0 0 1 4 12A8 8 0 0 1 12 4M12 6A6 6 0 0 0 6 12A6 6 0 0 0 12 18A6 6 0 0 0 18 12A6 6 0 0 0 12 6M12 8A4 4 0 0 1 16 12A4 4 0 0 1 12 16A4 4 0 0 1 8 12A4 4 0 0 1 12 8Z",
  "mdi:dots-horizontal":
    "M16,12A2,2 0 0,1 18,10A2,2 0 0,1 20,12A2,2 0 0,1 18,14A2,2 0 0,1 16,12M10,12A2,2 0 0,1 12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12M4,12A2,2 0 0,1 6,10A2,2 0 0,1 8,12A2,2 0 0,1 6,14A2,2 0 0,1 4,12Z",
  "mdi:undo":
    "M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z",
  "mdi:arrow-up":
    "M13,20H11V8L5.5,13.5L4.08,12.08L12,4.16L19.92,12.08L18.5,13.5L13,8V20Z",
  "mdi:eye-check-outline":
    "M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C12.36,19.5 12.72,19.48 13.08,19.45C13.03,19.14 13,18.82 13,18.5C13,18.14 13.04,17.78 13.1,17.42C12.74,17.47 12.37,17.5 12,17.5C8.24,17.5 4.83,15.36 3.18,12C4.83,8.64 8.24,6.5 12,6.5C15.76,6.5 19.17,8.64 20.82,12C20.57,12.5 20.28,12.97 19.96,13.42C20.5,13.68 21,14.03 21.43,14.44C22.07,13.7 22.6,12.88 23,12C21.27,7.61 17,4.5 12,4.5M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M21.34,15.84L17.75,19.43L16.16,17.84L15,19L17.75,22L22.5,17.25L21.34,15.84Z",
  "mdi:door":
    "M8,3C6.89,3 6,3.89 6,5V21H18V5C18,3.89 17.11,3 16,3H8M8,5H16V19H8V5M13,11V13H15V11H13Z",
  "mdi:door-open":
    "M12,3C10.89,3 10,3.89 10,5H3V19H2V21H22V19H21V5C21,3.89 20.11,3 19,3H12M12,5H19V19H12V5M5,11H7V13H5V11Z",
  "mdi:fan":
    "M12,11A1,1 0 0,0 11,12A1,1 0 0,0 12,13A1,1 0 0,0 13,12A1,1 0 0,0 12,11M12.5,2C17,2 17.11,5.57 14.75,6.75C13.76,7.24 13.32,8.29 13.13,9.22C13.61,9.42 14.03,9.73 14.35,10.13C18.05,8.13 22.03,8.92 22.03,12.5C22.03,17 18.46,17.1 17.28,14.73C16.78,13.74 15.72,13.3 14.79,13.11C14.59,13.59 14.28,14 13.88,14.34C15.87,18.03 15.08,22 11.5,22C7,22 6.91,18.42 9.27,17.24C10.25,16.75 10.69,15.71 10.89,14.79C10.4,14.59 9.97,14.27 9.65,13.87C5.96,15.85 2,15.07 2,11.5C2,7 5.56,6.89 6.74,9.26C7.24,10.25 8.29,10.68 9.22,10.87C9.41,10.39 9.73,9.97 10.14,9.65C8.15,5.96 8.94,2 12.5,2Z",
  "mdi:transmission-tower":
    "M8.28,5.45L6.5,4.55L7.76,2H16.23L17.5,4.55L15.72,5.44L15,4H9L8.28,5.45M18.62,8H14.09L13.3,5H10.7L9.91,8H5.38L4.1,10.55L5.89,11.44L6.62,10H9.38L7.29,18H5V20H19V18H16.71L14.62,10H17.38L18.11,11.45L19.9,10.55L18.62,8M12,15.89L10.36,10H13.64L12,15.89Z",
  "mdi:television-classic":
    "M8.16,3L6.75,4.41L9.34,7H4C2.89,7 2,7.89 2,9V19C2,20.11 2.89,21 4,21H20C21.11,21 22,20.11 22,19V9C22,7.89 21.11,7 20,7H14.66L17.25,4.41L15.84,3L12,6.84L8.16,3M4,9H17V19H4V9M19.5,9A1,1 0 0,1 20.5,10A1,1 0 0,1 19.5,11A1,1 0 0,1 18.5,10A1,1 0 0,1 19.5,9M19.5,12A1,1 0 0,1 20.5,13A1,1 0 0,1 19.5,14A1,1 0 0,1 18.5,13A1,1 0 0,1 19.5,12Z",
  "mdi:lightbulb-on-outline":
    "M12,6A6,6 0 0,1 18,12C18,14.22 16.79,16.16 15,17.2V19A1,1 0 0,1 14,20H10A1,1 0 0,1 9,19V17.2C7.21,16.16 6,14.22 6,12A6,6 0 0,1 12,6M14,21V22A1,1 0 0,1 13,23H11A1,1 0 0,1 10,22V21H14M20,11H23V13H20V11M1,11H4V13H1V11M13,1V4H11V1H13M4.92,3.5L7.05,5.64L5.63,7.05L3.5,4.93L4.92,3.5M16.95,5.63L19.07,3.5L20.5,4.93L18.37,7.05L16.95,5.63Z",
  "mdi:pencil-outline":
    "M14.06,9L15,9.94L5.92,19H5V18.08L14.06,9M17.66,3C17.41,3 17.15,3.1 16.96,3.29L15.13,5.12L18.88,8.87L20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18.17,3.09 17.92,3 17.66,3M14.06,6.19L3,17.25V21H6.75L17.81,9.94L14.06,6.19Z",
  "mdi:delete-outline":
    "M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19M8,9H16V19H8V9M15.5,4L14.5,3H9.5L8.5,4H5V6H19V4H15.5Z",
});

function resolveSandboxMdiPath(iconName) {
  const clean = String(iconName || "").trim();
  if (!clean) return SANDBOX_FALLBACK_MDI_PATH;
  if (SANDBOX_MDI_PATHS[clean]) return SANDBOX_MDI_PATHS[clean];
  if (clean.endsWith("-outline")) {
    const base = clean.slice(0, -8);
    if (SANDBOX_MDI_PATHS[base]) return SANDBOX_MDI_PATHS[base];
  } else if (SANDBOX_MDI_PATHS[`${clean}-outline`]) {
    return SANDBOX_MDI_PATHS[`${clean}-outline`];
  }
  return SANDBOX_FALLBACK_MDI_PATH;
}

function inferSandboxEntityIcon(entityId, stateObj) {
  const explicit = stateObj?.attributes?.icon;
  if (explicit && SANDBOX_MDI_PATHS[explicit]) return explicit;
  const domain = String(entityId || "").split(".")[0];
  const dc = String(stateObj?.attributes?.device_class || "").toLowerCase();
  if (domain === "light") return "mdi:ceiling-light";
  if (domain === "weather") return "mdi:weather-partly-cloudy";
  if (domain === "sun") return "mdi:white-balance-sunny";
  if (domain === "climate" || dc === "temperature") return "mdi:thermometer";
  if (domain === "media_player") return "mdi:speaker-wireless";
  if (domain === "binary_sensor" || dc === "occupancy" || dc === "motion") return "mdi:motion-sensor";
  if (dc === "power") return "mdi:flash";
  if (dc === "energy") return "mdi:solar-power";
  if (dc === "humidity") return "mdi:water-percent";
  if (dc === "battery") return "mdi:battery-high";
  return "mdi:gauge";
}

function renderSandboxMdiSvg(iconName) {
  const path = resolveSandboxMdiPath(iconName || "mdi:gauge");
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
}

function formatSandboxEntityPreview(hass, stateObj) {
  if (!stateObj) return "";
  const domain = String(stateObj.entity_id || "").split(".")[0];
  const attrs = stateObj.attributes || {};
  const unit = attrs.unit_of_measurement || attrs.temperature_unit || "";
  if (domain === "climate" && attrs.current_temperature !== undefined) {
    return `${attrs.current_temperature} ${unit || hass?.config?.unit_system?.temperature || "°C"}`;
  }
  if (domain === "weather" && attrs.temperature !== undefined) {
    return `${stateObj.state} · ${attrs.temperature}${unit || "°C"}`;
  }
  if (domain === "light") {
    if (stateObj.state === "on" && attrs.brightness !== undefined) {
      return `on · ${Math.round((Number(attrs.brightness) / 255) * 100)}%`;
    }
    return String(stateObj.state || "");
  }
  if (domain === "sun" && attrs.elevation !== undefined) {
    return `${attrs.elevation}°`;
  }
  if (typeof hass?.formatEntityState === "function") {
    try {
      return hass.formatEntityState(stateObj);
    } catch (_) {}
  }
  return unit ? `${stateObj.state} ${unit}` : String(stateObj.state ?? "");
}

const SANDBOX_COMBO_STYLES = `
  :host {
    display: block;
    width: 100%;
    box-sizing: border-box;
    font-family: var(--ha-font-family-body, system-ui, -apple-system, sans-serif);
    color: var(--primary-text-color, #212121);
  }
  .sbx-picker-label {
    display: block;
    font-size: 12px;
    font-weight: 500;
    color: var(--secondary-text-color, #616161);
    margin-bottom: 4px;
  }
  .sbx-picker-label[hidden] {
    display: none;
  }
  .sbx-combo {
    position: relative;
    width: 100%;
  }
  .sbx-combo-wrap {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
  }
  input[type="text"],
  input[type="number"],
  textarea,
  select {
    width: 100%;
    box-sizing: border-box;
    padding: 7px 52px 7px 10px;
    border-radius: 8px;
    border: 1px solid var(--input-idle-line-color, var(--divider-color, rgba(0, 0, 0, 0.24)));
    background: var(--ha-card-background, var(--card-background-color, #ffffff));
    color: var(--primary-text-color, #212121);
    font-family: inherit;
    font-size: 12.5px;
    outline: none;
  }
  input[type="number"],
  textarea,
  select {
    padding-inline-end: 10px;
  }
  input:focus,
  textarea:focus,
  select:focus {
    border-color: var(--primary-color, #03a9f4);
  }
  input:focus-visible,
  textarea:focus-visible,
  select:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--primary-color, #03a9f4);
    outline-offset: 2px;
  }
  input:disabled,
  textarea:disabled,
  select:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .sbx-combo-actions {
    position: absolute;
    inset-inline-end: 4px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  .sbx-combo-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--secondary-text-color, #616161);
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
  }
  .sbx-combo-btn:hover {
    background: var(--secondary-background-color, rgba(0, 0, 0, 0.06));
    color: var(--primary-text-color, #212121);
  }
  .sbx-combo-btn[hidden] {
    display: none;
  }
  .sbx-combo-menu {
    display: none;
    position: absolute;
    top: calc(100% + 4px);
    inset-inline: 0;
    max-height: 220px;
    overflow-y: auto;
    z-index: 90;
    padding: 4px;
    border-radius: 9px;
    border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.18)));
    background: var(--ha-card-background, var(--card-background-color, #ffffff));
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
  }
  .sbx-combo-menu[data-open="true"] {
    display: block;
  }
  .sbx-combo-opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;
    color: var(--primary-text-color, #212121);
  }
  .sbx-combo-opt:hover,
  .sbx-combo-opt[data-active="true"] {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 15%, transparent);
  }
  .sbx-combo-opt[data-selected="true"] {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 22%, transparent);
  }
  .sbx-combo-opt-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
  }
  .sbx-combo-opt-icon {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    color: var(--state-icon-color, var(--primary-color, #03a9f4));
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sbx-combo-opt-icon svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }
  .sbx-combo-opt-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .sbx-combo-opt-title {
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sbx-combo-opt-sub {
    font-size: 10.5px;
    color: var(--secondary-text-color, #616161);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sbx-combo-opt-badge {
    font-size: 10.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--secondary-background-color, rgba(0, 0, 0, 0.08));
    color: var(--secondary-text-color, #616161);
    white-space: nowrap;
    flex-shrink: 0;
  }
  .sbx-combo-empty {
    padding: 8px 10px;
    font-size: 11.5px;
    color: var(--secondary-text-color, #616161);
  }
  .sbx-helper {
    margin-top: 3px;
    font-size: 11px;
    color: var(--secondary-text-color, #616161);
  }
  .sbx-helper[hidden] {
    display: none;
  }
`;

if (!customElements.get("ha-card")) {
  class ForgeSandboxHaCard extends HTMLElement {
    static get observedAttributes() {
      return ["header", "outlined"];
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `
        <style>
          :host {
            background: var(--ha-card-background, var(--card-background-color, #ffffff));
            box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0, 0, 0, 0.08));
            box-sizing: border-box;
            border-radius: var(--ha-card-border-radius, 12px);
            color: var(--primary-text-color, #212121);
            display: block;
            transition: all 0.2s ease-out;
            position: relative;
            border-width: var(--ha-card-border-width, 1px);
            border-style: solid;
            border-color: var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.12)));
          }
          .card-header {
            color: var(--ha-card-header-color, var(--primary-text-color, #212121));
            font-family: var(--ha-card-header-font-family, inherit);
            font-size: var(--ha-card-header-font-size, 22px);
            font-weight: 500;
            letter-spacing: -0.012em;
            line-height: 28px;
            padding: 16px 16px 8px;
            display: none;
          }
          :host([header]) .card-header {
            display: block;
          }
        </style>
        <div class="card-header" part="header"></div>
        <slot></slot>
      `;
    }

    connectedCallback() {
      this._syncHeader();
    }

    attributeChangedCallback() {
      this._syncHeader();
    }

    _syncHeader() {
      const el = this.shadowRoot?.querySelector(".card-header");
      if (!el) return;
      const text = this.getAttribute("header") || "";
      el.textContent = text;
      el.style.display = text ? "block" : "none";
    }
  }
  customElements.define("ha-card", ForgeSandboxHaCard);
}

if (!customElements.get("ha-icon")) {
  class ForgeSandboxHaIcon extends HTMLElement {
    static get isForgeSandboxShim() {
      return true;
    }

    static get observedAttributes() {
      return ["icon"];
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._icon = "";
      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--mdc-icon-size, 24px);
            height: var(--mdc-icon-size, 24px);
            line-height: 0;
            vertical-align: middle;
          }
          svg {
            width: 100%;
            height: 100%;
            display: block;
            fill: currentColor;
          }
        </style>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg>
      `;
      this._pathEl = this.shadowRoot.querySelector("path");
    }

    connectedCallback() {
      this._syncIcon();
    }

    attributeChangedCallback() {
      this._syncIcon();
    }

    set icon(val) {
      const next = val ? String(val) : "";
      this._icon = next;
      if (this.getAttribute("icon") !== next) {
        if (next) {
          this.setAttribute("icon", next);
        } else {
          this.removeAttribute("icon");
        }
      } else {
        this._syncIcon();
      }
    }

    get icon() {
      return this._icon || this.getAttribute("icon") || "";
    }

    _syncIcon() {
      if (!this._pathEl) return;
      const name = this._icon || this.getAttribute("icon") || "";
      this._pathEl.setAttribute("d", resolveSandboxMdiPath(name));
    }
  }
  customElements.define("ha-icon", ForgeSandboxHaIcon);
}

if (!customElements.get("hui-panel-view")) {
  class ForgeSandboxPanelView extends HTMLElement {
    constructor() {
      super();
      this.isPanel = true;
    }
  }
  customElements.define("hui-panel-view", ForgeSandboxPanelView);
}

if (!customElements.get("ha-entity-picker")) {
  class ForgeSandboxHaEntityPicker extends HTMLElement {
    static get isForgeSandboxShim() {
      return true;
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._value = "";
      this._label = "";
      this._placeholder = "Search or select entity...";
      this._helper = "";
      this._disabled = false;
      this._required = false;
      this._allowCustomEntity = true;
      this._includeDomains = null;
      this._excludeDomains = null;
      this._includeDeviceClasses = null;
      this._entityFilter = null;
      this._isOpen = false;
      this._isFiltering = false;
      this._activeIdx = -1;
      this._options = [];
      this._buildDOM();
    }

    set hass(v) {
      this._hass = v;
      if (this._isOpen) this._renderOptions();
    }
    get hass() {
      return this._hass;
    }

    set value(v) {
      this._value = v === null || v === undefined ? "" : String(v);
      this._syncInput();
    }
    get value() {
      return this._value;
    }

    set label(v) {
      this._label = v ? String(v) : "";
      this._syncMeta();
    }
    get label() {
      return this._label;
    }

    set placeholder(v) {
      this._placeholder = v ? String(v) : "Search or select entity...";
      this._syncMeta();
    }
    get placeholder() {
      return this._placeholder;
    }

    set helper(v) {
      this._helper = v ? String(v) : "";
      this._syncMeta();
    }
    get helper() {
      return this._helper;
    }

    set disabled(v) {
      this._disabled = Boolean(v);
      this._syncMeta();
    }
    get disabled() {
      return this._disabled;
    }

    set required(v) {
      this._required = Boolean(v);
    }
    get required() {
      return this._required;
    }

    set allowCustomEntity(v) {
      this._allowCustomEntity = v !== false;
    }
    get allowCustomEntity() {
      return this._allowCustomEntity;
    }

    set includeDomains(v) {
      this._includeDomains = Array.isArray(v) ? v : v ? [String(v)] : null;
      if (this._isOpen) this._renderOptions();
    }
    get includeDomains() {
      return this._includeDomains;
    }

    set excludeDomains(v) {
      this._excludeDomains = Array.isArray(v) ? v : v ? [String(v)] : null;
      if (this._isOpen) this._renderOptions();
    }
    get excludeDomains() {
      return this._excludeDomains;
    }

    set includeDeviceClasses(v) {
      this._includeDeviceClasses = Array.isArray(v) ? v : v ? [String(v)] : null;
      if (this._isOpen) this._renderOptions();
    }
    get includeDeviceClasses() {
      return this._includeDeviceClasses;
    }

    set entityFilter(fn) {
      this._entityFilter = typeof fn === "function" ? fn : null;
      if (this._isOpen) this._renderOptions();
    }
    get entityFilter() {
      return this._entityFilter;
    }

    _buildDOM() {
      this.shadowRoot.innerHTML = `
        <style>${SANDBOX_COMBO_STYLES}</style>
        <label class="sbx-picker-label" hidden></label>
        <div class="sbx-combo">
          <div class="sbx-combo-wrap">
            <input
              type="text"
              role="combobox"
              autocomplete="off"
              spellcheck="false"
              aria-autocomplete="list"
              aria-expanded="false"
              aria-label="Entity"
            />
            <div class="sbx-combo-actions">
              <button type="button" class="sbx-combo-btn" data-role="clear" aria-label="Clear entity" tabindex="-1" hidden>&times;</button>
              <button type="button" class="sbx-combo-btn" data-role="toggle" aria-label="Toggle entity list" tabindex="-1">&#9662;</button>
            </div>
          </div>
          <div class="sbx-combo-menu" role="listbox" data-open="false"></div>
        </div>
        <div class="sbx-helper" hidden></div>
      `;

      this._labelEl = this.shadowRoot.querySelector(".sbx-picker-label");
      this._inputEl = this.shadowRoot.querySelector("input");
      this._clearBtn = this.shadowRoot.querySelector('[data-role="clear"]');
      this._toggleBtn = this.shadowRoot.querySelector('[data-role="toggle"]');
      this._menuEl = this.shadowRoot.querySelector(".sbx-combo-menu");
      this._helperEl = this.shadowRoot.querySelector(".sbx-helper");

      this._syncMeta();
      this._syncInput();

      this._inputEl.addEventListener("focus", () => {
        if (!this._disabled) this._openMenu(false);
      });
      this._inputEl.addEventListener("click", () => {
        if (!this._disabled && !this._isOpen) this._openMenu(false);
      });
      this._inputEl.addEventListener("input", () => {
        const trimmed = this._inputEl.value.trim();
        this._clearBtn.hidden = !trimmed || this._disabled;
        this._activeIdx = 0;
        this._openMenu(true);
        if (trimmed === "") {
          this._commit("");
        } else if (this._hass?.states?.[trimmed]) {
          this._commit(trimmed, false);
        }
      });
      this._inputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          if (!this._isOpen) this._openMenu(this._isFiltering);
          if (this._options.length > 0) {
            this._activeIdx = (this._activeIdx + 1) % this._options.length;
            this._renderOptions();
            this._menuEl.querySelector(`[data-opt-idx="${this._activeIdx}"]`)?.scrollIntoView({ block: "nearest" });
          }
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          if (!this._isOpen) this._openMenu(this._isFiltering);
          if (this._options.length > 0) {
            this._activeIdx = this._activeIdx <= 0 ? this._options.length - 1 : this._activeIdx - 1;
            this._renderOptions();
            this._menuEl.querySelector(`[data-opt-idx="${this._activeIdx}"]`)?.scrollIntoView({ block: "nearest" });
          }
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          if (this._isOpen && this._activeIdx >= 0 && this._options[this._activeIdx]) {
            this._commit(this._options[this._activeIdx].entityId);
          } else if (this._allowCustomEntity) {
            this._commit(this._inputEl.value.trim());
          }
        } else if (ev.key === "Escape" && this._isOpen) {
          ev.preventDefault();
          ev.stopPropagation();
          this._isFiltering = false;
          this._syncInput();
          this._closeMenu();
        }
      });
      this._inputEl.addEventListener("blur", () => {
        const trimmed = this._inputEl.value.trim();
        const validCustom =
          trimmed === "" ||
          Boolean(this._hass?.states?.[trimmed]) ||
          (this._allowCustomEntity && /^[a-z0-9_]+\.[a-z0-9_]+$/i.test(trimmed));
        this._isFiltering = false;
        this._closeMenu();
        if (trimmed !== this._value && validCustom) {
          this._commit(trimmed);
        } else {
          this._syncInput();
        }
      });

      this._clearBtn.addEventListener("mousedown", (ev) => ev.preventDefault());
      this._clearBtn.addEventListener("click", () => {
        if (this._disabled) return;
        this._commit("");
        this._inputEl.focus();
        this._openMenu(false);
      });

      this._toggleBtn.addEventListener("mousedown", (ev) => ev.preventDefault());
      this._toggleBtn.addEventListener("click", () => {
        if (this._disabled) return;
        if (this._isOpen) {
          this._closeMenu();
        } else {
          this._inputEl.focus();
          this._openMenu(false);
        }
      });
    }

    _syncMeta() {
      if (!this._inputEl) return;
      this._labelEl.textContent = this._label;
      this._labelEl.hidden = !this._label;
      this._inputEl.placeholder = this._placeholder;
      this._inputEl.ariaLabel = this._label || "Entity";
      this._inputEl.disabled = this._disabled;
      this._toggleBtn.disabled = this._disabled;
      this._helperEl.textContent = this._helper;
      this._helperEl.hidden = !this._helper;
      this._clearBtn.hidden = !this._value || this._disabled;
    }

    _syncInput() {
      if (!this._inputEl) return;
      if (this.shadowRoot.activeElement !== this._inputEl || !this._isFiltering) {
        this._inputEl.value = this._value;
      }
      this._clearBtn.hidden = !(this._inputEl.value || this._value) || this._disabled;
    }

    _getMatchingEntities() {
      const states = this._hass?.states || {};
      const incDom = this._includeDomains ? new Set(this._includeDomains.map((d) => String(d).toLowerCase())) : null;
      const excDom = this._excludeDomains ? new Set(this._excludeDomains.map((d) => String(d).toLowerCase())) : null;
      const incDc = this._includeDeviceClasses
        ? new Set(this._includeDeviceClasses.map((d) => String(d).toLowerCase()))
        : null;
      const needle = this._isFiltering ? this._inputEl.value.trim().toLowerCase() : "";

      const list = [];
      for (const [entityId, st] of Object.entries(states)) {
        if (!entityId || !st) continue;
        const domain = entityId.split(".")[0].toLowerCase();
        if (incDom && !incDom.has(domain)) continue;
        if (excDom && excDom.has(domain)) continue;
        const dc = String(st.attributes?.device_class || "").toLowerCase();
        if (incDc && !incDc.has(dc)) continue;
        if (this._entityFilter && !this._entityFilter(st)) continue;

        const friendly =
          st.attributes?.friendly_name ||
          entityId
            .split(".")[1]
            .replace(/_/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
        const badge = formatSandboxEntityPreview(this._hass, st);
        const unit = st.attributes?.unit_of_measurement || st.attributes?.temperature_unit || "";

        if (needle) {
          const hay = `${entityId} ${friendly} ${domain} ${dc} ${unit} ${badge}`.toLowerCase();
          if (!hay.includes(needle)) continue;
        }

        list.push({
          entityId,
          friendly,
          icon: inferSandboxEntityIcon(entityId, st),
          badge,
        });
      }

      list.sort((a, b) => a.friendly.localeCompare(b.friendly));
      return list;
    }

    _renderOptions() {
      this._options = this._getMatchingEntities();
      if (this._activeIdx >= this._options.length) {
        this._activeIdx = this._options.length - 1;
      }
      if (this._options.length === 0) {
        this._menuEl.innerHTML = `<div class="sbx-combo-empty">No matching entities — press Enter to use custom ID.</div>`;
        return;
      }
      this._menuEl.innerHTML = this._options
        .map(
          (opt, idx) => `
            <div
              class="sbx-combo-opt"
              role="option"
              data-opt-idx="${idx}"
              data-entity-option="${escapeSandboxHtml(opt.entityId)}"
              data-active="${idx === this._activeIdx}"
              data-selected="${opt.entityId === this._value}"
              aria-selected="${opt.entityId === this._value}"
            >
              <div class="sbx-combo-opt-left">
                <span class="sbx-combo-opt-icon">${renderSandboxMdiSvg(opt.icon)}</span>
                <div class="sbx-combo-opt-text">
                  <span class="sbx-combo-opt-title">${escapeSandboxHtml(opt.friendly)}</span>
                  <span class="sbx-combo-opt-sub">${escapeSandboxHtml(opt.entityId)}</span>
                </div>
              </div>
              ${opt.badge ? `<span class="sbx-combo-opt-badge">${escapeSandboxHtml(opt.badge)}</span>` : ""}
            </div>
          `
        )
        .join("");

      for (const optEl of this._menuEl.querySelectorAll(".sbx-combo-opt")) {
        const selectOpt = (ev) => {
          ev.preventDefault();
          const chosen = this._options[Number(optEl.dataset.optIdx)];
          if (chosen) this._commit(chosen.entityId);
        };
        optEl.addEventListener("mousedown", selectOpt);
        optEl.addEventListener("click", selectOpt);
      }
    }

    _openMenu(filtering) {
      this._isOpen = true;
      this._isFiltering = Boolean(filtering);
      this._menuEl.dataset.open = "true";
      this._inputEl.setAttribute("aria-expanded", "true");
      this._renderOptions();
    }

    _closeMenu() {
      this._isOpen = false;
      this._activeIdx = -1;
      this._menuEl.dataset.open = "false";
      this._inputEl.setAttribute("aria-expanded", "false");
    }

    _commit(nextVal, shouldClose = true) {
      const clean = String(nextVal ?? "").trim();
      const changed = clean !== this._value;
      this._value = clean;
      if (shouldClose) {
        this._isFiltering = false;
        this._syncInput();
        this._closeMenu();
      } else {
        this._clearBtn.hidden = !clean || this._disabled;
      }
      if (changed) {
        this.dispatchEvent(
          new CustomEvent("value-changed", {
            detail: { value: clean },
            bubbles: true,
            composed: true,
          })
        );
      }
    }
  }
  customElements.define("ha-entity-picker", ForgeSandboxHaEntityPicker);
}

if (!customElements.get("ha-icon-picker")) {
  class ForgeSandboxHaIconPicker extends HTMLElement {
    static get isForgeSandboxShim() {
      return true;
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._value = "";
      this._label = "";
      this._placeholder = "mdi:gauge";
      this._disabled = false;
      this._isOpen = false;
      this._isFiltering = false;
      this._activeIdx = -1;
      this._options = [];
      this._buildDOM();
    }

    set hass(v) {
      this._hass = v;
    }
    get hass() {
      return this._hass;
    }

    set value(v) {
      this._value = v === null || v === undefined ? "" : String(v);
      this._syncInput();
    }
    get value() {
      return this._value;
    }

    set label(v) {
      this._label = v ? String(v) : "";
      this._syncMeta();
    }
    get label() {
      return this._label;
    }

    set placeholder(v) {
      this._placeholder = v ? String(v) : "mdi:gauge";
      this._syncMeta();
    }
    get placeholder() {
      return this._placeholder;
    }

    set disabled(v) {
      this._disabled = Boolean(v);
      this._syncMeta();
    }
    get disabled() {
      return this._disabled;
    }

    _buildDOM() {
      this.shadowRoot.innerHTML = `
        <style>${SANDBOX_COMBO_STYLES}</style>
        <label class="sbx-picker-label" hidden></label>
        <div class="sbx-combo">
          <div class="sbx-combo-wrap">
            <input
              type="text"
              role="combobox"
              autocomplete="off"
              spellcheck="false"
              aria-autocomplete="list"
              aria-expanded="false"
              aria-label="Icon"
            />
            <div class="sbx-combo-actions">
              <button type="button" class="sbx-combo-btn" data-role="clear" aria-label="Clear icon" tabindex="-1" hidden>&times;</button>
              <button type="button" class="sbx-combo-btn" data-role="toggle" aria-label="Toggle icon list" tabindex="-1">&#9662;</button>
            </div>
          </div>
          <div class="sbx-combo-menu" role="listbox" data-open="false"></div>
        </div>
      `;

      this._labelEl = this.shadowRoot.querySelector(".sbx-picker-label");
      this._inputEl = this.shadowRoot.querySelector("input");
      this._clearBtn = this.shadowRoot.querySelector('[data-role="clear"]');
      this._toggleBtn = this.shadowRoot.querySelector('[data-role="toggle"]');
      this._menuEl = this.shadowRoot.querySelector(".sbx-combo-menu");

      this._syncMeta();
      this._syncInput();

      this._inputEl.addEventListener("focus", () => {
        if (!this._disabled) this._openMenu(false);
      });
      this._inputEl.addEventListener("click", () => {
        if (!this._disabled && !this._isOpen) this._openMenu(false);
      });
      this._inputEl.addEventListener("input", () => {
        const trimmed = this._inputEl.value.trim();
        this._clearBtn.hidden = !trimmed || this._disabled;
        this._activeIdx = 0;
        this._openMenu(true);
        if (trimmed === "") {
          this._commit("");
        } else if (SANDBOX_MDI_PATHS[trimmed]) {
          this._commit(trimmed, false);
        }
      });
      this._inputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          if (!this._isOpen) this._openMenu(this._isFiltering);
          if (this._options.length > 0) {
            this._activeIdx = (this._activeIdx + 1) % this._options.length;
            this._renderOptions();
          }
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          if (!this._isOpen) this._openMenu(this._isFiltering);
          if (this._options.length > 0) {
            this._activeIdx = this._activeIdx <= 0 ? this._options.length - 1 : this._activeIdx - 1;
            this._renderOptions();
          }
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          if (this._isOpen && this._activeIdx >= 0 && this._options[this._activeIdx]) {
            this._commit(this._options[this._activeIdx]);
          } else {
            this._commit(this._inputEl.value.trim());
          }
        } else if (ev.key === "Escape" && this._isOpen) {
          ev.preventDefault();
          ev.stopPropagation();
          this._isFiltering = false;
          this._syncInput();
          this._closeMenu();
        }
      });
      this._inputEl.addEventListener("blur", () => {
        const trimmed = this._inputEl.value.trim();
        const valid = trimmed === "" || /^mdi:[a-z0-9-]+$/i.test(trimmed);
        this._isFiltering = false;
        this._closeMenu();
        if (trimmed !== this._value && valid) {
          this._commit(trimmed);
        } else {
          this._syncInput();
        }
      });

      this._clearBtn.addEventListener("mousedown", (ev) => ev.preventDefault());
      this._clearBtn.addEventListener("click", () => {
        if (this._disabled) return;
        this._commit("");
        this._inputEl.focus();
        this._openMenu(false);
      });

      this._toggleBtn.addEventListener("mousedown", (ev) => ev.preventDefault());
      this._toggleBtn.addEventListener("click", () => {
        if (this._disabled) return;
        if (this._isOpen) this._closeMenu();
        else {
          this._inputEl.focus();
          this._openMenu(false);
        }
      });
    }

    _syncMeta() {
      if (!this._inputEl) return;
      this._labelEl.textContent = this._label;
      this._labelEl.hidden = !this._label;
      this._inputEl.placeholder = this._placeholder;
      this._inputEl.ariaLabel = this._label || "Icon";
      this._inputEl.disabled = this._disabled;
      this._toggleBtn.disabled = this._disabled;
      this._clearBtn.hidden = !this._value || this._disabled;
    }

    _syncInput() {
      if (!this._inputEl) return;
      if (this.shadowRoot.activeElement !== this._inputEl || !this._isFiltering) {
        this._inputEl.value = this._value;
      }
      this._clearBtn.hidden = !(this._inputEl.value || this._value) || this._disabled;
    }

    _renderOptions() {
      const needle = this._isFiltering ? this._inputEl.value.trim().toLowerCase() : "";
      this._options = Object.keys(SANDBOX_MDI_PATHS).filter(
        (iconId) => !needle || iconId.toLowerCase().includes(needle)
      );
      if (this._activeIdx >= this._options.length) {
        this._activeIdx = this._options.length - 1;
      }
      if (this._options.length === 0) {
        this._menuEl.innerHTML = `<div class="sbx-combo-empty">No matching built-in icons — press Enter to use custom mdi:* name.</div>`;
        return;
      }
      this._menuEl.innerHTML = this._options
        .map(
          (iconId, idx) => `
            <div
              class="sbx-combo-opt"
              role="option"
              data-opt-idx="${idx}"
              data-icon-option="${escapeSandboxHtml(iconId)}"
              data-active="${idx === this._activeIdx}"
              data-selected="${iconId === this._value}"
              aria-selected="${iconId === this._value}"
            >
              <div class="sbx-combo-opt-left">
                <span class="sbx-combo-opt-icon">${renderSandboxMdiSvg(iconId)}</span>
                <div class="sbx-combo-opt-text">
                  <span class="sbx-combo-opt-title">${escapeSandboxHtml(iconId)}</span>
                </div>
              </div>
            </div>
          `
        )
        .join("");

      for (const optEl of this._menuEl.querySelectorAll(".sbx-combo-opt")) {
        const selectOpt = (ev) => {
          ev.preventDefault();
          const chosen = this._options[Number(optEl.dataset.optIdx)];
          if (chosen) this._commit(chosen);
        };
        optEl.addEventListener("mousedown", selectOpt);
        optEl.addEventListener("click", selectOpt);
      }
    }

    _openMenu(filtering) {
      this._isOpen = true;
      this._isFiltering = Boolean(filtering);
      this._menuEl.dataset.open = "true";
      this._inputEl.setAttribute("aria-expanded", "true");
      this._renderOptions();
    }

    _closeMenu() {
      this._isOpen = false;
      this._activeIdx = -1;
      this._menuEl.dataset.open = "false";
      this._inputEl.setAttribute("aria-expanded", "false");
    }

    _commit(nextVal, shouldClose = true) {
      const clean = String(nextVal ?? "").trim();
      const changed = clean !== this._value;
      this._value = clean;
      if (shouldClose) {
        this._isFiltering = false;
        this._syncInput();
        this._closeMenu();
      } else {
        this._clearBtn.hidden = !clean || this._disabled;
      }
      if (changed) {
        this.dispatchEvent(
          new CustomEvent("value-changed", {
            detail: { value: clean },
            bubbles: true,
            composed: true,
          })
        );
      }
    }
  }
  customElements.define("ha-icon-picker", ForgeSandboxHaIconPicker);
}

if (!customElements.get("ha-selector")) {
  class ForgeSandboxHaSelector extends HTMLElement {
    static get isForgeSandboxShim() {
      return true;
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._selector = null;
      this._value = undefined;
      this._label = "";
      this._helper = "";
      this._disabled = false;
      this._required = false;
      this._innerEl = null;
      this._renderedKindSig = "";
    }

    set hass(v) {
      this._hass = v;
      if (this._innerEl && "hass" in this._innerEl) {
        this._innerEl.hass = v;
      }
    }
    get hass() {
      return this._hass;
    }

    set selector(v) {
      this._selector = v && typeof v === "object" ? v : {};
      this._renderSelector();
    }
    get selector() {
      return this._selector;
    }

    set value(v) {
      this._value = v;
      this._syncValue();
    }
    get value() {
      return this._value;
    }

    set label(v) {
      this._label = v ? String(v) : "";
      this._syncProps();
    }
    get label() {
      return this._label;
    }

    set helper(v) {
      this._helper = v ? String(v) : "";
      this._syncProps();
    }
    get helper() {
      return this._helper;
    }

    set disabled(v) {
      this._disabled = Boolean(v);
      this._syncProps();
    }
    get disabled() {
      return this._disabled;
    }

    set required(v) {
      this._required = Boolean(v);
    }
    get required() {
      return this._required;
    }

    _emit(nextValue) {
      this._value = nextValue;
      this.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value: nextValue },
          bubbles: true,
          composed: true,
        })
      );
    }

    _renderSelector() {
      const sel = this._selector || {};
      const kind = Object.keys(sel)[0] || "text";
      const spec = sel[kind] && typeof sel[kind] === "object" ? sel[kind] : {};
      const sig = `${kind}:${JSON.stringify(spec)}`;
      if (sig === this._renderedKindSig && this._innerEl) {
        this._syncProps();
        this._syncValue();
        return;
      }
      this._renderedKindSig = sig;
      this.shadowRoot.innerHTML = `<style>${SANDBOX_COMBO_STYLES}</style>`;
      this._innerEl = null;

      if (kind === "entity") {
        const picker = document.createElement("ha-entity-picker");
        const domFilter = spec.domain ?? spec.include_domains ?? spec.filter?.domain ?? null;
        const excFilter = spec.exclude_domains ?? null;
        const dcFilter = spec.device_class ?? spec.filter?.device_class ?? null;
        if (domFilter) picker.includeDomains = domFilter;
        if (excFilter) picker.excludeDomains = excFilter;
        if (dcFilter) picker.includeDeviceClasses = dcFilter;
        picker.hass = this._hass;
        picker.addEventListener("value-changed", (ev) => {
          ev.stopPropagation();
          this._emit(ev.detail?.value ?? "");
        });
        this._innerEl = picker;
        this.shadowRoot.appendChild(picker);
      } else if (kind === "icon") {
        const picker = document.createElement("ha-icon-picker");
        if (spec.placeholder) picker.placeholder = spec.placeholder;
        picker.hass = this._hass;
        picker.addEventListener("value-changed", (ev) => {
          ev.stopPropagation();
          this._emit(ev.detail?.value ?? "");
        });
        this._innerEl = picker;
        this.shadowRoot.appendChild(picker);
      } else if (kind === "boolean") {
        const wrap = document.createElement("label");
        wrap.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;cursor:pointer;";
        const span = document.createElement("span");
        span.dataset.role = "lbl";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.style.cssText = "width:17px;height:17px;accent-color:var(--primary-color,#03a9f4);";
        cb.addEventListener("change", () => this._emit(cb.checked));
        wrap.append(span, cb);
        this._innerEl = cb;
        this.shadowRoot.appendChild(wrap);
      } else if (kind === "number") {
        const lbl = document.createElement("label");
        lbl.className = "sbx-picker-label";
        const inp = document.createElement("input");
        inp.type = spec.mode === "slider" && spec.min !== undefined && spec.max !== undefined ? "range" : "number";
        if (spec.min !== undefined) inp.min = String(spec.min);
        if (spec.max !== undefined) inp.max = String(spec.max);
        if (spec.step !== undefined) inp.step = String(spec.step);
        inp.addEventListener("input", () => {
          const n = Number(inp.value);
          if (Number.isFinite(n)) this._emit(n);
        });
        this._innerEl = inp;
        this.shadowRoot.append(lbl, inp);
      } else if (kind === "select") {
        const lbl = document.createElement("label");
        lbl.className = "sbx-picker-label";
        const selEl = document.createElement("select");
        for (const opt of spec.options || []) {
          const o = document.createElement("option");
          if (opt && typeof opt === "object") {
            o.value = String(opt.value ?? "");
            o.textContent = String(opt.label ?? opt.value ?? "");
          } else {
            o.value = String(opt);
            o.textContent = String(opt);
          }
          selEl.appendChild(o);
        }
        selEl.addEventListener("change", () => this._emit(selEl.value));
        this._innerEl = selEl;
        this.shadowRoot.append(lbl, selEl);
      } else if (kind === "color_rgb") {
        const lbl = document.createElement("label");
        lbl.className = "sbx-picker-label";
        const inp = document.createElement("input");
        inp.type = "color";
        inp.style.cssText = "width:44px;height:30px;padding:0;border-radius:6px;";
        inp.addEventListener("input", () => {
          const hex = inp.value.replace(/^#/, "");
          const rgb = [
            parseInt(hex.slice(0, 2), 16) || 0,
            parseInt(hex.slice(2, 4), 16) || 0,
            parseInt(hex.slice(4, 6), 16) || 0,
          ];
          this._emit(rgb);
        });
        this._innerEl = inp;
        this.shadowRoot.append(lbl, inp);
      } else {
        const lbl = document.createElement("label");
        lbl.className = "sbx-picker-label";
        const inp = spec.multiline ? document.createElement("textarea") : document.createElement("input");
        if (!spec.multiline) inp.type = spec.type || "text";
        inp.addEventListener("input", () => this._emit(inp.value));
        this._innerEl = inp;
        this.shadowRoot.append(lbl, inp);
      }

      this._syncProps();
      this._syncValue();
    }

    _syncProps() {
      if (!this._innerEl) return;
      if (this._innerEl.tagName === "HA-ENTITY-PICKER" || this._innerEl.tagName === "HA-ICON-PICKER") {
        this._innerEl.label = this._label;
        this._innerEl.disabled = this._disabled;
        if ("helper" in this._innerEl) this._innerEl.helper = this._helper;
        return;
      }
      const inlineLbl = this.shadowRoot.querySelector('[data-role="lbl"]');
      if (inlineLbl) inlineLbl.textContent = this._label;
      const blockLbl = this.shadowRoot.querySelector(".sbx-picker-label");
      if (blockLbl) {
        blockLbl.textContent = this._label;
        blockLbl.hidden = !this._label;
      }
      this._innerEl.disabled = this._disabled;
      this._innerEl.ariaLabel = this._label || "Selector";
    }

    _syncValue() {
      if (!this._innerEl) return;
      if (this._innerEl.tagName === "HA-ENTITY-PICKER" || this._innerEl.tagName === "HA-ICON-PICKER") {
        this._innerEl.value = this._value ?? "";
      } else if (this._innerEl.type === "checkbox") {
        this._innerEl.checked = Boolean(this._value);
      } else if (this._innerEl.type === "color" && Array.isArray(this._value)) {
        const [r = 3, g = 169, b = 244] = this._value;
        this._innerEl.value = `#${[r, g, b].map((n) => Math.max(0, Math.min(255, Number(n) || 0)).toString(16).padStart(2, "0")).join("")}`;
      } else if (this.shadowRoot.activeElement !== this._innerEl) {
        this._innerEl.value = this._value === null || this._value === undefined ? "" : String(this._value);
      }
    }
  }
  customElements.define("ha-selector", ForgeSandboxHaSelector);
}

if (typeof window.loadCardHelpers !== "function") {
  window.loadCardHelpers = async () => ({
    createCardElement(cardConfig) {
      const rawType = String(cardConfig?.type || "");
      const tag = rawType.startsWith("custom:") ? rawType.slice(7) : `hui-${rawType}-card`;
      const el = document.createElement(tag);
      if (typeof el.setConfig === "function") {
        el.setConfig(cardConfig);
      }
      return el;
    },
    showAlertDialog(_el, params) {
      console.info("[sandbox-dialog:alert]", params?.title || "", params?.text || "");
    },
    showConfirmationDialog(_el, params) {
      console.info("[sandbox-dialog:confirm]", params?.title || "", params?.text || "");
      return Promise.resolve(true);
    },
    computeCssColor(color) {
      const known = new Set([
        "primary", "accent", "red", "pink", "purple", "deep-purple", "indigo",
        "blue", "light-blue", "cyan", "teal", "green", "light-green", "lime",
        "yellow", "amber", "orange", "deep-orange", "brown", "grey", "blue-grey",
      ]);
      return known.has(String(color)) ? `var(--${color}-color)` : String(color || "");
    },
    computeCssVariableName(color) {
      return `--${String(color || "primary")}-color`;
    },
  });
}

/* -------------------------------------------------------------------------- */
/* 2. Seed 5 Fake Entity Domains & Registry Context                           */
/* -------------------------------------------------------------------------- */

const USERS = {
  admin: {
    id: "sbx_user_admin_01",
    name: "Alex (Admin)",
    is_owner: true,
    is_admin: true,
    credentials: [{ auth_provider_type: "homeassistant", auth_provider_id: null }],
    mfa_modules: [],
  },
  member: {
    id: "sbx_user_member_02",
    name: "Sam (Household Member)",
    is_owner: false,
    is_admin: false,
    credentials: [{ auth_provider_type: "homeassistant", auth_provider_id: null }],
    mfa_modules: [],
  },
  guest: {
    id: "sbx_user_member_03",
    name: "Taylor (Household Member)",
    is_owner: false,
    is_admin: false,
    credentials: [{ auth_provider_type: "homeassistant", auth_provider_id: null }],
    mfa_modules: [],
  },
};

function buildDefaultFakeStates(extraEntities = {}) {
  const ts = nowIso();
  const makeState = (entity_id, state, attributes) => ({
    entity_id,
    state: String(state),
    attributes: { ...attributes },
    last_changed: ts,
    last_updated: ts,
    context: { id: `sbx_${Math.random().toString(36).slice(2, 10)}`, parent_id: null, user_id: null },
  });

  const base = {
    "light.living_room": makeState("light.living_room", "on", {
      friendly_name: "Living Room Light",
      icon: "mdi:ceiling-light",
      supported_color_modes: ["hs", "brightness"],
      color_mode: "hs",
      brightness: 196,
      hs_color: [199, 78],
      rgb_color: [56, 189, 248],
      supported_features: 32,
    }),
    "weather.home": makeState("weather.home", "partlycloudy", {
      friendly_name: "Home Weather",
      temperature: 21.5,
      temperature_unit: "°C",
      humidity: 54,
      pressure: 1015,
      pressure_unit: "hPa",
      wind_speed: 14.2,
      wind_speed_unit: "km/h",
      wind_bearing: 235,
      visibility: 16,
      visibility_unit: "km",
      supported_features: 3,
    }),
    "sun.sun": makeState("sun.sun", "above_horizon", {
      friendly_name: "Sun",
      elevation: 41.8,
      azimuth: 196.4,
      rising: false,
      next_dawn: new Date(Date.now() + 14 * 3600 * 1000).toISOString(),
      next_setting: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
    }),
    "sensor.energy_usage": makeState("sensor.energy_usage", "1.84", {
      friendly_name: "Home Power Load",
      unit_of_measurement: "kW",
      device_class: "power",
      state_class: "measurement",
      icon: "mdi:flash",
    }),
    "binary_sensor.motion_occupancy": makeState("binary_sensor.motion_occupancy", "on", {
      friendly_name: "Living Room Occupancy",
      device_class: "occupancy",
      icon: "mdi:motion-sensor",
    }),
    "climate.living_room": makeState("climate.living_room", "heat_cool", {
      friendly_name: "Living Room Thermostat",
      hvac_modes: ["off", "heat", "cool", "heat_cool"],
      hvac_action: "idle",
      current_temperature: 21.4,
      temperature: 22.0,
      target_temp_low: 20.0,
      target_temp_high: 23.5,
      min_temp: 15,
      max_temp: 30,
      target_temp_step: 0.5,
      unit_of_measurement: "°C",
      supported_features: 3,
    }),
    "media_player.lounge_speaker": makeState("media_player.lounge_speaker", "playing", {
      friendly_name: "Lounge Speaker",
      volume_level: 0.48,
      is_volume_muted: false,
      media_content_type: "music",
      media_title: "Solaris Drift",
      media_artist: "Open Home Ensemble",
      media_duration: 248,
      media_position: 84,
      icon: "mdi:speaker-wireless",
      supported_features: 152463,
    }),
  };

  for (const [entityId, rawSpec] of Object.entries(extraEntities || {})) {
    if (!entityId || !entityId.includes(".") || base[entityId]) continue;
    const domain = entityId.split(".")[0];
    if (rawSpec && typeof rawSpec === "object" && rawSpec.state !== undefined) {
      base[entityId] = makeState(entityId, rawSpec.state, {
        friendly_name:
          rawSpec.attributes?.friendly_name ||
          entityId.split(".")[1].replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        ...(rawSpec.attributes || {}),
      });
    } else if (domain === "weather") {
      base[entityId] = makeState(entityId, "sunny", { ...base["weather.home"].attributes, friendly_name: entityId });
    } else if (domain === "light") {
      base[entityId] = makeState(entityId, "on", { ...base["light.living_room"].attributes, friendly_name: entityId });
    } else if (domain === "climate") {
      base[entityId] = makeState(entityId, "heat", { ...base["climate.living_room"].attributes, friendly_name: entityId });
    } else if (domain === "media_player") {
      base[entityId] = makeState(entityId, "paused", { ...base["media_player.lounge_speaker"].attributes, friendly_name: entityId });
    } else if (domain === "binary_sensor" || domain === "switch") {
      base[entityId] = makeState(entityId, "on", { friendly_name: entityId });
    } else {
      base[entityId] = makeState(entityId, "42", { friendly_name: entityId, unit_of_measurement: "%" });
    }
  }

  return base;
}

function buildForecastEntries(weatherStateObj) {
  const baseTemp = Number(weatherStateObj?.attributes?.temperature ?? 21);
  const condCycle = ["sunny", "partlycloudy", "cloudy", "rainy", "partlycloudy", "sunny"];
  const startCond = String(weatherStateObj?.state || "partlycloudy");
  return Array.from({ length: 6 }, (_, idx) => ({
    datetime: new Date(Date.now() + (idx + 1) * 3 * 3600 * 1000).toISOString(),
    condition: idx === 0 ? startCond : condCycle[idx % condCycle.length],
    temperature: Number((baseTemp + Math.sin(idx) * 2.4).toFixed(1)),
    templow: Number((baseTemp - 4.2 + Math.cos(idx) * 1.2).toFixed(1)),
    precipitation_probability: condCycle[idx % condCycle.length].includes("rain") ? 65 : 10,
    wind_speed: Number((Number(weatherStateObj?.attributes?.wind_speed ?? 12) + idx * 1.1).toFixed(1)),
  }));
}

function createPlaceholderImageDataUri(label = "Media") {
  const safe = String(label).replace(/[<>&"]/g, "").slice(0, 22);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs><rect width="240" height="180" rx="16" fill="url(#g)"/><circle cx="72" cy="64" r="18" fill="#38bdf8" opacity="0.5"/><path d="M24 148l56-48 42 34 36-26 58 40H24z" fill="#e0f2fe" opacity="0.28"/><text x="120" y="102" text-anchor="middle" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="14" font-weight="700">${safe}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* -------------------------------------------------------------------------- */
/* 3. Fake Python Custom Integration Store, WS, Service & Media Runtime       */
/* -------------------------------------------------------------------------- */

class FakePythonIntegrationBackend {
  constructor(config, onLog) {
    this.config = config;
    this.domain = config.domain || "";
    this.slug = config.slug || "";
    this.onLog = onLog;
    this.storageSessionKey = `forge_sbx_store_${this.domain || this.slug}`;
    this.mediaMap = new Map();
    this.subscribers = new Set();
    this.processedOps = [];
    this.state = this._loadOrSeedState();
  }

  _normalizeSeedUserIds(node) {
    const knownUserIds = new Set(Object.values(USERS).map((u) => u.id));
    const remap = (val) => {
      if (!val || typeof val !== "object") return val;
      if (Array.isArray(val)) {
        for (const item of val) remap(item);
        return val;
      }
      if (typeof val.owner_id === "string" && val.owner_id && !knownUserIds.has(val.owner_id)) {
        val.owner_id = USERS.admin.id;
        if ("owner_name" in val) val.owner_name = USERS.admin.name;
      }
      if (typeof val.user_id === "string" && val.user_id && !knownUserIds.has(val.user_id)) {
        val.user_id = USERS.admin.id;
        if ("user_name" in val) val.user_name = USERS.admin.name;
      }
      if (Array.isArray(val.shared_user_ids)) {
        val.shared_user_ids = val.shared_user_ids.filter((id) => knownUserIds.has(id));
      }
      for (const child of Object.values(val)) {
        if (child && typeof child === "object") remap(child);
      }
      return val;
    };
    return remap(node);
  }

  _buildDefaultIntegrationSeed() {
    const seeded = deepClone(this.config.initial_integration_state || null);
    if (seeded && typeof seeded === "object") {
      const normalized = this._normalizeSeedUserIds({
        ...seeded,
        revision: Number(seeded.revision || 1),
        global_settings: { admin_lock: true, admin_control_only: false, ...(seeded.global_settings || {}) },
        card_settings: { ...(seeded.card_settings || {}) },
      });
      return normalized;
    }
    return {
      revision: 1,
      global_settings: { admin_lock: true, admin_control_only: false },
      card_settings: {},
      records: {
        rec_demo_1: {
          id: "rec_demo_1",
          name: "Sample Household Item",
          title: "Sample Household Item",
          checked: false,
          completed: false,
          quantity: 1,
          category: "General",
          owner_id: USERS.admin.id,
          shared_user_ids: [USERS.member.id, USERS.guest.id],
          updated_at: Date.now(),
        },
      },
    };
  }

  _loadOrSeedState() {
    try {
      const raw = window.sessionStorage.getItem(this.storageSessionKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return this._normalizeSeedUserIds(parsed);
        }
      }
    } catch (_) {}
    return this._buildDefaultIntegrationSeed();
  }

  _persist() {
    try {
      window.sessionStorage.setItem(this.storageSessionKey, JSON.stringify(this.state));
    } catch (_) {}
  }

  reset() {
    try {
      window.sessionStorage.removeItem(this.storageSessionKey);
    } catch (_) {}
    this.mediaMap.clear();
    this.processedOps = [];
    this.state = this._buildDefaultIntegrationSeed();
    this._notifySubscribers();
  }

  resolveSignedMediaUrl(filenameOrUrl) {
    const raw = String(filenameOrUrl || "").split("?")[0];
    const fname = raw.split("/").pop() || "";
    if (!fname) return "";
    if (this.mediaMap.has(fname)) {
      return this.mediaMap.get(fname);
    }
    const placeholder = createPlaceholderImageDataUri(fname.slice(0, 8));
    this.mediaMap.set(fname, placeholder);
    return placeholder;
  }

  _signMediaInSnapshot(snapshot) {
    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      if (typeof node.image_id === "string" && node.image_id) {
        node.image_url = this.resolveSignedMediaUrl(node.image_id);
      } else if (typeof node.image_url === "string" && node.image_url.includes(`/api/${this.domain}/image/`)) {
        node.image_url = this.resolveSignedMediaUrl(node.image_url);
      }
      if (node.image && typeof node.image === "object") {
        const imgId = node.image.image_id || node.image.url;
        if (imgId) {
          node.image.url = this.resolveSignedMediaUrl(imgId);
        }
      }
      for (const child of Object.values(node)) {
        if (child && typeof child === "object") visit(child);
      }
    };
    const out = deepClone(snapshot);
    visit(out);
    return out;
  }

  _userCanAccessEntry(user, entry) {
    if (!entry || typeof entry !== "object") return true;
    if (!entry.owner_id) return true;
    const uid = user?.id || "";
    if (!uid) return true;
    if (entry.owner_id === uid) return true;
    return Array.isArray(entry.shared_user_ids) && entry.shared_user_ids.includes(uid);
  }

  getStateForUser(user) {
    const snapshot = this._signMediaInSnapshot(this.state);
    if (user?.id && Array.isArray(snapshot.lists)) {
      snapshot.lists = snapshot.lists.filter((entry) => this._userCanAccessEntry(user, entry));
    }
    return snapshot;
  }

  subscribe(userGetter, callback) {
    const entry = { userGetter, callback };
    this.subscribers.add(entry);
    try {
      callback(this.getStateForUser(userGetter()));
    } catch (_) {}
    return () => {
      this.subscribers.delete(entry);
    };
  }

  _notifySubscribers() {
    for (const sub of Array.from(this.subscribers)) {
      try {
        sub.callback(this.getStateForUser(sub.userGetter()));
      } catch (_) {}
    }
  }

  async uploadImageFromFormData(formData) {
    const file = formData?.get?.("file");
    const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const ext = file?.type === "image/jpeg" ? "jpg" : file?.type === "image/webp" ? "webp" : "png";
    const imageId = `${hex}.${ext}`;
    let dataUri = createPlaceholderImageDataUri(file?.name || "Uploaded");
    if (file && typeof FileReader !== "undefined") {
      dataUri = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || dataUri));
        reader.onerror = () => resolve(dataUri);
        reader.readAsDataURL(file);
      });
    }
    this.mediaMap.set(imageId, dataUri);
    this.onLog("HTTP POST", `/api/${this.domain}/image -> ${imageId} (signed data URI)`);
    return { image_id: imageId, url: dataUri };
  }

  _findPrimaryCollectionKey(payload = {}) {
    const excluded = new Set([
      "global_settings",
      "card_settings",
      "processed_ops",
      "schema_version",
      "revision",
      "updated_at",
      "history",
    ]);
    if (typeof payload.collection === "string" && this.state[payload.collection]) {
      return payload.collection;
    }
    if ((payload.store_id || payload.storeId || payload.list_id || payload.listId) && this.state.lists) {
      return "lists";
    }
    // Prefer arrays (e.g. lists, items, tasks) over empty fallback objects
    for (const [k, v] of Object.entries(this.state)) {
      if (excluded.has(k)) continue;
      if (Array.isArray(v)) return k;
    }
    for (const [k, v] of Object.entries(this.state)) {
      if (excluded.has(k)) continue;
      if (v && typeof v === "object" && Object.keys(v).length > 0) return k;
    }
    for (const [k, v] of Object.entries(this.state)) {
      if (excluded.has(k)) continue;
      if (v && typeof v === "object") return k;
    }
    this.state.records = this.state.records || {};
    return "records";
  }

  _cloneDefaultAislesFromSiblings() {
    if (Array.isArray(this.state.lists)) {
      for (const existing of this.state.lists) {
        if (Array.isArray(existing?.visible_aisles) && existing.visible_aisles.length > 0) {
          const defaults = existing.visible_aisles.filter((a) => a && a.is_default !== false);
          if (defaults.length > 0) return deepClone(defaults);
          return deepClone(existing.visible_aisles);
        }
      }
    }
    return [
      { id: "produce", name: "Produce", is_default: true },
      { id: "bakery", name: "Bakery", is_default: true },
      { id: "meat-seafood", name: "Meat & Seafood", is_default: true },
      { id: "deli", name: "Deli", is_default: true },
      { id: "dairy-eggs", name: "Dairy & Eggs", is_default: true },
      { id: "frozen", name: "Frozen", is_default: true },
      { id: "pantry", name: "Pantry", is_default: true },
      { id: "beverages", name: "Beverages", is_default: true },
      { id: "snacks", name: "Snacks", is_default: true },
      { id: "household", name: "Household", is_default: true },
      { id: "personal-care", name: "Personal Care", is_default: true },
      { id: "uncategorized", name: "Uncategorized", is_default: true },
    ];
  }

  _upsertHistoryEntry(storeObj, item, nowTs) {
    if (!Array.isArray(this.state.history)) return null;
    const cleanName = String(item?.name || "").trim();
    if (!cleanName) return null;
    const key = cleanName.toLowerCase().replace(/\s+/g, " ");
    let entry = this.state.history.find((h) => h && h.key === key);
    if (!entry) {
      entry = {
        key,
        name: cleanName,
        default_aisle_id: item.aisle_id || "uncategorized",
        store_aisle_overrides: {},
        last_description: String(item.description || ""),
        last_quantity: String(item.quantity || "1"),
        image: item.image ? deepClone(item.image) : null,
        last_used: nowTs,
        last_purchased: null,
        purchases: [],
      };
      this.state.history.push(entry);
    } else {
      entry.name = cleanName;
      if (item.aisle_id) {
        entry.default_aisle_id = item.aisle_id;
        if (storeObj?.id) {
          entry.store_aisle_overrides = entry.store_aisle_overrides || {};
          entry.store_aisle_overrides[storeObj.id] = item.aisle_id;
        }
      }
      if (item.description !== undefined) entry.last_description = String(item.description || "");
      if (item.quantity !== undefined) entry.last_quantity = String(item.quantity || "1");
      if (item.image !== undefined) entry.image = item.image ? deepClone(item.image) : null;
      entry.last_used = nowTs;
    }
    return entry;
  }

  _checkMutationPermission(user, lowerAct, payload) {
    const isAdmin = Boolean(user?.is_admin);
    if (isAdmin) return;
    const gs = this.state?.global_settings || {};
    const cardSettingsLocked = Boolean(gs.admin_lock ?? gs.admin_control_only);
    const adminLocked = Boolean(gs.admin_control_only);
    const hasGranularLocks =
      "admin_lock_card_settings" in gs ||
      "admin_lock_global_history" in gs ||
      "admin_lock_inlist_history" in gs ||
      "admin_lock_list_creation" in gs;

    const throwUnauth = (msg = "You do not have permission for this action.") => {
      const err = new Error(msg);
      err.code = "unauthorized";
      throw err;
    };

    if (lowerAct === "update_global_settings" || lowerAct === "set_admin_lock") {
      throwUnauth();
    }
    if (lowerAct === "update_card_settings") {
      if (cardSettingsLocked && (!hasGranularLocks || gs.admin_lock_card_settings !== false)) {
        throwUnauth("Card settings are locked to Home Assistant Administrators.");
      }
      return;
    }
    if (!adminLocked) return;
    if (
      lowerAct === "create_store" ||
      lowerAct === "create_list" ||
      lowerAct === "add_store" ||
      lowerAct === "add_list"
    ) {
      if (gs.admin_lock_list_creation === true) {
        throwUnauth("Creating new lists is locked to Home Assistant Administrators.");
      }
      return;
    }
    if (lowerAct === "update_history" || lowerAct === "delete_history") {
      const isInList = String(payload?.source || "") === "inlist";
      if (isInList && gs.admin_lock_inlist_history === true) {
        throwUnauth("Deleting lookup history is locked to Home Assistant Administrators.");
      }
      if (!isInList && gs.admin_lock_global_history !== false) {
        throwUnauth("Managing household history is locked to Home Assistant Administrators.");
      }
    }
  }

  mutate(user, action, payload = {}, opId = null) {
    if (opId && this.processedOps.includes(opId)) {
      return {
        state: this.getStateForUser(user),
        meta: { deduplicated: true, op_id: opId, revision: this.state.revision || 1 },
      };
    }

    const act = String(action || "").trim();
    const lowerAct = act.toLowerCase();
    this._checkMutationPermission(user, lowerAct, payload);

    let extraMeta = {};

    if (lowerAct === "update_global_settings" || lowerAct === "set_admin_lock") {
      this.state.global_settings = {
        ...(this.state.global_settings || {}),
        ...deepClone(payload),
      };
    } else if (lowerAct === "update_card_settings") {
      const cardType = String(payload.card_type || this.slug || "card");
      const cardId = String(payload.card_id || "default");
      const slotKey = `${cardType}:${cardId}`;
      this.state.card_settings = this.state.card_settings || {};
      this.state.card_settings[slotKey] = {
        card_type: cardType,
        card_id: cardId,
        updated_at: Date.now(),
        settings: deepClone(payload.settings || {}),
        base_config: deepClone(payload.base_config || {}),
      };
    } else if (lowerAct === "upsert_record") {
      const id = String(payload.id || `rec_${Date.now().toString(36)}`);
      this.state.records = this.state.records || {};
      this.state.records[id] = { ...(this.state.records[id] || {}), ...deepClone(payload), id };
    } else if (lowerAct === "delete_record") {
      const id = String(payload.id || "");
      if (this.state.records && id) {
        delete this.state.records[id];
      }
    } else {
      extraMeta = this._applyGenericDomainAction(user, lowerAct, payload) || {};
    }

    this.state.revision = Number(this.state.revision || 1) + 1;
    this.state.updated_at = Date.now();
    if (opId) {
      this.processedOps.push(opId);
      if (this.processedOps.length > 256) this.processedOps.shift();
    }
    this._persist();
    const snapshot = this.getStateForUser(user);
    this._notifySubscribers();
    return { state: snapshot, meta: { revision: this.state.revision, ...extraMeta } };
  }

  _applyGenericDomainAction(user, lowerAct, payload) {
    // Intelligent generic reducer for custom integration domain collections (lists, stores, items, aisles, history, records)
    const nowTs = Date.now();
    const listContainer = this.state.lists;
    let targetListId = payload.store_id || payload.storeId || payload.list_id || payload.listId;

    // Support service-style `store` (name or id) lookup when `store_id` is omitted (e.g. `aisle_flow.add_item`)
    if (!targetListId && payload.store && Array.isArray(listContainer)) {
      const needle = String(payload.store).trim().toLowerCase();
      const matched = listContainer.find(
        (l) => l && (String(l.id || "").toLowerCase() === needle || String(l.name || "").toLowerCase().includes(needle))
      );
      if (matched) targetListId = matched.id;
    }

    // 1. Create list / store
    if (
      lowerAct === "create_store" ||
      lowerAct === "add_store" ||
      lowerAct === "create_list" ||
      lowerAct === "add_list" ||
      lowerAct.includes("create_list") ||
      lowerAct.includes("add_list") ||
      lowerAct.includes("create_store") ||
      lowerAct.includes("add_store")
    ) {
      const id = String(payload.id || payload.store_id || payload.list_id || `list_${nowTs.toString(36)}`);
      const newList = {
        id,
        name: String(payload.name || payload.title || "New List").trim() || "New List",
        icon: String(payload.icon || "mdi:cart-outline").trim() || "mdi:cart-outline",
        owner_id: user?.id || USERS.admin.id,
        owner_name: user?.name || USERS.admin.name,
        shared_user_ids: Array.isArray(payload.shared_user_ids) ? deepClone(payload.shared_user_ids) : [],
        visible_aisles: Array.isArray(payload.visible_aisles)
          ? deepClone(payload.visible_aisles)
          : this._cloneDefaultAislesFromSiblings(),
        hidden_aisles: Array.isArray(payload.hidden_aisles) ? deepClone(payload.hidden_aisles) : [],
        items: Array.isArray(payload.items) ? deepClone(payload.items) : [],
      };
      if (Array.isArray(this.state.lists)) {
        const existingIdx = this.state.lists.findIndex((l) => l && l.id === id);
        if (existingIdx >= 0) {
          this.state.lists[existingIdx] = { ...this.state.lists[existingIdx], ...newList };
        } else {
          this.state.lists.push(newList);
        }
      } else {
        this.state.lists = this.state.lists || [];
        if (Array.isArray(this.state.lists)) {
          this.state.lists.push(newList);
        } else {
          this.state.lists[id] = newList;
        }
      }
      return { store_id: id, list_id: id };
    }

    // 2. Global history mutations
    if (lowerAct === "delete_history" && Array.isArray(this.state.history)) {
      const key = String(payload.key || "").trim().toLowerCase();
      if (key) {
        this.state.history = this.state.history.filter((h) => h && h.key !== key);
      }
      return {};
    }
    if (lowerAct === "update_history" && Array.isArray(this.state.history)) {
      const key = String(payload.key || "").trim().toLowerCase();
      const entry = this.state.history.find((h) => h && h.key === key);
      if (entry) {
        if (payload.name !== undefined) {
          entry.name = String(payload.name).trim() || entry.name;
          entry.key = entry.name.toLowerCase().replace(/\s+/g, " ");
        }
        if (payload.default_aisle_id !== undefined) entry.default_aisle_id = String(payload.default_aisle_id);
        if (payload.last_description !== undefined) entry.last_description = String(payload.last_description);
        if (payload.last_quantity !== undefined) entry.last_quantity = String(payload.last_quantity);
        if (payload.image !== undefined) entry.image = payload.image ? deepClone(payload.image) : null;
      }
      return {};
    }

    // 3. Targeted list / store mutations
    if (listContainer && targetListId) {
      const listObj = Array.isArray(listContainer)
        ? listContainer.find((l) => l && l.id === targetListId)
        : listContainer[targetListId];

      if (listObj) {
        listObj.items = Array.isArray(listObj.items) ? listObj.items : [];

        if (
          lowerAct === "delete_store" ||
          lowerAct === "remove_store" ||
          lowerAct.includes("delete_list") ||
          lowerAct.includes("remove_list")
        ) {
          if (Array.isArray(listContainer)) {
            const idx = listContainer.indexOf(listObj);
            if (idx >= 0) listContainer.splice(idx, 1);
          } else {
            delete listContainer[targetListId];
          }
          return {};
        }

        if (lowerAct === "update_store_meta" || lowerAct === "rename_store" || lowerAct === "rename_list") {
          if (payload.name !== undefined) listObj.name = String(payload.name).trim() || listObj.name;
          if (payload.icon !== undefined) listObj.icon = String(payload.icon).trim() || listObj.icon;
          return {};
        }

        if (lowerAct === "set_store_sharing" || lowerAct === "share_list") {
          listObj.shared_user_ids = Array.isArray(listObj.shared_user_ids) ? listObj.shared_user_ids : [];
          if (Array.isArray(payload.shared_user_ids)) {
            listObj.shared_user_ids = Array.from(new Set(payload.shared_user_ids.map(String).filter(Boolean)));
          } else if (payload.target_user_id) {
            const targetUid = String(payload.target_user_id);
            if (payload.shared) {
              if (!listObj.shared_user_ids.includes(targetUid)) listObj.shared_user_ids.push(targetUid);
            } else {
              listObj.shared_user_ids = listObj.shared_user_ids.filter((id) => id !== targetUid);
            }
          }
          return {};
        }

        if (lowerAct === "leave_store" || lowerAct === "leave_list") {
          if (Array.isArray(listObj.shared_user_ids) && user?.id) {
            listObj.shared_user_ids = listObj.shared_user_ids.filter((id) => id !== user.id);
          }
          return {};
        }

        // Aisle management actions
        if (lowerAct === "add_aisle") {
          listObj.visible_aisles = Array.isArray(listObj.visible_aisles) ? listObj.visible_aisles : [];
          const newAisle = {
            id: String(payload.aisle_id || payload.id || `aisle_${nowTs.toString(36)}`),
            name: String(payload.name || "Custom Aisle").trim() || "Custom Aisle",
            is_default: false,
          };
          const uncatIdx = listObj.visible_aisles.findIndex((a) => a && a.id === "uncategorized");
          if (uncatIdx >= 0) {
            listObj.visible_aisles.splice(uncatIdx, 0, newAisle);
          } else {
            listObj.visible_aisles.push(newAisle);
          }
          return {};
        }
        if (lowerAct === "rename_aisle") {
          const aid = String(payload.aisle_id || payload.id || "");
          const target = [...(listObj.visible_aisles || []), ...(listObj.hidden_aisles || [])].find(
            (a) => a && a.id === aid
          );
          if (target && payload.name) target.name = String(payload.name).trim() || target.name;
          return {};
        }
        if (lowerAct === "reorder_aisles" && Array.isArray(payload.order) && Array.isArray(listObj.visible_aisles)) {
          const byId = new Map(listObj.visible_aisles.map((a) => [a.id, a]));
          const reordered = [];
          for (const aid of payload.order) {
            if (byId.has(aid)) {
              reordered.push(byId.get(aid));
              byId.delete(aid);
            }
          }
          for (const rest of byId.values()) reordered.push(rest);
          listObj.visible_aisles = reordered;
          return {};
        }
        if (lowerAct === "hide_aisle" && Array.isArray(listObj.visible_aisles)) {
          const aid = String(payload.aisle_id || "");
          const idx = listObj.visible_aisles.findIndex((a) => a && a.id === aid);
          if (idx >= 0) {
            const [aisle] = listObj.visible_aisles.splice(idx, 1);
            listObj.hidden_aisles = Array.isArray(listObj.hidden_aisles) ? listObj.hidden_aisles : [];
            listObj.hidden_aisles.push(aisle);
            for (const it of listObj.items) {
              if (it.aisle_id === aid) it.aisle_id = "uncategorized";
            }
          }
          return {};
        }
        if (lowerAct === "restore_aisle" && Array.isArray(listObj.hidden_aisles)) {
          const aid = String(payload.aisle_id || "");
          const idx = listObj.hidden_aisles.findIndex((a) => a && a.id === aid);
          if (idx >= 0) {
            const [aisle] = listObj.hidden_aisles.splice(idx, 1);
            listObj.visible_aisles = Array.isArray(listObj.visible_aisles) ? listObj.visible_aisles : [];
            const uncatIdx = listObj.visible_aisles.findIndex((a) => a && a.id === "uncategorized");
            if (uncatIdx >= 0) listObj.visible_aisles.splice(uncatIdx, 0, aisle);
            else listObj.visible_aisles.push(aisle);
          }
          return {};
        }
        if (lowerAct === "delete_aisle" && Array.isArray(listObj.hidden_aisles)) {
          const aid = String(payload.aisle_id || "");
          listObj.hidden_aisles = listObj.hidden_aisles.filter((a) => a && a.id !== aid);
          for (const it of listObj.items) {
            if (it.aisle_id === aid) it.aisle_id = "uncategorized";
          }
          return {};
        }

        // Checkout & Undo
        if (lowerAct.includes("checkout") && !lowerAct.includes("undo")) {
          const requestedIds = Array.isArray(payload.item_ids) ? new Set(payload.item_ids) : null;
          const checked = listObj.items.filter((it) =>
            requestedIds ? requestedIds.has(it.id) : Boolean(it.checked || it.completed)
          );
          const checkoutId = String(payload.checkout_id || `chk_${nowTs.toString(36)}`);
          const purchasedAt = Number(payload.purchased_at) || nowTs;
          this._lastCheckoutBackup = { listId: listObj.id, checkoutId, items: deepClone(checked) };
          const checkedSet = new Set(checked.map((it) => it.id));
          listObj.items = listObj.items.filter((it) => !checkedSet.has(it.id));

          for (const it of checked) {
            const hist = this._upsertHistoryEntry(listObj, it, purchasedAt);
            if (hist) {
              hist.purchases = Array.isArray(hist.purchases) ? hist.purchases : [];
              hist.purchases.push({
                checkout_id: checkoutId,
                ts: purchasedAt,
                store_id: listObj.id,
                store_name: listObj.name,
                quantity: String(it.quantity || "1"),
                user_id: user?.id || USERS.admin.id,
                user_name: user?.name || USERS.admin.name,
              });
              hist.last_purchased = purchasedAt;
            }
          }
          return { checkout_id: checkoutId, checked_out_count: checked.length };
        }

        if (lowerAct.includes("undo")) {
          const restoreItems = Array.isArray(payload.items)
            ? deepClone(payload.items)
            : this._lastCheckoutBackup?.listId === listObj.id
              ? deepClone(this._lastCheckoutBackup.items || [])
              : [];
          const existingIds = new Set(listObj.items.map((it) => it.id));
          for (const it of restoreItems) {
            if (it && !existingIds.has(it.id)) {
              listObj.items.push(it);
            }
          }
          const undoChkId = String(payload.checkout_id || this._lastCheckoutBackup?.checkoutId || "").trim();
          if (undoChkId && Array.isArray(this.state.history)) {
            for (const hist of this.state.history) {
              if (!Array.isArray(hist?.purchases)) continue;
              const nextP = hist.purchases.filter((p) => p && p.checkout_id !== undoChkId);
              if (nextP.length !== hist.purchases.length) {
                hist.purchases = nextP;
                hist.last_purchased = nextP.length > 0 ? nextP[nextP.length - 1].ts : null;
              }
            }
          }
          this._lastCheckoutBackup = null;
          return {};
        }

        // Item actions
        const itemId = payload.item_id || payload.itemId || payload.id;
        if ((lowerAct.includes("delete") || lowerAct.includes("remove")) && itemId) {
          listObj.items = listObj.items.filter((it) => it.id !== itemId);
          return {};
        }
        if ((lowerAct.includes("toggle") || lowerAct.includes("check")) && itemId) {
          const item = listObj.items.find((it) => it.id === itemId);
          if (item) {
            const next = payload.checked !== undefined ? Boolean(payload.checked) : !item.checked;
            item.checked = next;
            item.completed = next;
          }
          return {};
        }
        if (lowerAct === "add_item" || ((lowerAct.includes("add") || lowerAct.includes("create") || lowerAct.includes("upsert")) && !lowerAct.includes("list") && !lowerAct.includes("store"))) {
          const itemName = String(payload.name || payload.item || payload.title || payload.text || "New Item").trim();
          const nameKey = itemName.toLowerCase().replace(/\s+/g, " ");
          const existing =
            (itemId && listObj.items.find((it) => it.id === itemId)) ||
            listObj.items.find((it) => String(it.name || "").trim().toLowerCase().replace(/\s+/g, " ") === nameKey);
          if (existing) {
            existing.checked = false;
            existing.completed = false;
            if (payload.quantity !== undefined) existing.quantity = String(payload.quantity);
            if (payload.description !== undefined) existing.description = String(payload.description);
            if (payload.aisle_id || payload.aisle) existing.aisle_id = String(payload.aisle_id || payload.aisle);
            if (payload.image !== undefined) existing.image = payload.image ? deepClone(payload.image) : null;
            this._upsertHistoryEntry(listObj, existing, nowTs);
          } else {
            const newItem = {
              id: String(itemId || `item_${nowTs.toString(36)}`),
              name: itemName,
              description: String(payload.description || ""),
              quantity: String(payload.quantity ?? "1").trim() || "1",
              aisle_id: String(payload.aisle_id || payload.aisle || payload.dictionary_aisle_id || "uncategorized"),
              image: payload.image ? deepClone(payload.image) : null,
              checked: false,
            };
            listObj.items.push(newItem);
            this._upsertHistoryEntry(listObj, newItem, nowTs);
          }
          return {};
        }
        if (itemId) {
          const item = listObj.items.find((it) => it.id === itemId);
          if (item) {
            if (payload.name !== undefined) item.name = String(payload.name).trim() || item.name;
            if (payload.description !== undefined) item.description = String(payload.description);
            if (payload.quantity !== undefined) item.quantity = String(payload.quantity);
            if (payload.aisle_id !== undefined) item.aisle_id = String(payload.aisle_id);
            if (payload.image !== undefined) item.image = payload.image ? deepClone(payload.image) : null;
            if (payload.checked !== undefined) item.checked = Boolean(payload.checked);
            this._upsertHistoryEntry(listObj, item, nowTs);
            return {};
          }
        }
      }
    }

    // 4. Generic fallback for any other custom integration collection
    const colKey = this._findPrimaryCollectionKey(payload);
    const col = this.state[colKey];
    const recId = String(payload.id || payload.item_id || payload.record_id || `id_${nowTs.toString(36)}`);

    if (Array.isArray(col)) {
      const idx = col.findIndex((entry) => entry && entry.id === recId);
      if (lowerAct.includes("delete") || lowerAct.includes("remove")) {
        if (idx >= 0) col.splice(idx, 1);
      } else if (lowerAct.includes("toggle") && idx >= 0) {
        col[idx].checked = !col[idx].checked;
        col[idx].enabled = !col[idx].enabled;
      } else if (idx >= 0) {
        Object.assign(col[idx], deepClone(payload));
      } else {
        col.push({ id: recId, owner_id: user?.id, ...deepClone(payload) });
      }
    } else if (col && typeof col === "object") {
      if (lowerAct.includes("delete") || lowerAct.includes("remove")) {
        delete col[recId];
      } else if (lowerAct.includes("toggle") && col[recId]) {
        col[recId].checked = !col[recId].checked;
      } else {
        col[recId] = { ...(col[recId] || {}), id: recId, ...deepClone(payload) };
      }
    }
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/* 4. Main Sandbox Controller                                                 */
/* -------------------------------------------------------------------------- */

async function loadJsonConfig() {
  const resp = await fetch("./sandbox-config.json", { cache: "no-store" });
  if (!resp.ok) {
    throw new Error(`Failed loading ./sandbox-config.json (HTTP ${resp.status})`);
  }
  return await resp.json();
}

function prioritizeCandidatesForLocation(candidates) {
  const inRepoDocsDir = /\/docs\/(?:index\.html)?$/i.test(window.location.pathname || "");
  return [...candidates].sort((a, b) => {
    const aParent = String(a).startsWith("../");
    const bParent = String(b).startsWith("../");
    if (aParent === bParent) return 0;
    return inRepoDocsDir ? (aParent ? -1 : 1) : (aParent ? 1 : -1);
  });
}

async function importFirstAvailable(candidates) {
  let lastErr = null;
  for (const url of prioritizeCandidatesForLocation(candidates)) {
    try {
      await import(url);
      return url;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Unable to import module from candidates: ${candidates.join(", ")}`);
}

const HC_PERSONA_LABELS = Object.freeze({
  off: "Off (Paused)",
  observant_home: "Observant Home",
  weary_foundation: "Weary Foundation",
  dignified_manor: "Dignified Manor",
  smart_chassis: "Smart Grid Chassis",
  deadpan_house: "Deadpan House",
  custom: "Custom House Voice",
});

const HC_DEFAULT_CAST = [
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
    state: "485",
    live_status: "485 W",
    is_active: true,
  },
  {
    entity_id: "sensor.dryer_power",
    name: "Laundry Dryer",
    role: "Tumble Bard",
    persona: "Dramatic lint-collecting dramatist dreading heavy towel shifts",
    avatar: "mdi:tumble-dryer",
    accent_color: "#e65100",
    state: "3",
    live_status: "3 W",
    is_active: false,
  },
  {
    entity_id: "sensor.dishwasher_power",
    name: "Smart Dishwasher",
    role: "Steam Quartermaster",
    persona: "Meticulous rinse-cycle perfectionist judging un-rinsed mugs",
    avatar: "mdi:dishwasher",
    accent_color: "#0097a7",
    state: "0",
    live_status: "0 W",
    is_active: false,
  },
  {
    entity_id: "sensor.home_power",
    name: "Whole-Home Power",
    role: "Grid Accountant",
    persona: "Sharp-eyed wattage auditor tracking every breaker spike",
    avatar: "mdi:flash",
    accent_color: "#f9a825",
    state: "3840",
    live_status: "3840 W",
    is_active: true,
  },
  {
    entity_id: "lock.front_lock",
    name: "Front Door Lock",
    role: "Bolt Sentinel",
    persona: "Stoic night-watch guardian who double-checks the deadbolt",
    avatar: "mdi:lock",
    accent_color: "#43a047",
    state: "locked",
    live_status: "locked",
    is_active: false,
  },
  {
    entity_id: "vacuum.roborock",
    name: "Hallway Vacuum",
    role: "Crumb Scout",
    persona: "Restless floor patroller quietly cataloguing hallway dust",
    avatar: "mdi:robot-vacuum",
    accent_color: "#7b1fa2",
    state: "docked",
    live_status: "docked",
    is_active: false,
  },
  {
    entity_id: "media_player.living_room_tv",
    name: "Living Room TV",
    role: "Cinema Narrator",
    persona: "Lounge critic commenting on marathon viewing sessions",
    avatar: "mdi:television",
    accent_color: "#1e88e5",
    state: "idle",
    live_status: "idle",
    is_active: false,
  },
];

const HC_ROLLCALL_THREADS = [
  {
    trigger: "Roll call · Laundry & Grid",
    messages: [
      {
        sender_type: "entity",
        sender_entity: "sensor.washer_power",
        sender_name: "Laundry Washer",
        sender_role: "Suds Captain",
        avatar: "mdi:washing-machine",
        accent_color: "#00897b",
        message: "Final spin at 485 W! Towels are nearly ready for transfer — warm up, Dryer.",
        is_roast: false,
      },
      {
        sender_type: "entity",
        sender_entity: "sensor.dryer_power",
        sender_name: "Laundry Dryer",
        sender_role: "Tumble Bard",
        avatar: "mdi:tumble-dryer",
        accent_color: "#e65100",
        message: "Oh marvelous, another mountain of damp bath sheets. My lint trap just sighed.",
        is_roast: false,
      },
    ],
  },
  {
    trigger: "Roll call · Kitchen & House",
    messages: [
      {
        sender_type: "entity",
        sender_entity: "binary_sensor.kitchen_fridge",
        sender_name: "Kitchen Fridge",
        sender_role: "Frost Keeper",
        avatar: "mdi:fridge-outline",
        accent_color: "#0288d1",
        message: "Four snack inspections since noon. The leftovers have not mysteriously upgraded.",
        is_roast: true,
      },
      {
        sender_type: "chronicle",
        sender_entity: null,
        sender_name: "The House",
        sender_role: "Observant Home",
        avatar: "mdi:home-heart",
        accent_color: "",
        message: "In my defense, my floorboards only creaked twice on the way to the kitchen.",
        is_roast: false,
      },
    ],
  },
  {
    trigger: "Roll call · Perimeter Check",
    messages: [
      {
        sender_type: "entity",
        sender_entity: "lock.front_lock",
        sender_name: "Front Door Lock",
        sender_role: "Bolt Sentinel",
        avatar: "mdi:lock",
        accent_color: "#43a047",
        message: "Deadbolt engaged, front perimeter secure. Unlike certain patio doors I could name.",
        is_roast: false,
      },
      {
        sender_type: "entity",
        sender_entity: "vacuum.roborock",
        sender_name: "Hallway Vacuum",
        sender_role: "Crumb Scout",
        avatar: "mdi:robot-vacuum",
        accent_color: "#7b1fa2",
        message: "Docked at 100% and eyeing the crumbs near the sofa. Just give me the word.",
        is_roast: false,
      },
    ],
  },
];

class HomeChronicleMockBackend {
  constructor(cfg, pushLog) {
    this.cfg = cfg;
    this.pushLog = pushLog;
    this.subscribers = new Set();
    this.chatSubscribers = new Set();
    this._rollcallCursor = 0;
    this._msgSeq = 100;
    this._threadSeq = 10;
    this.reset();
  }

  _timeLabel() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  _buildInitialState() {
    const castMembers = deepClone(HC_DEFAULT_CAST);
    const trackedIds = castMembers.map((m) => m.entity_id);
    const activeCount = castMembers.filter((m) => m.is_active).length;
    return {
      revision: 1,
      global_settings: {
        admin_lock: true,
        admin_lock_overridden: false,
        admin_control_only: false,
        cast_grid_access: "admins_only",
        clean_sweep_access: "off",
        hide_messages_access: "admins_only",
        unhide_messages_access: "admins_only",
        setup_banner_dismissed: false,
        access_policies_configured: false,
      },
      card_settings: {},
      house: {
        name: "Sandbox Home",
        operating_mode: "lite",
        conversation_agent_id: "",
        narrator_persona: "observant_home",
        narrator_label: HC_PERSONA_LABELS.observant_home,
        chronicle_chime_in: true,
        tracked_count: trackedIds.length,
        cast_count: castMembers.length,
        active_cast_count: activeCount,
        recommended_min_cast: 10,
        recommended_max_cast: 20,
      },
      setup: {
        operating_mode: "lite",
        conversation_agent_id: "",
        available_agents: [
          {
            id: "conversation.ollama_llama3",
            name: "Ollama (llama3.2:latest — Local LLM)",
            kind: "llm",
            hint: "Local LLM",
          },
          {
            id: "conversation.openai_gpt4o_mini",
            name: "OpenAI Conversation (gpt-4o-mini)",
            kind: "llm",
            hint: "Cloud LLM",
          },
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
        person_privacy: {
          "person.alex": "dashboard_only",
          "person.sam": "roast_me",
        },
        tracked_entities: Object.fromEntries(castMembers.map((m) => [m.entity_id, m.name])),
        custom_cast_members: [],
        recommended_entity_ids: trackedIds.slice(),
        selectable_entities: castMembers.map((m) => ({
          entity_id: m.entity_id,
          name: m.name,
          role: m.role,
          avatar: m.avatar,
          selected: true,
        })),
        cast_members: castMembers,
        setup_banner_dismissed: true,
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
          avatar: "mdi:home-heart",
          accent_color: "",
          message:
            "My group chat is open. Ten appliances are online under my roof, and every single one has opinions.",
          trigger_context: "House online",
          trigger_events: [],
          banter_source: "lite",
          ts: "Today",
          is_roast: false,
          dismissed: false,
        },
        {
          id: "msg_draft_1",
          thread_id: "thread_draft_1",
          sender_type: "entity",
          sender_entity: "binary_sensor.patio_door",
          sender_name: "Patio Door",
          sender_role: "Threshold Warden",
          avatar: "mdi:door-open",
          accent_color: "#5e35b1",
          message: "Swung wide open! Letting a crisp breeze roll right across the living room.",
          trigger_context: "Patio Door → open",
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
              summary: "Patio Door → open from closed",
              ts: "Today",
            },
          ],
          banter_source: "lite",
          ts: "Today",
          is_roast: false,
          dismissed: false,
        },
        {
          id: "msg_draft_2",
          thread_id: "thread_draft_1",
          sender_type: "entity",
          sender_entity: "climate.living_room",
          sender_name: "Living Room Thermostat",
          sender_role: "Hearth Keeper",
          avatar: "mdi:thermostat",
          accent_color: "#fb8c00",
          message:
            "Seriously?! I just got this room to 71° — close that door before my ductwork stages a walkout!",
          trigger_context: "Patio Door → open",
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
              summary: "Patio Door → open from closed",
              ts: "Today",
            },
          ],
          banter_source: "lite",
          ts: "Today",
          is_roast: false,
          dismissed: false,
        },
        {
          id: "msg_draft_3",
          thread_id: "thread_draft_1",
          sender_type: "chronicle",
          sender_entity: null,
          sender_name: "The House",
          sender_role: "Observant Home",
          avatar: "mdi:home-heart",
          accent_color: "",
          message: "My insulation is doing its best, folks, but I cannot heat the entire backyard.",
          trigger_context: "Patio Door → open",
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
              summary: "Patio Door → open from closed",
              ts: "Today",
            },
          ],
          banter_source: "lite",
          ts: "Today",
          is_roast: false,
          dismissed: false,
        },
      ],
    };
  }

  reset() {
    this.state = this._buildInitialState();
    this._rollcallCursor = 0;
    this._notify();
  }

  subscribe(getUserFn, fn) {
    const sub =
      typeof fn === "function"
        ? { getUserFn, fn }
        : { getUserFn: () => null, fn: getUserFn };
    this.subscribers.add(sub);
    try {
      sub.fn(this.getStateForUser(sub.getUserFn(), true));
    } catch (_) {}
    return () => this.subscribers.delete(sub);
  }

  subscribeChat(getUserFn, fn, includeRoasts = true) {
    const sub =
      typeof fn === "function"
        ? { getUserFn, fn, includeRoasts: includeRoasts !== false }
        : { getUserFn: () => null, fn: getUserFn, includeRoasts: true };
    this.chatSubscribers.add(sub);
    try {
      const snap = this.getStateForUser(sub.getUserFn(), sub.includeRoasts);
      sub.fn({ revision: snap.revision, messages: snap.group_chat || [] });
    } catch (_) {}
    return () => this.chatSubscribers.delete(sub);
  }

  _notifySubscribers() {
    this._notify();
  }

  _notify() {
    for (const sub of this.subscribers) {
      try {
        sub.fn(this.getStateForUser(sub.getUserFn(), true));
      } catch (_) {}
    }
    for (const sub of this.chatSubscribers) {
      try {
        const snap = this.getStateForUser(sub.getUserFn(), sub.includeRoasts);
        sub.fn({
          revision: snap.revision,
          messages: snap.group_chat || [],
        });
      } catch (_) {}
    }
  }

  _bumpAndNotify() {
    this.state.revision = Number(this.state.revision || 0) + 1;
    this._notify();
  }

  getStateForUser(user, includeRoasts = true) {
    const snap = deepClone(this.state);
    const allChat = Array.isArray(snap.group_chat) ? snap.group_chat : [];
    snap.group_chat = allChat.filter(
      (m) => !m.dismissed && (includeRoasts || !m.is_roast)
    );
    snap.dismissed_chat = allChat.filter(
      (m) => Boolean(m.dismissed) && (includeRoasts || !m.is_roast)
    );
    snap.dismissed_count = snap.dismissed_chat.length;
    snap.can_undo_clear =
      Array.isArray(this._lastClearedChat) && this._lastClearedChat.length > 0;
    const isAdmin = Boolean(user?.is_admin);
    const uid = String(user?.id || "");
    const privacyMap =
      snap.setup && snap.setup.person_privacy && typeof snap.setup.person_privacy === "object"
        ? snap.setup.person_privacy
        : {};
    const people = [
      { entity_id: "person.alex", name: "Alex", user_id: USERS.admin.id, avatar: "mdi:account" },
      { entity_id: "person.sam", name: "Sam", user_id: USERS.member.id, avatar: "mdi:account" },
    ];
    let callerPerson = null;
    const entries = [];
    const householdPersons = [];
    for (const p of people) {
      const isSelf = Boolean(uid && p.user_id === uid);
      const tier = privacyMap[p.entity_id] || "dashboard_only";
      if (isSelf) {
        callerPerson = {
          person_entity_id: p.entity_id,
          entity_id: p.entity_id,
          name: p.name,
          user_id: p.user_id,
        };
      }
      if (isAdmin && tier !== "ghost") {
        householdPersons.push({
          entity_id: p.entity_id,
          name: p.name,
          tier,
          avatar: p.avatar,
          entity_picture: "",
          avatar_image: "",
        });
      }
      if (isAdmin || isSelf) {
        entries.push({
          entity_id: p.entity_id,
          name: p.name,
          tier,
          avatar: p.avatar,
          entity_picture: "",
          avatar_image: "",
          user_id: p.user_id,
          is_self: isSelf,
        });
      }
    }
    snap.person_privacy_entries = entries;
    snap.caller_person = callerPerson;
    if (snap.setup) {
      snap.setup.household_persons = isAdmin ? householdPersons : [];
    }
    return snap;
  }

  _appendThread(triggerContext, messages, triggerEvents = []) {
    this._threadSeq += 1;
    const threadId = `thread_sim_${this._threadSeq}`;
    const ts = this._timeLabel();
    const personaLabel =
      HC_PERSONA_LABELS[this.state.house.narrator_persona] || "Observant Home";
    const banterSource = this.state.house.operating_mode === "full" ? "full" : "lite";
    const eventsCopy = Array.isArray(triggerEvents) ? deepClone(triggerEvents) : [];
    for (const tpl of messages) {
      this._msgSeq += 1;
      this.state.group_chat.push({
        id: `msg_${this._msgSeq}`,
        thread_id: threadId,
        sender_type: tpl.sender_type,
        sender_entity: tpl.sender_entity || null,
        sender_name: tpl.sender_name,
        sender_role: tpl.sender_type === "chronicle" ? personaLabel : tpl.sender_role,
        avatar: tpl.avatar || "mdi:home-heart",
        accent_color: tpl.accent_color || "",
        message: tpl.message,
        trigger_context: triggerContext,
        trigger_events: eventsCopy,
        banter_source: tpl.banter_source || banterSource,
        ts,
        is_roast: Boolean(tpl.is_roast),
        dismissed: false,
      });
    }
    while (this.state.group_chat.length > 60) {
      this.state.group_chat.shift();
    }
    return threadId;
  }

  setMode(mode) {
    const next = mode === "full" ? "full" : "lite";
    this.state.house.operating_mode = next;
    this.state.setup.operating_mode = next;
    if (next === "full" && !this.state.house.conversation_agent_id) {
      this.state.house.conversation_agent_id = "conversation.ollama_llama3";
      this.state.setup.conversation_agent_id = "conversation.ollama_llama3";
    }
    this.state.budget.remaining =
      next === "full"
        ? Math.max(0, this.state.budget.daily_cap - this.state.budget.llm_calls_used)
        : 0;
    this.pushLog("Mode", `Switched to ${next.toUpperCase()} mode`);
    this._bumpAndNotify();
  }

  setPersona(persona) {
    const key = HC_PERSONA_LABELS[persona] ? persona : "observant_home";
    this.state.house.narrator_persona = key;
    this.state.house.narrator_label = HC_PERSONA_LABELS[key];
    this.state.setup.narrator_persona = key;
    this.pushLog("House Voice", `Set narrator persona -> ${HC_PERSONA_LABELS[key]}`);
    this._bumpAndNotify();
  }

  simulateDraftRivalry() {
    this._appendThread("Patio Door → open (heating active)", [
      {
        sender_type: "entity",
        sender_entity: "binary_sensor.patio_door",
        sender_name: "Patio Door",
        sender_role: "Threshold Warden",
        avatar: "mdi:door-open",
        accent_color: "#5e35b1",
        message: "Wide open again! Somebody needed fresh air right in the middle of a heat cycle.",
        is_roast: false,
      },
      {
        sender_type: "entity",
        sender_entity: "climate.living_room",
        sender_name: "Living Room Thermostat",
        sender_role: "Hearth Keeper",
        avatar: "mdi:thermostat",
        accent_color: "#fb8c00",
        message: "That's 71° of lovingly crafted warmth walking right out onto the patio!",
        is_roast: false,
      },
    ]);
    this.pushLog("Rivalry", "Patio Door vs. Living Room Thermostat draft thread");
    this._bumpAndNotify();
  }

  simulateLaundryHandoff() {
    this._appendThread("Laundry Washer → cycle finished (2 W)", [
      {
        sender_type: "entity",
        sender_entity: "sensor.washer_power",
        sender_name: "Laundry Washer",
        sender_role: "Suds Captain",
        avatar: "mdi:washing-machine",
        accent_color: "#00897b",
        message: "Spin cycle victorious! Fresh towels are ready for liberation before they unionize.",
        is_roast: false,
      },
      {
        sender_type: "entity",
        sender_entity: "sensor.dryer_power",
        sender_name: "Laundry Dryer",
        sender_role: "Tumble Bard",
        avatar: "mdi:tumble-dryer",
        accent_color: "#e65100",
        message: "Already bracing my drum. Tell them to clean my lint trap first this time.",
        is_roast: false,
      },
    ]);
    this.pushLog("Rivalry", "Laundry Washer -> Laundry Dryer handoff thread");
    this._bumpAndNotify();
  }

  simulatePowerSurge() {
    this._appendThread("Whole-Home Power → 4,210 W surge", [
      {
        sender_type: "entity",
        sender_entity: "sensor.home_power",
        sender_name: "Whole-Home Power",
        sender_role: "Grid Accountant",
        avatar: "mdi:flash",
        accent_color: "#f9a825",
        message: "4,210 W on the main panel! Who is running laundry, HVAC, and dinner at once?",
        is_roast: false,
      },
      {
        sender_type: "chronicle",
        sender_entity: null,
        sender_name: "The House",
        sender_role: "Observant Home",
        avatar: "mdi:home-heart",
        accent_color: "",
        message: "My breakers are holding steady, though my utility meter is visibly sweating.",
        is_roast: false,
      },
    ]);
    this.pushLog("Power Surge", "Grid Accountant + The House surge audit thread");
    this._bumpAndNotify();
  }

  simulateRoast() {
    this._appendThread("Kitchen Fridge → opened 3x in 15 min", [
      {
        sender_type: "entity",
        sender_entity: "binary_sensor.kitchen_fridge",
        sender_name: "Kitchen Fridge",
        sender_role: "Frost Keeper",
        avatar: "mdi:fridge-outline",
        accent_color: "#0288d1",
        message: "Third check in fifteen minutes. Lowering your standards will not spawn new snacks.",
        is_roast: true,
      },
    ]);
    this.pushLog("Roast", "Posted playful roast message (toggle hide_roasts to filter)");
    this._bumpAndNotify();
  }

  mutate(user, action, payload = {}, _opId = null) {
    const isAdmin = Boolean(user?.is_admin);
    let extraMeta = {};
    if (action === "update_global_settings") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      if ("admin_lock" in payload) {
        this.state.global_settings.admin_lock = Boolean(payload.admin_lock);
        this.state.global_settings.admin_lock_overridden = true;
      }
      if ("admin_control_only" in payload) {
        this.state.global_settings.admin_control_only = Boolean(payload.admin_control_only);
      }
      for (const policyKey of [
        "cast_grid_access",
        "clean_sweep_access",
        "hide_messages_access",
        "unhide_messages_access",
      ]) {
        if (policyKey in payload) {
          const val = String(payload[policyKey] || "").trim();
          if (val === "off" || val === "admins_only" || val === "everyone") {
            this.state.global_settings[policyKey] = val;
            this.state.global_settings.access_policies_configured = true;
          }
        }
      }
    } else if (action === "reset_admin_lock_override") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      this.state.global_settings.admin_lock_overridden = false;
    } else if (action === "update_card_settings") {
      if (this.state.global_settings.admin_lock && !isAdmin) {
        throw new Error("Unauthorized: Card settings are locked by Admin");
      }
      const cid = String(payload.card_id || "default");
      this.state.card_settings[cid] = deepClone(payload.settings || payload);
    } else if (action === "prompt_banter") {
      const tpl = HC_ROLLCALL_THREADS[this._rollcallCursor % HC_ROLLCALL_THREADS.length];
      this._rollcallCursor += 1;
      const mode = this.state.house.operating_mode || "lite";
      if (mode === "full" && this.state.budget.remaining > 0) {
        this.state.budget.llm_calls_used += 1;
        this.state.budget.remaining = Math.max(
          0,
          this.state.budget.daily_cap - this.state.budget.llm_calls_used
        );
      }
      const topic = String(payload.topic || "").trim();
      const callerName =
        String(user?.name || "Resident")
          .replace(/\s*\([^)]*\)\s*$/, "")
          .trim() || "Resident";
      const callerEntity =
        user?.id === USERS.admin.id
          ? "person.alex"
          : user?.id === USERS.member.id
            ? "person.sam"
            : null;
      const messages = topic
        ? [
            {
              sender_type: "person",
              sender_entity: callerEntity,
              sender_name: callerName,
              sender_role: "Human",
              avatar: "mdi:account",
              accent_color: "",
              message: topic,
              is_roast: false,
              banter_source: "prompt",
            },
            {
              sender_type: "chronicle",
              sender_entity: null,
              sender_name: this.state.house.name || "The House",
              sender_role: this.state.house.narrator_label || "Observant Home",
              avatar: "mdi:home-heart",
              accent_color: "",
              message: `${callerName} just asked the group chat: "${topic}" — alright everyone, plead your case before I check my breakers.`,
              is_roast: false,
            },
            {
              sender_type: "entity",
              sender_entity: "climate.living_room",
              sender_name: "Living Room Thermostat",
              sender_role: "Thermal Martyr",
              avatar: "mdi:thermostat",
              accent_color: "#f59e0b",
              message: `Regarding "${topic}": I'm holding steady at 71°F while Patio Door is wide open again. Don't pin this on HVAC.`,
              is_roast: false,
            },
            {
              sender_type: "entity",
              sender_entity: "sensor.home_power",
              sender_name: "Whole-Home Power",
              sender_role: "Grid Accountant",
              avatar: "mdi:transmission-tower",
              accent_color: "#0ea5e9",
              message: `I brought receipts for "${topic}" — we're pulling 3,840 W right now and Laundry Washer hasn't even hit spin yet.`,
              is_roast: false,
            },
          ]
        : tpl.messages;
      const promptEvents = [
        {
          entity_id: callerEntity || "home_chronicle",
          alias: topic ? callerName : "Household Roll Call",
          domain: callerEntity ? "person" : "home_chronicle",
          device_class: "",
          from_state: "",
          to_state: topic ? "prompt" : "roll_call",
          event_kind: topic ? "user_prompt" : "roll_call",
          watts: null,
          setpoint: "",
          burst_count: 1,
          summary: topic ? `${callerName} prompted: "${topic}"` : tpl.trigger,
          ts: this._timeLabel(),
        },
      ];
      const threadId = this._appendThread(
        topic ? `Prompt · ${topic}` : tpl.trigger,
        messages,
        promptEvents
      );
      extraMeta = {
        posted_count: messages.length,
        mode,
        thread_id: threadId,
      };
      this.pushLog(
        topic ? "Custom Prompt" : "Roll Call",
        topic
          ? `Posted ${messages.length} topic replies for "${topic}" (${mode})`
          : `Posted ${messages.length} banter messages (${mode})`
      );
    } else if (action === "update_person_privacy") {
      const entId = String(payload.entity_id || "").trim();
      const tier = String(payload.tier || "").trim();
      const allowedTiers = new Set(["dashboard_only", "roast_me", "ghost"]);
      if (!entId.startsWith("person.") || !allowedTiers.has(tier)) {
        throw new Error("Invalid person entity or privacy tier.");
      }
      const ownerByEntity = {
        "person.alex": USERS.admin.id,
        "person.sam": USERS.member.id,
      };
      if (!isAdmin && ownerByEntity[entId] !== user?.id) {
        throw new Error("Unauthorized: You can only update your own Banter & Roast Privacy.");
      }
      if (!this.state.setup.person_privacy || typeof this.state.setup.person_privacy !== "object") {
        this.state.setup.person_privacy = {};
      }
      this.state.setup.person_privacy[entId] = tier;
      extraMeta = { entity_id: entId, tier };
      this.pushLog("Roast Privacy", `${entId} -> ${tier}`);
    } else if (action === "dismiss_chat_message") {
      const mid = String(payload.message_id || payload.id || "");
      for (const msg of this.state.group_chat) {
        if (msg.id === mid) msg.dismissed = true;
      }
      this.pushLog("Hide Message", `Hidden ${mid}`);
    } else if (action === "restore_chat_message") {
      const restoreAll = Boolean(payload.restore_all);
      const mid = String(payload.message_id || payload.id || "");
      let restored = 0;
      for (const msg of this.state.group_chat) {
        if (msg.dismissed && (restoreAll || msg.id === mid)) {
          msg.dismissed = false;
          restored += 1;
        }
      }
      extraMeta = { restored_count: restored };
      this.pushLog("Unhide", `Restored ${restored} hidden message(s)`);
    } else if (action === "clear_chat_history") {
      const policy = this.state.global_settings.clean_sweep_access || "off";
      if (policy === "off" || (policy === "admins_only" && !isAdmin)) {
        if (!isAdmin) throw new Error("Unauthorized: Clean Sweep not permitted");
      }
      this._lastClearedChat = deepClone(this.state.group_chat || []);
      this.state.group_chat = [];
      this.pushLog("Clear Chat", "Cleared Household Group Chat history (Undo ready)");
    } else if (action === "undo_clear_chat_history") {
      if (Array.isArray(this._lastClearedChat) && this._lastClearedChat.length > 0) {
        this.state.group_chat = deepClone(this._lastClearedChat);
        this._lastClearedChat = [];
        this.pushLog("Undo Clear", `Restored ${this.state.group_chat.length} chat messages`);
      }
    } else if (action === "suggest_cast_entities") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      extraMeta = {
        recommended_entity_ids: HC_DEFAULT_CAST.map((m) => m.entity_id),
        suggestions: deepClone(HC_DEFAULT_CAST),
      };
      this.pushLog("Auto-Suggest", `Suggested ${HC_DEFAULT_CAST.length} major household appliances`);
    } else if (action === "test_conversation_agent") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      const agentId = String(payload.conversation_agent_id || "").trim();
      if (!agentId) {
        extraMeta = { ok: false, error: "Select or enter a Conversation Agent ID first." };
      } else if (agentId === "conversation.home_assistant") {
        extraMeta = {
          ok: false,
          error:
            "conversation.home_assistant is Home Assistant's non-LLM intent parser. Select Ollama, OpenAI, Gemini, or Anthropic for AI banter.",
        };
      } else {
        extraMeta = {
          ok: true,
          agent_id: agentId,
          sample: "My walls are listening and the appliances are already drafting comebacks.",
        };
        this.pushLog("Agent Test", `${agentId} -> OK (simulated offline reply)`);
      }
    } else if (action === "configure_chronicle_setup") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      const nextMode = payload.operating_mode === "full" ? "full" : "lite";
      const nextAgent = String(payload.conversation_agent_id || "").trim();
      if (nextMode === "full" && !nextAgent) {
        throw new Error("Select a Conversation Agent to enable Assist / Local LLM Mode.");
      }
      if (nextMode === "full" && nextAgent === "conversation.home_assistant") {
        throw new Error(
          "conversation.home_assistant is a non-LLM intent pipeline; pick a generative agent or Local Banter."
        );
      }
      if (typeof payload.house_name === "string" && payload.house_name.trim()) {
        this.state.house.name = payload.house_name.trim().slice(0, 60);
      }
      this.state.house.operating_mode = nextMode;
      this.state.house.conversation_agent_id = nextAgent;
      const nextPersona =
        payload.narrator_persona ||
        (nextMode === "lite" ? "observant_home" : this.state.house.narrator_persona);
      this.state.house.narrator_persona = String(nextPersona);
      this.state.house.narrator_label = HC_PERSONA_LABELS[nextPersona] || String(nextPersona);
      if ("chronicle_chime_in" in payload) {
        this.state.house.chronicle_chime_in = Boolean(payload.chronicle_chime_in);
        this.state.setup.chronicle_chime_in = Boolean(payload.chronicle_chime_in);
      }
      if ("auto_cast_appliances" in payload) {
        this.state.setup.auto_cast_appliances = Boolean(payload.auto_cast_appliances);
      }
      this.state.setup.operating_mode = nextMode;
      this.state.setup.conversation_agent_id = nextAgent;
      this.state.setup.narrator_persona = this.state.house.narrator_persona;
      if ("custom_persona_prompt" in payload) {
        this.state.setup.custom_persona_prompt = String(payload.custom_persona_prompt || "");
      }
      const nextIds = Array.isArray(payload.tracked_entity_ids)
        ? payload.tracked_entity_ids
        : Array.isArray(payload.tracked_entities)
          ? payload.tracked_entities
          : null;
      const aliases =
        payload.entity_aliases && typeof payload.entity_aliases === "object"
          ? payload.entity_aliases
          : {};
      const customCastInput = Array.isArray(payload.cast_members)
        ? payload.cast_members
        : [];
      const customById = new Map(
        customCastInput
          .filter((item) => item && typeof item === "object" && item.entity_id)
          .map((item) => [String(item.entity_id), item])
      );
      if (nextIds) {
        const byId = new Map(HC_DEFAULT_CAST.map((m) => [m.entity_id, m]));
        const trackedMap = {};
        this.state.setup.cast_members = nextIds.map((rawId) => {
          const eid = String(rawId || "").trim();
          const base = byId.get(eid) || {
            entity_id: eid,
            name: eid.split(".")[1]?.replace(/_/g, " ") || eid,
            role: "Household Device",
            persona: "Observant smart-home appliance joining the group chat",
            avatar: "mdi:home-automation",
            accent_color: "#03a9f4",
            state: "on",
            live_status: "online",
            is_active: false,
          };
          const custom = customById.get(eid) || {};
          const aliasName = String(aliases[eid] || "").trim();
          const resolvedName = String(custom.name || aliasName || base.name);
          trackedMap[eid] = resolvedName;
          return {
            ...base,
            name: resolvedName,
            persona: String(custom.persona || base.persona),
            role: String(custom.role || base.role),
            rivals: String(custom.rivals || base.rivals || ""),
            avatar: String(custom.avatar || base.avatar),
            assigned_icon: String(base.assigned_icon || base.avatar),
            accent_color: String(custom.accent_color || base.accent_color),
          };
        });
        this.state.setup.tracked_entities = trackedMap;
        this.state.setup.custom_cast_members = deepClone(customCastInput);
        this.state.house.tracked_count = nextIds.length;
        this.state.house.cast_count = this.state.setup.cast_members.length;
        this.state.house.active_cast_count = this.state.setup.cast_members.filter(
          (m) => m.is_active
        ).length;
      }
      if ("daily_llm_cap" in payload) {
        const cap = Math.max(5, Math.min(200, Number(payload.daily_llm_cap) || 40));
        this.state.setup.daily_llm_cap = cap;
        this.state.budget.daily_cap = cap;
      }
      if ("global_banter_cooldown_min" in payload) {
        this.state.setup.global_banter_cooldown_min = Number(payload.global_banter_cooldown_min) || 15;
      }
      if ("per_entity_cooldown_min" in payload) {
        this.state.setup.per_entity_cooldown_min = Number(payload.per_entity_cooldown_min) || 30;
      }
      if ("batch_window_sec" in payload) {
        this.state.setup.batch_window_sec = Number(payload.batch_window_sec) || 45;
      }
      if ("llm_timeout_sec" in payload) {
        this.state.setup.llm_timeout_sec = Math.max(
          3,
          Math.min(30, Number(payload.llm_timeout_sec) || 15)
        );
      }
      this.state.budget.remaining =
        nextMode === "full"
          ? Math.max(0, this.state.budget.daily_cap - this.state.budget.llm_calls_used)
          : 0;
      extraMeta = {
        operating_mode: nextMode,
        conversation_agent_id: nextAgent,
        cast_count: this.state.house.cast_count,
      };
      this.pushLog(
        "Cast & AI Setup",
        `Saved mode=${nextMode}, voice=${this.state.house.narrator_persona}, cast=${this.state.house.cast_count}`
      );
    } else if (action === "dismiss_setup_banner") {
      if (!isAdmin) throw new Error("Unauthorized: Admin role required");
      if (this.state.setup) this.state.setup.setup_banner_dismissed = true;
      if (this.state.global_settings) this.state.global_settings.setup_banner_dismissed = true;
    }

    this._bumpAndNotify();
    return {
      state: this.getStateForUser(user, true),
      meta: { revision: this.state.revision, action, ...extraMeta },
    };
  }

  uploadImageFromFormData() {
    return { filename: "unused.png", url: "" };
  }

  resolveSignedMediaUrl(url) {
    return url;
  }
}

async function bootstrapSandbox() {
  const cfg = await loadJsonConfig();
  const isIntegration = cfg.target_type === "integration";
  const slug = cfg.slug;
  const domain = cfg.domain || slug.replace(/-/g, "_");

  const callLog = [];
  const logListEl = document.getElementById("sbx-log-list");
  const pushLog = (kind, detail) => {
    const entry = { ts: new Date().toLocaleTimeString(), kind, detail };
    callLog.unshift(entry);
    if (callLog.length > 60) callLog.pop();
    if (logListEl) {
      logListEl.innerHTML = callLog
        .slice(0, 30)
        .map(
          (item) =>
            `<div class="sbx-log-item"><strong>[${escapeSandboxHtml(item.ts)}] ${escapeSandboxHtml(
              item.kind
            )}:</strong> ${escapeSandboxHtml(item.detail)}</div>`
        )
        .join("");
    }
  };

  document.getElementById("sbx-clear-log-btn")?.addEventListener("click", () => {
    callLog.length = 0;
    if (logListEl) logListEl.innerHTML = "";
  });

  window.addEventListener("haptic", (ev) => {
    pushLog("haptic", String(ev.detail || "light"));
  });

  // Update header metadata
  document.title = `${cfg.card_title} — Interactive Home Assistant Sandbox`;
  const titleEl = document.getElementById("sbx-title");
  if (titleEl) titleEl.textContent = cfg.card_title;
  const verEl = document.getElementById("sbx-version-pill");
  if (verEl) verEl.textContent = `v${cfg.version}`;
  const modePill = document.getElementById("sbx-mode-pill");
  if (modePill) {
    modePill.dataset.kind = cfg.target_type;
    modePill.textContent = isIntegration ? `Integration (${domain})` : "Standalone Card";
  }
  const repoLink = document.getElementById("sbx-repo-link");
  if (repoLink && cfg.repo_url) {
    repoLink.href = cfg.repo_url;
  }

  if (isIntegration) {
    const iconBox = document.getElementById("sbx-brand-icon");
    if (iconBox) {
      const inRepoDocsDir = /\/docs\/(?:index\.html)?$/i.test(window.location.pathname || "");
      const primaryIcon = inRepoDocsDir
        ? `../custom_components/${domain}/brand/icon@2x.png`
        : "./brand/icon@2x.png";
      const fallbackIcon = inRepoDocsDir
        ? "./brand/icon@2x.png"
        : `../custom_components/${domain}/brand/icon@2x.png`;
      const img = new Image();
      img.alt = "";
      img.onload = () => {
        iconBox.textContent = "";
        iconBox.appendChild(img);
      };
      img.onerror = () => {
        if (!img.dataset.triedFallback) {
          img.dataset.triedFallback = "1";
          img.src = fallbackIcon;
        }
      };
      img.src = primaryIcon;
    }
  }
  const userWrap = document.getElementById("sbx-user-switcher-wrap");
  if (userWrap) userWrap.hidden = false;

  // Initialize Domain-Tailored Offline Mock Backend for HomeChronicle
  const pyBackend =
    isIntegration && domain === "home_chronicle"
      ? new HomeChronicleMockBackend(cfg, pushLog)
      : isIntegration
        ? new FakePythonIntegrationBackend(cfg, pushLog)
        : null;

  // Intercept window.fetch for `/api/<domain>/image` so direct `fetch()` calls in cards work on GH Pages
  if (isIntegration && pyBackend) {
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const rawUrl = typeof input === "string" ? input : input?.url || "";
      if (rawUrl.includes(`/api/${domain}/image`)) {
        const method = String(init?.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
        if (method === "POST") {
          const uploaded = await pyBackend.uploadImageFromFormData(init?.body);
          return new Response(JSON.stringify(uploaded), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        const resolved = pyBackend.resolveSignedMediaUrl(rawUrl);
        return origFetch(resolved);
      }
      return origFetch(input, init);
    };
  }

  // State machine & reference-diffed `hass` builder
  let activeTheme = "dark";
  let activeUserRole = "admin";
  let activeLayout = "card";
  let activeCardTag = slug;
  let statesMap = buildDefaultFakeStates(cfg.extra_entities || {});
  let autoFluctuateTimer = null;
  let cardEl = null;
  let splitEditorEl = null;

  const getActiveUser = () => USERS[activeUserRole] || USERS.admin;

  const pageBaseDir = new URL("./", window.location.href).href;

  function buildEntityRegistry(states) {
    const reg = {};
    for (const entityId of Object.keys(states)) {
      reg[entityId] = {
        entity_id: entityId,
        name: null,
        icon: states[entityId]?.attributes?.icon || null,
        area_id: "living_room",
        device_id: `dev_${entityId.replace(".", "_")}`,
        platform: domain || "demo",
      };
    }
    return reg;
  }

  const areasRegistry = {
    living_room: { area_id: "living_room", name: "Living Room", floor_id: "ground_floor", icon: "mdi:sofa" },
  };
  const floorsRegistry = {
    ground_floor: { floor_id: "ground_floor", name: "Ground Floor", level: 0 },
  };

  async function handleWsCommand(msg) {
    const wsType = String(msg?.type || "");
    const actionSuffix = wsType === `${domain}/mutate` && msg?.action ? ` (${msg.action})` : "";
    pushLog("WS", `${wsType}${actionSuffix}`);

    if (wsType === "frontend/get_user_data") {
      const key = `forge_sbx_ud_${getActiveUser().id}_${msg.key || "default"}`;
      let val = null;
      try {
        const raw = window.sessionStorage.getItem(key);
        val = raw ? JSON.parse(raw) : null;
      } catch (_) {}
      return { value: val };
    }

    if (wsType === "frontend/set_user_data") {
      const key = `forge_sbx_ud_${getActiveUser().id}_${msg.key || "default"}`;
      try {
        if (msg.value === null || msg.value === undefined) {
          window.sessionStorage.removeItem(key);
        } else {
          window.sessionStorage.setItem(key, JSON.stringify(msg.value));
        }
      } catch (_) {}
      return {};
    }

    if (wsType === "config/area_registry/list") {
      return Object.values(areasRegistry);
    }
    if (wsType === "config/entity_registry/list") {
      return Object.values(buildEntityRegistry(statesMap));
    }
    if (wsType === "lovelace/resources") {
      return [];
    }
    if (wsType === "history/history_during_period" || wsType === "recorder/statistics_during_period") {
      const ids = msg.entity_ids || msg.statistic_ids || ["sensor.energy_usage"];
      const out = {};
      const baseNum = Number(statesMap["sensor.energy_usage"]?.state || 1.8) || 1.8;
      for (const id of ids) {
        out[id] = Array.from({ length: 12 }, (_, idx) => {
          const tsSec = Math.floor((Date.now() - (11 - idx) * 1800 * 1000) / 1000);
          const v = Number((baseNum + Math.sin(idx * 0.7) * 0.65).toFixed(2));
          return { s: String(v), lu: tsSec, mean: v, state: v, start: tsSec * 1000 };
        });
      }
      return out;
    }

    if (isIntegration && pyBackend) {
      if (wsType === `${domain}/get_state`) {
        return pyBackend.getStateForUser(getActiveUser(), msg.include_roasts !== false);
      }
      if (wsType === `${domain}/chat/dismiss`) {
        const res = pyBackend.mutate(getActiveUser(), "dismiss_chat_message", { message_id: msg.message_id });
        renderBackendInspector();
        renderEntitiesPanel();
        return res;
      }
      if (wsType === `${domain}/chat/restore`) {
        const res = pyBackend.mutate(getActiveUser(), "restore_chat_message", {
          message_id: msg.message_id,
          restore_all: Boolean(msg.restore_all),
        });
        renderBackendInspector();
        renderEntitiesPanel();
        return res;
      }
      if (wsType === `${domain}/household_users`) {
        return [
          { id: USERS.admin.id, name: USERS.admin.name, is_admin: true },
          { id: USERS.member.id, name: USERS.member.name, is_admin: false },
          { id: USERS.guest.id, name: USERS.guest.name, is_admin: false },
        ];
      }
      if (wsType === `${domain}/mutate`) {
        try {
          const res = pyBackend.mutate(getActiveUser(), msg.action, msg.payload || {}, msg.op_id || null);
          renderBackendInspector();
          renderEntitiesPanel();
          pushLog("WS OK", `${msg.action || "mutate"} -> rev ${res?.meta?.revision ?? "?"}`);
          return res;
        } catch (err) {
          pushLog("WS ERROR", `${msg.action || "mutate"}: ${err?.message || err}`);
          throw err;
        }
      }
      if (wsType.startsWith(`${domain}/`)) {
        return pyBackend.getStateForUser(getActiveUser());
      }
    }

    return {};
  }

  async function handleServiceCall(svcDomain, service, serviceData = {}, target = {}) {
    pushLog("Service", `${svcDomain}.${service} ${JSON.stringify(serviceData || {})}`);
    const rawTargetId =
      serviceData?.entity_id ||
      target?.entity_id ||
      (svcDomain === "light"
        ? "light.living_room"
        : svcDomain === "climate"
          ? "climate.living_room"
          : svcDomain === "media_player"
            ? "media_player.lounge_speaker"
            : "");
    const targetIds = Array.isArray(rawTargetId) ? rawTargetId : rawTargetId ? [rawTargetId] : [];

    if (svcDomain === "light") {
      for (const id of targetIds) {
        const cur = statesMap[id];
        if (!cur) continue;
        const nextState =
          service === "turn_off" ? "off" : service === "toggle" ? (cur.state === "on" ? "off" : "on") : "on";
        const nextAttrs = { ...cur.attributes };
        if (serviceData.brightness !== undefined) nextAttrs.brightness = Number(serviceData.brightness);
        if (serviceData.brightness_pct !== undefined) {
          nextAttrs.brightness = Math.round((Number(serviceData.brightness_pct) / 100) * 255);
        }
        if (Array.isArray(serviceData.rgb_color)) nextAttrs.rgb_color = serviceData.rgb_color;
        if (Array.isArray(serviceData.hs_color)) nextAttrs.hs_color = serviceData.hs_color;
        mutateEntityState(id, nextState, nextAttrs);
      }
      return {};
    }

    if (svcDomain === "climate") {
      for (const id of targetIds) {
        const cur = statesMap[id];
        if (!cur) continue;
        const nextMode = serviceData.hvac_mode || cur.state;
        const nextAttrs = { ...cur.attributes };
        if (serviceData.temperature !== undefined) nextAttrs.temperature = Number(serviceData.temperature);
        if (serviceData.target_temp_low !== undefined) nextAttrs.target_temp_low = Number(serviceData.target_temp_low);
        if (serviceData.target_temp_high !== undefined) nextAttrs.target_temp_high = Number(serviceData.target_temp_high);
        mutateEntityState(id, nextMode, nextAttrs);
      }
      return {};
    }

    if (svcDomain === "media_player") {
      for (const id of targetIds) {
        const cur = statesMap[id];
        if (!cur) continue;
        let nextSt = cur.state;
        if (service === "media_play") nextSt = "playing";
        else if (service === "media_pause") nextSt = "paused";
        else if (service === "media_stop") nextSt = "idle";
        else if (service === "media_play_pause") nextSt = cur.state === "playing" ? "paused" : "playing";
        const nextAttrs = { ...cur.attributes };
        if (serviceData.volume_level !== undefined) nextAttrs.volume_level = Number(serviceData.volume_level);
        if (serviceData.is_volume_muted !== undefined) nextAttrs.is_volume_muted = Boolean(serviceData.is_volume_muted);
        mutateEntityState(id, nextSt, nextAttrs);
      }
      return {};
    }

    if (svcDomain === "homeassistant") {
      for (const id of targetIds) {
        const cur = statesMap[id];
        if (!cur) continue;
        const nextSt =
          service === "turn_off" ? "off" : service === "turn_on" ? "on" : cur.state === "on" ? "off" : "on";
        mutateEntityState(id, nextSt, cur.attributes);
      }
      return {};
    }

    if (svcDomain === "weather" && service === "get_forecasts") {
      const out = {};
      for (const id of targetIds.length ? targetIds : ["weather.home"]) {
        out[id] = { forecast: buildForecastEntries(statesMap[id]) };
      }
      return { response: out };
    }

    if (isIntegration && pyBackend && svcDomain === domain) {
      pyBackend.mutate(getActiveUser(), service, serviceData || {});
      renderBackendInspector();
      return {};
    }

    return {};
  }

  const connectionShim = {
    sendMessagePromise: (msg) => handleWsCommand(msg),
    subscribeMessage: async (callback, subscribeMsg) => {
      const wsType = String(subscribeMsg?.type || "");
      pushLog("WS Subscribe", wsType);
      if (isIntegration && pyBackend && wsType === `${domain}/subscribe`) {
        return pyBackend.subscribe(getActiveUser, callback);
      }
      if (isIntegration && pyBackend && wsType === `${domain}/chat/subscribe` && typeof pyBackend.subscribeChat === "function") {
        return pyBackend.subscribeChat(getActiveUser, callback, subscribeMsg?.include_roasts !== false);
      }
      if (wsType === "weather/subscribe_forecast") {
        const entId = subscribeMsg.entity_id || "weather.home";
        callback({ type: subscribeMsg.forecast_type || "daily", forecast: buildForecastEntries(statesMap[entId]) });
        return () => {};
      }
      return () => {};
    },
    subscribeEvents: async (_cb, eventType) => {
      pushLog("Event Subscribe", eventType || "*");
      return () => {};
    },
  };

  function createHassSnapshot() {
    const darkMode = activeTheme === "dark";
    const devicesRegistry = {};
    for (const entityId of Object.keys(statesMap)) {
      const devId = `dev_${entityId.replace(".", "_")}`;
      devicesRegistry[devId] = {
        id: devId,
        name: statesMap[entityId]?.attributes?.friendly_name || entityId,
        area_id: "living_room",
      };
    }

    return {
      states: statesMap,
      entities: buildEntityRegistry(statesMap),
      devices: devicesRegistry,
      areas: areasRegistry,
      floors: floorsRegistry,
      services:
        cfg.services && typeof cfg.services === "object"
          ? cfg.services[domain]
            ? cfg.services
            : { [domain]: cfg.services }
          : {},
      config: {
        latitude: 37.7749,
        longitude: -122.4194,
        elevation: 12,
        unit_system: {
          length: "km",
          mass: "kg",
          pressure: "hPa",
          temperature: "°C",
          volume: "L",
          wind_speed: "km/h",
        },
        location_name: "Sandbox Home",
        time_zone: "UTC",
        components: ["frontend", "lovelace", "sun", "weather", "light", "climate", "media_player", ...(isIntegration ? [domain] : [])],
        version: "2026.12.0",
        state: "RUNNING",
      },
      user: getActiveUser(),
      themes: {
        default_theme: "default",
        default_dark_theme: null,
        themes: {},
        darkMode,
        theme: "default",
      },
      selectedTheme: { theme: "default", dark: darkMode },
      language: "en",
      selectedLanguage: "en",
      locale: {
        language: "en",
        number_format: "language",
        time_format: "24",
        date_format: "language",
        time_zone: "local",
        first_weekday: "monday",
      },
      panels: {},
      connected: true,
      connection: connectionShim,
      auth: {
        data: {
          hassUrl: pageBaseDir,
          access_token: "sandbox_static_token",
        },
      },
      hassUrl(path = "") {
        const clean = String(path || "");
        if (/^(?:https?:|data:|blob:)/i.test(clean)) return clean;
        return new URL(clean.replace(/^\/+/, ""), pageBaseDir).href;
      },
      callService: handleServiceCall,
      callWS: handleWsCommand,
      callApi: async (method, apiPath, parameters) => {
        pushLog(`API ${method}`, apiPath);
        if (isIntegration && pyBackend && String(apiPath).includes(`${domain}/image`)) {
          if (String(method).toUpperCase() === "POST") {
            return pyBackend.uploadImageFromFormData(parameters);
          }
        }
        return {};
      },
      fetchWithAuth: (path, init) => window.fetch(path, init),
      localize(key) {
        const tail = String(key || "").split(".").pop() || "";
        return tail.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      },
      loadBackendTranslation: async () => (key) => key,
      formatEntityState(stateObj, overrideState) {
        if (!stateObj) return "Unavailable";
        const raw = overrideState !== undefined ? overrideState : stateObj.state;
        const unit = stateObj.attributes?.unit_of_measurement;
        if (unit !== undefined && unit !== "" && !Number.isNaN(Number(raw))) {
          return `${raw} ${unit}`;
        }
        const s = String(raw ?? "");
        return s ? s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unavailable";
      },
      formatEntityAttributeValue(stateObj, attr, overrideVal) {
        if (!stateObj) return "";
        const val = overrideVal !== undefined ? overrideVal : stateObj.attributes?.[attr];
        if (val === undefined || val === null) return "";
        if (attr.includes("temperature")) {
          return `${val} ${stateObj.attributes?.temperature_unit || stateObj.attributes?.unit_of_measurement || "°C"}`;
        }
        return String(val);
      },
      formatEntityAttributeName(_stateObj, attr) {
        return String(attr || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      },
      formatEntityStateToParts(stateObj, overrideState) {
        const raw = overrideState !== undefined ? overrideState : stateObj?.state ?? "";
        const unit = stateObj?.attributes?.unit_of_measurement;
        const parts = [{ type: "value", value: String(raw) }];
        if (unit) {
          parts.push({ type: "literal", value: " " }, { type: "unit", value: String(unit) });
        }
        return parts;
      },
      formatEntityAttributeValueToParts(stateObj, attr, overrideVal) {
        const val = overrideVal !== undefined ? overrideVal : stateObj?.attributes?.[attr] ?? "";
        return [{ type: "value", value: String(val) }];
      },
      formatEntityName(stateObj, nameSpec, options) {
        if (typeof nameSpec === "string") return nameSpec;
        const friendly = stateObj?.attributes?.friendly_name || stateObj?.entity_id || "";
        if (!nameSpec) return friendly;
        const items = Array.isArray(nameSpec) ? nameSpec : [nameSpec];
        const sep = options?.separator ?? " ";
        const resolved = items
          .map((item) => {
            if (!item || typeof item !== "object") return "";
            if (item.type === "text") return item.text || "";
            if (item.type === "area") return "Living Room";
            if (item.type === "floor") return "Ground Floor";
            return friendly;
          })
          .filter(Boolean);
        return resolved.join(sep) || friendly;
      },
    };
  }

  let currentHass = createHassSnapshot();

  function pushHassToMountedElements() {
    currentHass = createHassSnapshot();
    if (cardEl) {
      cardEl.hass = currentHass;
    }
    if (splitEditorEl) {
      splitEditorEl.hass = currentHass;
    }
    if (window.__FORGE_SANDBOX__) {
      window.__FORGE_SANDBOX__.hass = currentHass;
    }
  }

  function mutateEntityState(entityId, nextState, nextAttributes = null) {
    const prev = statesMap[entityId];
    if (!prev) return;
    const ts = nowIso();
    const updatedObj = {
      ...prev,
      state: String(nextState),
      attributes: nextAttributes ? { ...nextAttributes } : { ...prev.attributes },
      last_changed: String(nextState) !== prev.state ? ts : prev.last_changed,
      last_updated: ts,
    };
    // Reference-diff safe copy: unchanged entities keep their exact object identity!
    statesMap = {
      ...statesMap,
      [entityId]: updatedObj,
    };

    if (entityId === "weather.home" && statesMap["sun.sun"]) {
      const isNight = String(nextState) === "clear-night";
      statesMap = {
        ...statesMap,
        "sun.sun": {
          ...statesMap["sun.sun"],
          state: isNight ? "below_horizon" : "above_horizon",
          attributes: {
            ...statesMap["sun.sun"].attributes,
            elevation: isNight ? -14.2 : 41.8,
          },
          last_updated: ts,
        },
      };
    }

    pushHassToMountedElements();
    renderEntitiesPanel();
  }

  // Import primary and any companion card bundles
  const bundles = Array.isArray(cfg.bundles) && cfg.bundles.length > 0
    ? cfg.bundles
    : [
        {
          tag: slug,
          title: cfg.card_title,
          candidates: isIntegration
            ? [`./frontend/${slug}.js`, `./${domain}_static/${slug}.js`, `../custom_components/${domain}/frontend/${slug}.js`]
            : [`./${slug}.js`, `../${slug}.js`],
        },
      ];

  for (const bundle of bundles) {
    await importFirstAvailable(bundle.candidates);
  }

  const cardChoices = [];
  const seenCardTags = new Set();
  for (const b of bundles) {
    if (!b?.tag || seenCardTags.has(b.tag)) continue;
    seenCardTags.add(b.tag);
    cardChoices.push({ tag: b.tag, title: b.title || b.tag });
  }
  if (Array.isArray(window.customCards)) {
    for (const entry of window.customCards) {
      const candTag = String(entry?.type || "").replace(/^custom:/, "").trim();
      if (!candTag || seenCardTags.has(candTag) || !customElements.get(candTag)) continue;
      seenCardTags.add(candTag);
      cardChoices.push({ tag: candTag, title: entry?.name || candTag });
    }
  }

  if (cardChoices.length > 1) {
    const switcherWrap = document.getElementById("sbx-card-switcher-wrap");
    const switcher = document.getElementById("sbx-card-switcher");
    if (switcherWrap && switcher) {
      switcherWrap.hidden = false;
      switcher.innerHTML = cardChoices
        .map(
          (c) =>
            `<option value="${escapeSandboxHtml(c.tag)}" ${c.tag === activeCardTag ? "selected" : ""}>${escapeSandboxHtml(c.title)}</option>`
        )
        .join("");
      switcher.addEventListener("change", () => {
        activeCardTag = switcher.value;
        mountStage();
      });
    }
  }

  const stagePane = document.getElementById("sbx-stage-pane");
  const stageMount = document.getElementById("sbx-stage-mount");
  let activeCardConfigs = {};

  function getCardConfigForTag(tag) {
    if (activeCardConfigs[tag]) return deepClone(activeCardConfigs[tag]);
    const CardCtor = customElements.get(tag);
    let stub = {};
    if (CardCtor && typeof CardCtor.getStubConfig === "function") {
      try {
        stub = CardCtor.getStubConfig(currentHass, Object.keys(statesMap), Object.keys(statesMap)) || {};
      } catch (_) {
        stub = CardCtor.getStubConfig() || {};
      }
    }
    const seeded = {
      type: `custom:${tag}`,
      ...deepClone(stub),
      ...(tag === slug && cfg.initial_card_config ? deepClone(cfg.initial_card_config) : {}),
    };
    if (!seeded.card_id) {
      seeded.card_id = `sandbox_${tag.replace(/-/g, "_")}`;
    }
    activeCardConfigs[tag] = seeded;
    return deepClone(seeded);
  }

  function mountStage() {
    if (!stageMount || !stagePane) return;
    stagePane.dataset.layout = activeLayout;
    stageMount.innerHTML = "";
    splitEditorEl = null;

    let resolvedTag = activeCardTag;
    let CardCtor = customElements.get(resolvedTag);
    if (!CardCtor && Array.isArray(window.customCards) && window.customCards.length > 0) {
      for (const entry of window.customCards) {
        const candTag = String(entry?.type || "").replace(/^custom:/, "");
        if (candTag && customElements.get(candTag)) {
          resolvedTag = candTag;
          activeCardTag = candTag;
          CardCtor = customElements.get(candTag);
          break;
        }
      }
    }
    if (!CardCtor) {
      throw new Error(`Custom element <${activeCardTag}> did not register.`);
    }

    const cardConfig = getCardConfigForTag(resolvedTag);
    const el = document.createElement(resolvedTag);
    el.addEventListener("hass-more-info", (ev) => {
      pushLog("hass-more-info", ev.detail?.entityId || "(none)");
    });

    if (activeLayout === "panel") {
      const panelWrap = document.createElement("hui-panel-view");
      el.isPanel = true;
      el.setConfig(cardConfig);
      panelWrap.appendChild(el);
      stageMount.appendChild(panelWrap);
    } else if (activeLayout === "split-editor") {
      const cardCol = document.createElement("div");
      cardCol.style.minWidth = "0";
      el.setConfig(cardConfig);
      cardCol.appendChild(el);

      const editorCol = document.createElement("div");
      editorCol.className = "sbx-editor-card";
      const editorHeading = document.createElement("h2");
      editorHeading.textContent = `Visual Card Editor (<${activeCardTag}-editor>)`;
      editorCol.appendChild(editorHeading);

      if (typeof CardCtor.getConfigElement === "function") {
        Promise.resolve(CardCtor.getConfigElement()).then((ed) => {
          if (!ed) return;
          splitEditorEl = ed;
          ed.hass = currentHass;
          if (typeof ed.setConfig === "function") {
            ed.setConfig(cardConfig);
          }
          ed.addEventListener("config-changed", (ev) => {
            const nextCfg = ev.detail?.config;
            if (!nextCfg) return;
            activeCardConfigs[activeCardTag] = deepClone(nextCfg);
            pushLog("config-changed", JSON.stringify(nextCfg));
            el.setConfig(deepClone(nextCfg));
            renderBackendInspector();
          });
          editorCol.appendChild(ed);
        });
      }
      stageMount.append(cardCol, editorCol);
    } else {
      el.isPanel = false;
      el.setConfig(cardConfig);
      stageMount.appendChild(el);
    }

    cardEl = el;
    cardEl.hass = currentHass;

    if (window.__FORGE_SANDBOX__) {
      window.__FORGE_SANDBOX__.cardEl = cardEl;
      window.__FORGE_SANDBOX__.activeCardTag = activeCardTag;
    }
    renderBackendInspector();
  }

  /* ------------------------------ UI Controls ---------------------------- */

  function renderEntitiesPanel() {
    const panel = document.getElementById("sbx-entities-panel");
    if (!panel || !pyBackend) return;

    const st = pyBackend.state || {};
    const house = st.house || {};
    const budget = st.budget || {};
    const mode = house.operating_mode || "lite";
    const persona = house.narrator_persona || "observant_home";
    const msgCount = (st.group_chat || []).filter((m) => !m.dismissed).length;
    const castCount = Number(house.cast_count || 0);

    const personas = [
      { id: "observant_home", label: "Observant Home" },
      { id: "weary_foundation", label: "Weary Foundation" },
      { id: "dignified_manor", label: "Dignified Manor" },
      { id: "smart_chassis", label: "Smart Grid Chassis" },
      { id: "deadpan_house", label: "Deadpan House" },
      { id: "off", label: "Off (Paused)" },
    ];

    panel.innerHTML = `
      <div class="sbx-entity-box" data-hc-sim="mode">
        <div class="sbx-entity-head">
          <div>
            <div class="sbx-entity-name">Operating Mode &amp; House Voice</div>
            <div class="sbx-entity-id">Path A (Local) vs. Path B (Assist / LLM)</div>
          </div>
          <span class="sbx-state-badge">${castCount} cast</span>
        </div>
        <div class="sbx-chip-row">
          <button type="button" class="sbx-chip" data-hc-mode="lite" data-active="${mode === "lite"}">
            Local Banter
          </button>
          <button type="button" class="sbx-chip" data-hc-mode="full" data-active="${mode === "full"}">
            Assist / LLM (${Number(budget.remaining ?? 0)}/${Number(budget.daily_cap ?? 40)})
          </button>
        </div>
        <div class="sbx-field-row">
          <span>House Voice</span>
          <select class="sbx-select" data-hc-persona aria-label="Simulated House Voice">
            ${personas
              .map(
                (p) =>
                  `<option value="${escapeSandboxHtml(p.id)}"${p.id === persona ? " selected" : ""}>${escapeSandboxHtml(p.label)}</option>`
              )
              .join("")}
          </select>
        </div>
      </div>

      <div class="sbx-entity-box" data-hc-sim="events">
        <div class="sbx-entity-head">
          <div>
            <div class="sbx-entity-name">Simulate Appliance Events</div>
            <div class="sbx-entity-id">Trigger multi-turn household rivalries</div>
          </div>
          <span class="sbx-state-badge">${msgCount} msgs</span>
        </div>
        <div class="sbx-chip-row">
          <button type="button" class="sbx-btn" data-hc-act="draft-rivalry">
            Open Patio Door (Draft Rivalry)
          </button>
          <button type="button" class="sbx-btn" data-hc-act="laundry-handoff">
            Finish Washer (Dryer Groan)
          </button>
          <button type="button" class="sbx-btn" data-hc-act="power-surge">
            Spike Home Power (4.2 kW)
          </button>
          <button type="button" class="sbx-btn" data-hc-act="roast">
            Send Playful Roast
          </button>
        </div>
      </div>

      <div class="sbx-entity-box" data-hc-sim="actions">
        <div class="sbx-entity-head">
          <div>
            <div class="sbx-entity-name">Integration Services</div>
            <div class="sbx-entity-id">home_chronicle.* actions</div>
          </div>
          <span class="sbx-state-badge">rev ${Number(st.revision || 1)}</span>
        </div>
        <div class="sbx-chip-row">
          <button type="button" class="sbx-chip" data-hc-act="prompt-banter">Prompt Roll Call</button>
          <button type="button" class="sbx-chip" data-hc-act="clear-chat">Clear Chat History</button>
        </div>
      </div>
    `;

    for (const btn of panel.querySelectorAll("[data-hc-mode]")) {
      btn.addEventListener("click", () => {
        pyBackend.setMode(btn.dataset.hcMode);
        renderEntitiesPanel();
        renderBackendInspector();
      });
    }

    panel.querySelector("[data-hc-persona]")?.addEventListener("change", (ev) => {
      pyBackend.setPersona(ev.target.value);
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="draft-rivalry"]')?.addEventListener("click", () => {
      pyBackend.simulateDraftRivalry();
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="laundry-handoff"]')?.addEventListener("click", () => {
      pyBackend.simulateLaundryHandoff();
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="power-surge"]')?.addEventListener("click", () => {
      pyBackend.simulatePowerSurge();
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="roast"]')?.addEventListener("click", () => {
      pyBackend.simulateRoast();
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="prompt-banter"]')?.addEventListener("click", () => {
      pyBackend.mutate(getActiveUser(), "prompt_banter", {});
      renderEntitiesPanel();
      renderBackendInspector();
    });

    panel.querySelector('[data-hc-act="clear-chat"]')?.addEventListener("click", () => {
      try {
        pyBackend.mutate(getActiveUser(), "clear_chat_history", {});
      } catch (err) {
        pushLog("Guard", String(err?.message || err));
      }
      renderEntitiesPanel();
      renderBackendInspector();
    });
  }

  function renderBackendInspector() {
    const panel = document.getElementById("sbx-backend-panel");
    if (!panel) return;
    const activeCfg = activeCardConfigs[activeCardTag] || {};

    if (isIntegration && pyBackend) {
      const domainSvcsMap =
        cfg.services && typeof cfg.services === "object"
          ? cfg.services[domain] || cfg.services
          : {};
      const domainSvcs = Object.keys(domainSvcsMap);
      const wsCmds = cfg.ws_commands || [`${domain}/get_state`, `${domain}/subscribe`, `${domain}/mutate`];
      panel.innerHTML = `
        <div class="sbx-entity-box">
          <div class="sbx-entity-head">
            <div class="sbx-entity-name">Simulated Python Integration (\`${escapeSandboxHtml(domain)}\`)</div>
            <span class="sbx-state-badge">rev ${Number(pyBackend.state.revision) || 1}</span>
          </div>
          <div class="sbx-entity-id">Active WS: ${escapeSandboxHtml(wsCmds.join(", "))}</div>
          ${
            domainSvcs.length > 0
              ? `<div class="sbx-chip-row">${domainSvcs
                  .map(
                    (svc) =>
                      `<button type="button" class="sbx-chip" data-run-svc="${escapeSandboxHtml(svc)}">${escapeSandboxHtml(`${domain}.${svc}`)}</button>`
                  )
                  .join("")}</div>`
              : ""
          }
          <pre class="sbx-code" data-sandbox-role="integration-store-json">${escapeSandboxHtml(
            JSON.stringify(pyBackend.state, null, 2)
          )}</pre>
        </div>
        <div class="sbx-entity-box">
          <div class="sbx-entity-name">Active Card Config (\`custom:${escapeSandboxHtml(activeCardTag)}\`)</div>
          <pre class="sbx-code">${escapeSandboxHtml(JSON.stringify(activeCfg, null, 2))}</pre>
        </div>
      `;
      for (const btn of panel.querySelectorAll("[data-run-svc]")) {
        btn.addEventListener("click", () => {
          handleServiceCall(domain, btn.dataset.runSvc, {});
        });
      }
    } else {
      const gridOpts = typeof cardEl?.getGridOptions === "function" ? cardEl.getGridOptions() : null;
      const cardSize = typeof cardEl?.getCardSize === "function" ? cardEl.getCardSize() : null;
      panel.innerHTML = `
        <div class="sbx-entity-box">
          <div class="sbx-entity-head">
            <div class="sbx-entity-name">Card Config (\`custom:${escapeSandboxHtml(activeCardTag)}\`)</div>
            <span class="sbx-state-badge">Size: ${escapeSandboxHtml(cardSize ?? "?")}</span>
          </div>
          ${
            gridOpts
              ? `<div class="sbx-entity-id">getGridOptions(): ${escapeSandboxHtml(JSON.stringify(gridOpts))}</div>`
              : ""
          }
          <pre class="sbx-code">${escapeSandboxHtml(JSON.stringify(activeCfg, null, 2))}</pre>
        </div>
      `;
    }
  }

  // Wire topbar & tab events
  for (const tabBtn of document.querySelectorAll(".sbx-tab")) {
    tabBtn.addEventListener("click", () => {
      const target = tabBtn.dataset.tab;
      for (const b of document.querySelectorAll(".sbx-tab")) {
        b.setAttribute("aria-selected", String(b === tabBtn));
      }
      for (const p of document.querySelectorAll(".sbx-tab-panel")) {
        p.dataset.active = String(p.dataset.panel === target);
      }
    });
  }

  document.getElementById("sbx-theme-btn")?.addEventListener("click", (ev) => {
    activeTheme = activeTheme === "dark" ? "light" : "dark";
    document.documentElement.dataset.haTheme = activeTheme;
    ev.currentTarget.textContent = `Theme: ${activeTheme === "dark" ? "Dark" : "Light"}`;
    pushHassToMountedElements();
  });

  document.getElementById("sbx-sidebar-btn")?.addEventListener("click", () => {
    const ws = document.getElementById("sbx-workspace");
    if (ws) {
      ws.dataset.sidebar = ws.dataset.sidebar === "closed" ? "open" : "closed";
    }
  });

  document.getElementById("sbx-layout-select")?.addEventListener("change", (ev) => {
    activeLayout = ev.target.value;
    mountStage();
  });

  document.getElementById("sbx-grid-cols")?.addEventListener("input", (ev) => {
    const cols = Number(ev.target.value) || 12;
    const px = Math.round((cols / 12) * 620);
    stagePane?.style.setProperty("--sbx-sections-width", `${px}px`);
    const lbl = document.getElementById("sbx-grid-label");
    if (lbl) lbl.textContent = `Sections Grid: ${cols} / 12 columns (${px}px)`;
  });

  document.getElementById("sbx-user-switcher")?.addEventListener("change", (ev) => {
    activeUserRole = ev.target.value;
    pushLog("Auth Switch", `${getActiveUser().name} (is_admin=${getActiveUser().is_admin})`);
    pushHassToMountedElements();
    if (pyBackend) pyBackend._notifySubscribers();
  });

  document.getElementById("sbx-reset-btn")?.addEventListener("click", () => {
    try {
      window.sessionStorage.clear();
      for (const k of Object.keys(window.localStorage)) {
        if (k.includes(slug.replace(/-/g, "_")) || k.includes(slug)) {
          window.localStorage.removeItem(k);
        }
      }
    } catch (_) {}
    statesMap = buildDefaultFakeStates(cfg.extra_entities || {});
    activeCardConfigs = {};
    if (pyBackend) pyBackend.reset();
    pushHassToMountedElements();
    renderEntitiesPanel();
    mountStage();
    pushLog("Reset", "Restored default in-memory entities & card state");
  });

  window.__FORGE_SANDBOX__ = {
    ready: false,
    mode: cfg.target_type,
    slug,
    domain,
    cardEl: null,
    hass: currentHass,
    pyBackend,
    callLog,
    setEntityState: mutateEntityState,
    switchUser(role) {
      activeUserRole = role === "member" ? "member" : "admin";
      const sel = document.getElementById("sbx-user-switcher");
      if (sel) sel.value = activeUserRole;
      pushHassToMountedElements();
      if (pyBackend) pyBackend._notifySubscribers();
    },
    switchTheme(theme) {
      activeTheme = theme === "light" ? "light" : "dark";
      document.documentElement.dataset.haTheme = activeTheme;
      pushHassToMountedElements();
    },
    switchLayout(layout) {
      activeLayout = layout;
      mountStage();
    },
  };

  renderEntitiesPanel();
  mountStage();
  window.__FORGE_SANDBOX__.ready = true;
  document.body.dataset.sandboxReady = "true";
}

bootstrapSandbox().catch((err) => {
  console.error("[forge-ha-sandbox] Failed to initialize sandbox:", err);
  const banner = document.getElementById("sbx-error-banner");
  if (banner) {
    banner.style.display = "block";
    banner.textContent = `Sandbox initialization error: ${err?.message || err}`;
  }
  document.body.dataset.sandboxError = String(err?.message || err);
});
