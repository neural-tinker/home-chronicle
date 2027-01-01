# HomeChronicle

[![HACS Custom](https://img.shields.io/badge/HACS-Pending%20Approval%20(Custom%20Repo)-f59e0b.svg?style=flat-square)](https://www.hacs.xyz/)
[![Live Sandbox](https://img.shields.io/badge/Live%20Sandbox-GitHub%20Pages-0ea5e9.svg?style=flat-square)](https://neural-tinker.github.io/home-chronicle/)
[![Zero Helpers](https://img.shields.io/badge/Home%20Assistant-Zero%20Helpers-18BCF2.svg?style=flat-square)](https://www.home-assistant.io/)
[![Version](https://img.shields.io/badge/version-v1.0.2-10b981.svg?style=flat-square)](./CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)

Self-contained **Home Assistant Custom Integration + Single-View Group Chat Lovelace Card** (`custom_components/home_chronicle/`, `v1.0.2`) that operates as a passive **Shadow Observer** alongside Home Assistant's state machine—turning real device activity across **10–20 major household appliances** into an ongoing, witty **Household Group Chat** moderated in first person by **your house itself**.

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
> After restarting Home Assistant, go to **Settings → Devices & Services → + Add Integration**, search for **HomeChronicle**, and click **Submit** (or click the button below). Adding the integration starts the backend and automatically registers `/home_chronicle_static/home-chronicle.js?v=1.0.2` in Lovelace Dashboard Resources.

[![Open your Home Assistant instance and start setting up a new integration.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=home_chronicle)

---

## Operating Modes & Key Capabilities

- **Single-View Household Group Chat Moderated by The House:** One focused chronological chat view where your major appliances banter, complain, and react to real household state changes while **The House** (`house_name`, speaking in first person as `"I"`, `"my walls"`, and `"my breakers"`) chimes in as moderator (`observant_home`, `weary_foundation`, `dignified_manor`, `smart_chassis`, `deadpan_house`, or `custom`).
- **10–20 Appliance Personalities & Smart Discovery:** Automatically discovers and pre-selects up to **20 major household entities** during setup (`climate`, `vacuum`/`water_heater`, `lock`, `cover`, washer/dryer/dishwasher/fridge/oven/espresso power & cycle sensors, doors/windows, fans, primary TVs/speakers, and whole-home power meters) and assigns every selected device a distinct role, MDI avatar, and personality—customizable anytime in Integration Options or directly inside the card's **Household Cast & AI Setup** modal.
- **Built-in Local Banter (`lite` — Default, Zero External APIs):** Works immediately out of the box with `0` calls to `conversation.process`. Includes multi-turn cross-appliance rivalry comebacks (Thermostat calling out open doors while actively heating/cooling, Dryer groaning when Washer finishes, Grid Accountant auditing high-wattage surges, and The House chiming in on 3-in-15m repeat bursts or late-night activity).
- **Assist / Local LLM Group Chat (`full` — Ollama, Home Assistant Assist, OpenAI, Gemini):** Connect any generative Home Assistant Conversation Agent for multi-appliance scenes enriched with **live cast states** and **recent chat memory** (last 8 messages so appliances reply to earlier jokes without repeating themselves). Protected by a single-flight lock, daily call cap (`40`/day default, 100% dedicated to banter), `45s` scene batching window, `15m` global / `30m` per-device cooldowns, power-regime standby jitter filtering (`< 15 W` ignored), and automatic local banter fallback.
- **Privacy & Anti-Annoyance Guardrails:** Filtered state listener strictly on your selected cast entities, 5-second flap/bounce filter, Quiet Hours (`22:00`–`07:30` default), media playback suppression, master mute switch (`switch.home_chronicle_notifications_enabled`), and 3-tier per-`person.*` privacy (`dashboard_only` default, `roast_me` opt-in, `ghost` quarantine).
- **Zero External Helpers & Automatic Dashboard Resource Registration:** Requires `0` `input_*` helpers or YAML packages. Adding the integration automatically serves and registers `/home_chronicle_static/home-chronicle.js` in Lovelace Dashboard Resources (`lovelace/resources`), and deleting the integration cleanly removes the resource and `<config>/.storage/home_chronicle*`.

---

## Managing Your 10–20 Cast Personalities & Connecting Assist / Ollama

1. **Add a Generative AI / Local LLM Integration to Home Assistant (Optional):**
   - **Local LLM (100% self-hosted):** Go to **Settings → Devices & Services → + Add Integration**, search for **Ollama** (or **LocalAI** / **Llama.cpp**), and connect your local model server.
   - **Cloud or LLM-Backed Assist Pipeline:** Add **OpenAI Conversation**, **Google Generative AI**, or **Anthropic** under **Settings → Devices & Services**. *(Note: Home Assistant's built-in non-LLM `conversation.home_assistant` command parser only matches voice commands and cannot generate banter; HomeChronicle automatically detects this during testing.)*
2. **Customize Cast & AI Inside the Card (Fastest):**
   - On the **HomeChronicle** card, tap the **`mdi:tune-variant`** toolbar button, the **`Local` / `AI`** header pill, or **Manage Cast Personalities & AI** inside the Settings Gear drawer (visible to Home Assistant Admins).
   - Pick **10–20 household entities** with Home Assistant's native entity picker (or click **Auto-Suggest Major Appliances**), customize optional nicknames and personality blurbs inline, test your Conversation Agent connection, and tap the top-right **✓ Save** button.
3. **Or Configure via Integration Options:**
   - Go to **Settings → Devices & Services → HomeChronicle → Configure** to edit **Group Chat Cast Personalities (10–20 Devices)**, **Assist, Local LLM & House Voice**, **Quiet Hours & Household Privacy**, or **Banter Pacing & Daily AI Quota**.

---

## Exposed Entities

| Entity ID | Platform | Description |
| :--- | :--- | :--- |
| `sensor.home_chronicle_llm_budget_remaining` | `sensor` | Remaining daily Assist/LLM banter calls (`0` in `lite` mode) with `daily_cap`, `calls_used`, `cast_count`, and `quiet_hours_active` attributes. |
| `event.home_chronicle_lore_triggered` | `event` | Emits `banter_thread` and `house_remark` structured payloads whenever a new group-chat exchange lands. |
| `select.home_chronicle_narrator_persona` | `select` | Live switcher between `off`, `observant_home`, and (in Full Mode) curated/custom first-person House Voices. |
| `switch.home_chronicle_notifications_enabled` | `switch` | Master kill-switch muting optional `notify.*` output while dashboard group-chat banter continues. |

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
show_cast_bar: true
show_trigger_context: true
show_budget_badge: true
show_setup_banner: true
hide_roasts: false
haptics: true
max_chat_messages: 30
height_mode: auto
card_height: 620
```

### YAML Options

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `card_id` | `string` | Auto-generated | Unique card instance ID used for per-card Live Settings Drawer overrides (`localStorage` + `frontend/set_user_data`). |
| `admin_lock` | `boolean` | `true` | Visible only to Home Assistant Admins at the top of the Settings Drawer; when checked, hides card settings and the Settings Gear completely from non-admin users. |
| `title` | `string` | `"HomeChronicle"` | Fallback header title displayed when `house_name` is not set. |
| `show_header` | `boolean` | `true` | Show or hide the Household Group Chat header and action toolbar. |
| `show_cast_bar` | `boolean` | `true` | Show the scrollable live Appliance Cast presence strip above the chat feed. |
| `show_trigger_context` | `boolean` | `true` | Show the triggering device transition pill above each new banter thread. |
| `show_budget_badge` | `boolean` | `true` | Display the active House Voice and interactive Local / Assist AI status pill in the header. |
| `show_setup_banner` | `boolean` | `true` | Show a dismissible Cast & AI Setup tip banner for Home Assistant Admins when in Local Mode or below 6 cast devices. |
| `hide_roasts` | `boolean` | `false` | Filter out `is_roast: true` Group Chat messages on shared family dashboards. |
| `haptics` | `boolean` | `true` | Enable native Home Assistant Companion App haptic feedback (`window` `haptic` events, zero audio). |
| `max_chat_messages` | `number` | `30` | Maximum number of Group Chat messages shown in the feed (`10`–`50`, step `5`). |
| `height_mode` | `string` | `"auto"` | `"auto"` (full-screen on Panel & Google Cast), `"fullscreen"`, or `"fixed"`. |
| `card_height` | `number` | `620` | Fixed card height in pixels (`320`–`860` px, step `20`). |

---

## Services

| Service | Description | Fields |
| :--- | :--- | :--- |
| `home_chronicle.prompt_banter` | Trigger an immediate household group-chat exchange across active appliances and The House. | `topic` |
| `home_chronicle.dismiss_chat_message` | Hide a single message from the Household Group Chat feed. | `message_id` |
| `home_chronicle.clear_chat_history` | Clear the Household Group Chat ring buffer and post a fresh welcome message. | None |

```yaml
action: home_chronicle.prompt_banter
data:
  topic: "Why is the kitchen so warm right now?"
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
