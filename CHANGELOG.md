# Changelog

All notable changes to **HomeChronicle** (`home-chronicle` / `custom_components/home_chronicle/`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.6] - 2027-01-02

- **Right-Aligned 2-Row Initiate Prompt, Human Chat Bubbles & Tappable Trigger Event Details Modal:** Upgrades the header into a 2-row grid with a double-size **Initiate Prompt (`mdi:forum-plus-outline`)** button, renders caller-submitted custom prompt topics as **Human** group-chat bubbles (`sender_type: "person"`, `sender_role: "Human"` with scaled `person.*` avatar or `mdi:account`), and makes every thread's `⚡` trigger pill open a read-only **Trigger Event Details** `<dialog>` modal showing untruncated context, timestamps, engine source, batched device transitions with live `Now:` comparison + More-Info taps, and thread participants.
- **Sentence-Aware Banter Length & Manual-Only `person.*` Rivals:** Gives quips `180`–`280` characters of sentence-finishing wiggle room with clean last-sentence truncation, and adds optional **manual-only `person.*` rival chips** inside **Edit Cast Personality** (never auto-assigned and never impersonated).
- **In-Drawer Banter & Roast Privacy + Full Two-Way Integration Options Sync:** Adds per-user & Admin **Banter & Roast Privacy** dropdowns directly inside the card's Settings Drawer (`update_person_privacy` with strict self-only non-admin ACLs), exposes `off` House Voice + daily LLM cap, cooldowns, batching window, and configurable `3–30s` LLM timeout (`15s` default) in the setup modal, and synchronizes all settings two-way between the card and `OptionsFlow` (`ConfigEntry`).

## [1.0.5] - 2027-01-02

- **Header Pill Reordering & Embedded Cast Grid Chevron:** Places the **AI / Local** status pill to the left of the **House Voice** pill and embeds the collapsible Cast Grid chevron directly inside the House Voice pill whenever Cast Grid access is enabled.
- **Prompt Household Chat Modal (`MODAL-*`) & Topic-Aware Banter:** Adds a Top-Layer **Prompt Household Chat** `<dialog>` modal (`mdi:forum-plus-outline`) with a default-checked **Household Roll Call** toggle or a `<= 160`-character custom topic prompt so The House and appliances react and argue in both `lite` (topic-aware local banter) and `full` (Assist / Local LLM) modes.
- **Admin-Only House Voice Switching:** Restricts upper-left House Crest `select.home_chronicle_narrator_persona` More-Info access and backend persona switching to Home Assistant Admins while keeping native More-Info popups active on Cast entity pills and chat appliance avatars.

## [1.0.4] - 2027-01-02

- **Reverse-Chronological Household Group Chat & Permanent Quick Tip Dismissal:** Displays newest appliance banter threads at the top of the feed with a jump-to-newest button (`mdi:arrow-up`) and a hydration-gated Quick Tip banner that stays permanently dismissed across reloads and dashboard switches once closed.
- **Collapsible Status-Colored Cast Grid & Role-Based Admin Access Policies:** Replaces `show_cast_bar` with a default-collapsed, responsive status-colored Cast Entities Grid (`cast_grid_access`) plus Admin-configurable role policies (`"off"`, `"admins_only"`, `"everyone"`) for Clean Sweep (`clean_sweep_access`, with Top-Layer confirmation dialog and post-clear Undo), hiding individual messages (`hide_messages_access`), and revealing/unhiding hidden messages (`unhide_messages_access`, `home_chronicle.restore_chat_message`).
- **Device-Deduplicated Auto-Suggest & Per-Entity Cast Personality Editor Modals:** Adds a stacked **Auto-Suggest Appliances** multi-select `<dialog>` (`25` max cast capacity, deduplicating redundant sub-entities per physical device) and a stacked **Edit Personality** `<dialog>` with Archetype Title dropdown, Prompt, Rivals with 1-tap cast chips, native `<ha-selector>` icon picker preserving each entity's assigned Home Assistant `mdi:*` icon, and Remove action.
- **Standards & Backend Hardening:** Full `WB-*`, `WBI-*`, and `MODAL-*` compliance across all 4 Top-Layer `<dialog>` modals and backend WebSocket/service ACLs.

