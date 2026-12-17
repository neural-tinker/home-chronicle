# HomeChronicle

[![HACS Custom](https://img.shields.io/badge/HACS-Pending%20Approval%20(Custom%20Repo)-f59e0b.svg?style=flat-square)](https://www.hacs.xyz/)
[![Live Sandbox](https://img.shields.io/badge/Live%20Sandbox-GitHub%20Pages-0ea5e9.svg?style=flat-square)](https://neural-tinker.github.io/home-chronicle/)
[![Zero Helpers](https://img.shields.io/badge/Home%20Assistant-Zero%20Helpers-18BCF2.svg?style=flat-square)](https://www.home-assistant.io/)
[![Version](https://img.shields.io/badge/version-v1.0.0-10b981.svg?style=flat-square)](./CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)

Household RPG streaks, achievements, On This Day almanac, and Appliance Group Chat.

![HomeChronicle Preview](https://raw.githubusercontent.com/neural-tinker/home-chronicle/main/dist/home-chronicle-story.gif)

> **Try It Live in Your Browser (No Install Required):** Open the [**Interactive GitHub Pages Sandbox**](https://neural-tinker.github.io/home-chronicle/) to test **HomeChronicle**, Admin vs. Non-Admin household user roles, simulated backend interactions, and Light/Dark themes right in your browser.

---

## Installation

### Option 1: Manual Installation

1. Copy `custom_components/home_chronicle/` from the [latest release](https://github.com/neural-tinker/home-chronicle/releases/latest) into `<config>/custom_components/home_chronicle/`.
2. **Restart Home Assistant**.
3. Complete the **Important — Add the Integration** step below.

### Option 2: HACS / Home Assistant Marketplace — Custom Repository *(Pending Default Catalog Approval)*

> **Note:** Built-in catalog search in HACS / Home Assistant Marketplace is currently **pending [`hacs/default`](https://github.com/hacs/default) review**. Until merged into the default catalog, add this repository as a Custom Repository:

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=neural-tinker&repository=home-chronicle&category=integration)

1. Open **HACS** (or **Settings → Marketplace** on Home Assistant `2026.11+`).
2. Open **⋮ (top right) → Custom repositories**, paste `https://github.com/neural-tinker/home-chronicle`, select category **Integration**, and click **Add**.
3. Select **HomeChronicle**, click **Download**, and **restart Home Assistant**.
4. Complete the **Important — Add the Integration** step below.

#### <span style="color: #dc2626;">🔴 Important — Required Final Step: Add the Integration!</span>

![Important](https://img.shields.io/badge/IMPORTANT-You%20MUST%20Add%20the%20Integration%20After%20Restarting-dc2626?style=flat-square)

> [!CAUTION]
> **Downloading via HACS or copying files into `custom_components/` only places the files on disk—the custom card will NOT appear until you add the integration!**
> After restarting Home Assistant, go to **Settings → Devices & Services → + Add Integration**, search for **HomeChronicle**, and click **Submit** (or click the button below). Adding the integration starts the backend and automatically registers `/home_chronicle_static/home-chronicle.js?v=1.0.0` in Lovelace Dashboard Resources.

[![Open your Home Assistant instance and start setting up a new integration.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=home_chronicle)

---

## Configuration

Add **HomeChronicle** from the Home Assistant **Add Card** picker, tune display settings visually in **Edit Mode** or the in-card **Settings Gear** drawer, or configure it in YAML.

### Minimal YAML

```yaml
type: custom:home-chronicle
```

### Full YAML Configuration

```yaml
type: custom:home-chronicle
# card_id: home_chronicle_abc1234  # Optional; auto-generated per card instance when omitted
admin_lock: true
title: HomeChronicle
show_header: true
haptics: true
default_tab: chronicle
hide_roasts: false
show_streaks: true
show_budget_badge: true
max_chat_messages: 20
height_mode: auto
card_height: 520
```

### YAML Options

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `card_id` | `string` | Auto-generated | Unique card instance ID used for per-card Live Settings Drawer overrides (`localStorage` + `frontend/set_user_data`). |
| `admin_lock` | `boolean` | `true` | Visible only to Home Assistant Admins at the top of the Settings Drawer; when checked, hides card settings and the Settings Gear completely from non-admin users. |
| `title` | `string` | `"HomeChronicle"` | Header title displayed on the card. |
| `show_header` | `boolean` | `true` | Show or hide the House Level hero header and XP progress bar. |
| `haptics` | `boolean` | `true` | Enable native Home Assistant Companion App haptic feedback (`window` `haptic` events, zero audio). |
| `default_tab` | `string` | `"chronicle"` | Initial active view tab: `"chronicle"` (Streaks & Quests), `"chat"` (Appliance Group Chat), or `"almanac"` (On This Day & Unlocks). |
| `hide_roasts` | `boolean` | `false` | Filter out `is_roast: true` Group Chat messages on shared family dashboards. |
| `show_streaks` | `boolean` | `true` | Display the household `avoidance` and `habit` streak cards at the top of the Chronicle tab. |
| `show_budget_badge` | `boolean` | `true` | Display the active narrator persona and Local / LLM daily budget pill in the header. |
| `max_chat_messages` | `number` | `20` | Maximum number of Group Chat messages shown in the feed (`5`–`50`, step `5`). |
| `height_mode` | `string` | `"auto"` | `"auto"` (full-screen on Panel & Google Cast), `"fullscreen"`, or `"fixed"`. |
| `card_height` | `number` | `520` | Fixed card height in pixels (`320`–`860`, step `20`). |

---

## Services

| Service | Description | Fields |
| :--- | :--- | :--- |
| `home_chronicle.dismiss_quest` | Remove an active LLM-generated quest from HomeChronicle. | `quest_id` |
| `home_chronicle.reroll_quests` | Trigger a guarded Assist / LLM quest refresh consuming 1 priority budget credit. | None |
| `home_chronicle.dismiss_chat_message` | Mark an Appliance Group Chat message as dismissed. | `message_id` |
| `home_chronicle.trigger_weekly_recap` | Generate a structured Household RPG Recap summary. | None |

```yaml
action: home_chronicle.dismiss_quest
data:
  quest_id: llm_a1b2c3d4
```

---

## Troubleshooting

1. **Can't see `HomeChronicle` in the "Add Card" picker (or seeing `"Custom element doesn't exist: home-chronicle"` )?**
   - **You likely forgot to add the integration after restarting!** Installing via HACS or copying `<config>/custom_components/home_chronicle/` does **not** activate the card by itself. Go to **Settings → Devices & Services → + Add Integration**, search for **HomeChronicle**, and click **Submit**. *(Do not manually add `/local/...` dashboard resources—activating the integration serves and registers `/home_chronicle_static/home-chronicle.js` automatically.)*

2. **`HomeChronicle` doesn't appear when searching in `Settings → Devices & Services → + Add Integration`?**
   - **Did you do a full Home Assistant restart?** Go to **Developer Tools → YAML → Restart → Restart Home Assistant** (a *Quick Reload* will not discover new `custom_components/`).
   - **Refresh your browser's cached integration list:** Hard-refresh the **Devices & Services** page (`Ctrl+Shift+R` on Windows/Linux or `Cmd+Shift+R` on macOS).
   - **Check manual folder path & naming:** Confirm `manifest.json` sits directly at `<config>/custom_components/home_chronicle/manifest.json` (using underscores `home_chronicle`, not nested inside an extra subfolder).

3. **Home Assistant Companion App (iOS / Android) or wall tablet still shows `"Custom element doesn't exist"` or an older version after installing/updating?**
   - Mobile WebViews aggressively cache frontend JS modules. In the Companion App, open **Settings → Companion App → Troubleshooting → Reset Frontend Cache** (or force-close and reopen the app). On desktop browsers, press `Ctrl+Shift+R` / `Cmd+Shift+R`.

4. **Using YAML-mode Lovelace dashboards (`lovelace: mode: yaml`)?**
   - First confirm **HomeChronicle** is added under **Settings → Devices & Services**. The integration calls `add_extra_js_url` automatically for YAML mode, but if your setup requires explicit `resources:` entries in `configuration.yaml`, add:
     ```yaml
     url: /home_chronicle_static/home-chronicle.js
     type: module
     ```

5. **Removed the files in HACS or `custom_components/` first, and now see a `404` console error for `/home_chronicle_static/home-chronicle.js`?**
   - Deleting the integration entry in **Settings → Devices & Services → HomeChronicle → ⋮ → Delete** *before* uninstalling the files automatically removes the Lovelace resource. If you already deleted the files first, open **Settings → Dashboards → ⋮ (top right) → Resources** and delete the leftover `/home_chronicle_static/home-chronicle.js` entry.

---

## Uninstalling

1. Remove any `custom:home-chronicle` cards from your dashboards.
2. Go to **Settings → Devices & Services → HomeChronicle → ⋮ → Delete** (automatically cleans up the Lovelace Dashboard Resource, `<config>/.storage/home_chronicle`, and `<config>/.storage/home_chronicle_media/`).
3. Remove **HomeChronicle** in HACS / Marketplace (or delete `<config>/custom_components/home_chronicle/`) and restart Home Assistant.

---

## License

Released under the [MIT License](./LICENSE).
