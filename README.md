# HomeChronicle

[![HACS Custom](https://img.shields.io/badge/HACS-Pending%20Approval%20(Custom%20Repo)-f59e0b.svg?style=flat-square)](https://www.hacs.xyz/)
[![Live Sandbox](https://img.shields.io/badge/Live%20Sandbox-GitHub%20Pages-0ea5e9.svg?style=flat-square)](https://neural-tinker.github.io/home-chronicle/)
[![Zero Helpers](https://img.shields.io/badge/Home%20Assistant-Zero%20Helpers-18BCF2.svg?style=flat-square)](https://www.home-assistant.io/)
[![Version](https://img.shields.io/badge/version-v1.0.1-10b981.svg?style=flat-square)](./CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)

Self-contained **Home Assistant Custom Integration + Companion Lovelace Card** (`custom_components/home_chronicle/`, `v1.0.1`) that operates as a passive **Shadow Observer** alongside Home Assistant's state machine—turning real household device transitions into crystal-clear **Spark Quests**, daily Habit & Guard streaks, a Recorder-independent `"On This Day"` almanac, and lively Appliance House Chat.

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
> After restarting Home Assistant, go to **Settings → Devices & Services → + Add Integration**, search for **HomeChronicle**, and click **Submit** (or click the button below). Adding the integration starts the backend and automatically registers `/home_chronicle_static/home-chronicle.js?v=1.0.1` in Lovelace Dashboard Resources.

[![Open your Home Assistant instance and start setting up a new integration.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=home_chronicle)

---

## Operating Modes & Key Capabilities

- **Built-in Local Storyteller (`lite` — Default, Zero External APIs):** Fun right out of the box with **no LLM required**. Ships with the **`Home Narrator`** (`home_narrator`) personality, automatic **Appliance Cast** roles & icons (zero JSON writing), cooldown-guarded local Jinja2 appliance quips, an instant **Spark Pulse** check-in (`+75 XP` starter quest + daily bonus), a 10-quest device-tailored Spark Quest pool with free local shuffling, and midnight `"On This Day"` almanac snapshots (`0` calls to `conversation.process`).
- **Assist / Local LLM Mode (`full` — Ollama, Home Assistant Assist, OpenAI, Gemini):** Connect any Home Assistant Conversation Agent either during setup, in **Settings → Devices & Services → HomeChronicle → Configure → Local and Assist LLM Setup**, or **directly inside the card** via the **AI & Household Setup** (`mdi:tune-variant`) modal. Protected by a single-flight concurrency lock and 4-layer quota governor (daily call cap, 80/20 priority reserve, global/per-device banter cooldowns, 90-second event batching window, and automatic Path A timeout fallback) to unlock curated personas (`victorian_butler`, `ship_ai`, `noir_detective`, `sarcastic_roommate`, `custom`), AI-crafted quests, and multi-appliance group banter.
- **Crystal-Clear Spark Quests & Tappable Detail Inspector:** Every active Spark Quest and daily streak displays an explicit **"How to complete"** requirement box, live **matched home device chips** (tap any device to open Home Assistant's native More Info dialog), and human-readable progress units (`15 / 60 min 'locked'`, `1 / 3 events · 60 min window`, `Window Open Now (05:30–10:30)`). Tap any quest or streak card to open its step-by-step **Detail Inspector** modal.
- **Privacy & Anti-Annoyance Guardrails:** Filtered listener strictly on user-approved `tracked_entities` (auto-discovered via Include → Hard Exclude → Top-20 Priority Cap), 5-second bounce filter, Quiet Hours (`22:00`–`07:30` default), media playback suppression, master mute switch (`switch.home_chronicle_notifications_enabled`), and 3-tier per-`person.*` privacy (`dashboard_only` default, `roast_me` opt-in, `ghost` quarantine).
- **Zero External Helpers & Automatic Dashboard Resource Registration:** Requires `0` `input_*` helpers or YAML packages. Adding the integration automatically serves and registers `/home_chronicle_static/home-chronicle.js` in Lovelace Dashboard Resources (`lovelace/resources`), and deleting the integration cleanly removes the resource and `<config>/.storage/home_chronicle*`.

---

## Connecting a Local LLM (Ollama) or Home Assistant Assist Agent

You can start in **Built-in Local Storyteller** mode and add an LLM whenever you want:

1. **Add an AI / Local LLM Integration to Home Assistant:**
   - **Local LLM (100% self-hosted):** Go to **Settings → Devices & Services → + Add Integration**, search for **Ollama** (or **LocalAI** / **Llama.cpp**), and connect your local model server.
   - **Cloud or Assist Pipeline:** Add **OpenAI Conversation**, **Google Generative AI**, or **Anthropic** under **Settings → Devices & Services**, or configure an agent under **Settings → Voice Assistants**.
2. **Connect It Inside the HomeChronicle Card (Fastest):**
   - On the **HomeChronicle** card, tap the **`Local`** header pill or the **`mdi:tune-variant`** toolbar icon (visible to Home Assistant Admins) to open **AI & Household Setup**.
   - Select **Assist / Local LLM Mode**, choose your discovered agent from the **Discovered Conversation Agents** dropdown, click **Test Agent Connection** to verify a live response, choose a **Narrator Personality**, and tap the top-right **✓ Save** button.
3. **Or Configure via Integration Options:**
   - Go to **Settings → Devices & Services → HomeChronicle → Configure → Local and Assist LLM Setup** and pick your agent using Home Assistant's native Conversation Agent selector.

---

## Exposed Entities

| Entity ID | Platform | Description |
| :--- | :--- | :--- |
| `sensor.home_chronicle_house_level` | `sensor` | Current integer House Level with `xp`, `xp_to_next_level`, `title`, and `active_streaks_summary` attributes. |
| `sensor.home_chronicle_latest_unlock` | `sensor` | Most recently unlocked achievement title with `description`, `rarity`, `xp`, `unlocked_at`, and `flavor_text`. |
| `sensor.home_chronicle_llm_budget_remaining` | `sensor` | Remaining daily LLM credits (`0` in `lite` mode) with `daily_cap`, `calls_used`, `in_priority_reserve`, and `quiet_hours_active`. |
| `event.home_chronicle_lore_triggered` | `event` | Emits `achievement_unlocked`, `anomaly_remark`, and `on_this_day` structured payloads for optional user automations. |
| `select.home_chronicle_narrator_persona` | `select` | Live switcher between `off`, `home_narrator`, and (in Full Mode) curated/custom personas. |
| `switch.home_chronicle_notifications_enabled` | `switch` | Master kill-switch muting push/TTS output while background tracking and dashboard feeds continue. |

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
show_setup_banner: true
max_chat_messages: 20
height_mode: auto
card_height: 660
```

### YAML Options

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `card_id` | `string` | Auto-generated | Unique card instance ID used for per-card Live Settings Drawer overrides (`localStorage` + `frontend/set_user_data`). |
| `admin_lock` | `boolean` | `true` | Visible only to Home Assistant Admins at the top of the Settings Drawer; when checked, hides card settings and the Settings Gear completely from non-admin users. |
| `title` | `string` | `"HomeChronicle"` | Header title displayed on the card. |
| `show_header` | `boolean` | `true` | Show or hide the House Level hero header and XP progress bar. |
| `haptics` | `boolean` | `true` | Enable native Home Assistant Companion App haptic feedback (`window` `haptic` events, zero audio). |
| `default_tab` | `string` | `"chronicle"` | Initial active view tab: `"chronicle"` (Streaks & Spark Quests), `"chat"` (House Chat & Appliance Cast), or `"almanac"` (On This Day & Trophies). |
| `hide_roasts` | `boolean` | `false` | Filter out `is_roast: true` House Chat messages on shared family dashboards. |
| `show_streaks` | `boolean` | `true` | Display the household `avoidance` and `habit` streak cards at the top of the Chronicle tab. |
| `show_budget_badge` | `boolean` | `true` | Display the active narrator persona and interactive Local / Assist AI status pill in the header. |
| `show_setup_banner` | `boolean` | `true` | Show a dismissible Quick-Start & AI Setup tip banner for Home Assistant Admins while in Local Mode. |
| `max_chat_messages` | `number` | `20` | Maximum number of House Chat messages shown in the feed (`5`–`50`, step `5`). |
| `height_mode` | `string` | `"auto"` | `"auto"` (full-screen on Panel & Google Cast), `"fullscreen"`, or `"fixed"`. |
| `card_height` | `number` | `660` | Fixed card height in pixels (`320`–`860` px, step `20`). |

---

## Services

| Service | Description | Fields |
| :--- | :--- | :--- |
| `home_chronicle.dismiss_quest` | Remove an active LLM-generated quest from HomeChronicle. | `quest_id` |
| `home_chronicle.reroll_quests` | Generate bespoke Assist / LLM quests in Full Mode (1 priority credit), or shuffle device-matched Spark Quests in Local Mode. | None |
| `home_chronicle.dismiss_chat_message` | Mark an Appliance Group Chat message as dismissed. | `message_id` |
| `home_chronicle.trigger_weekly_recap` | Generate a structured Household RPG Recap summary. | None |
| `home_chronicle.spark_pulse` | Complete the First Spark starter quest or log a live household appliance pulse check-in. | None |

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
2. Go to **Settings → Devices & Services → HomeChronicle → ⋮ → Delete** (automatically cleans up the Lovelace Dashboard Resource, `<config>/.storage/home_chronicle`, and `<config>/.storage/home_chronicle.almanac`).
3. Remove **HomeChronicle** in HACS / Marketplace (or delete `<config>/custom_components/home_chronicle/`) and restart Home Assistant.

---

## License

Released under the [MIT License](./LICENSE).