## [1.0.2] - 2026-12-31

- **Single-View Household Appliance Group Chat Pivot:** Streamlined **HomeChronicle** into one focused chronological group chat where **10–20 major household appliances** banter and react to real state changes while **The House** (`house_name`) moderates in first person (`observant_home`, `weary_foundation`, `dignified_manor`, `smart_chassis`, `deadpan_house`, or `custom`)—removing RPG quests, streaks, XP, and multi-tab clutter.
- **Smart 10–20 Appliance Cast Discovery & Multi-Turn Local Rivalry Banter (`lite` Default):** Auto-discovers up to 20 major household entities during setup with an 18-archetype cast roster, power-regime standby jitter filtering (`< 15 W` ignored), repeat-burst detection, and cross-appliance rivalry comebacks (Patio Door vs. Thermostat, Washer vs. Dryer, Grid Accountant surges, and House chime-ins) with `0` external API calls.
- **Assist / Local LLM Group Chat (`full` Mode):** Connects any generative Home Assistant Conversation Agent (Ollama, OpenAI, Gemini, Anthropic, or LLM-backed Assist; rejects non-generative intent pipelines) with live cast state + 8-message chat memory, `40`/day banter quota, `45s` scene batching, and automatic local fallback.
- **Top-Layer Household Cast & AI Setup Modal & Updated Entities/Services/YAML:** Ships a single-header `<dialog>` (`MODAL-*`) with native `<ha-selector>` entity picking and inline personality editing, exposes 4 focused entities and 3 services (`home_chronicle.prompt_banter`, `home_chronicle.dismiss_chat_message`, `home_chronicle.clear_chat_history`), and updates card YAML options (`show_cast_bar`, `show_trigger_context`, `max_chat_messages: 30`, `card_height: 620`, removing `default_tab` and `show_streaks`).

## [1.0.1] - 2026-12-30

- **Built-in Local Storyteller & Spark Pulse (`home_chronicle.spark_pulse`):** Added instant Spark Pulse check-in (`+75 XP` *First Spark Check-In* starter quest + daily `+15 XP` bonus), automatic 10-archetype Appliance Cast roles/icons with cooldown-guarded local Jinja2 appliance quips, and free local quest shuffling across the 10-quest device-tailored Spark Quest pool (`0` external API calls in `lite` mode).
- **Crystal-Clear Spark Quests & Top-Layer Modals (`MODAL-*`):** Added explicit **"How to Complete"** checklists, tappable matched home device chips (opening Home Assistant's native More Info dialog), human-readable progress labels, a **Quest & Streak Detail Inspector** `<dialog>`, and an in-card **AI & Household Setup** (`mdi:tune-variant`) `<dialog>` with live `Test Agent Connection` and discovered Conversation Agent selection.
- **Card Configuration Updates:** Added `show_setup_banner` (`true` default) for Admin quick-start tips in Local Mode and raised default `card_height` to `660`.

## [1.0.0] - 2026-12-16

- Initial public release of **HomeChronicle** (`home_chronicle`), a passive Shadow Observer custom integration and companion Lovelace card (`custom:home-chronicle`).
- **Path A (`lite` Local Default):** Zero external API calls, deterministic `avoidance` and `habit` streaks, domain/`device_class`-bound RPG quests, local `Home Narrator` Jinja2 voice, and midnight `"On This Day"` yearly almanac snapshots stored in `.storage/home_chronicle*`.
- **Path B (`full` Assist / LLM):** Single-flight `conversation.process` governor with 4-layer budget/cooldown shield, curated & custom narrator personas, schema-quarantined bespoke quests, and multi-appliance Group Chat with opt-in `person.*` privacy tiers.
- **Companion Card (`custom:home-chronicle`):** MDI-first navigation, top-of-drawer `Admin Lock`, native Home Assistant theme tokens, 7-intent Companion App Haptics, automatic Lovelace resource registration, and clean `async_remove_entry` uninstall.
