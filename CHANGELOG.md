# Changelog

All notable changes to **HomeChronicle** (`home-chronicle` / `custom_components/home_chronicle/`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.1] - 2026-12-30

- **Built-in Local Storyteller & Spark Pulse (`home_chronicle.spark_pulse`):** Added instant Spark Pulse check-in (`+75 XP` *First Spark Check-In* starter quest + daily `+15 XP` bonus), automatic 10-archetype Appliance Cast roles/icons with cooldown-guarded local Jinja2 appliance quips, and free local quest shuffling across the 10-quest device-tailored Spark Quest pool (`0` external API calls in `lite` mode).
- **Crystal-Clear Spark Quests & Top-Layer Modals (`MODAL-*`):** Added explicit **"How to Complete"** checklists, tappable matched home device chips (opening Home Assistant's native More Info dialog), human-readable progress labels, a **Quest & Streak Detail Inspector** `<dialog>`, and an in-card **AI & Household Setup** (`mdi:tune-variant`) `<dialog>` with live `Test Agent Connection` and discovered Conversation Agent selection.
- **Card Configuration Updates:** Added `show_setup_banner` (`true` default) for Admin quick-start tips in Local Mode and raised default `card_height` to `660`.

## [1.0.0] - 2026-12-16

- Initial public release of **HomeChronicle** (`home_chronicle`), a passive Shadow Observer custom integration and companion Lovelace card (`custom:home-chronicle`).
- **Path A (`lite` Local Default):** Zero external API calls, deterministic `avoidance` and `habit` streaks, domain/`device_class`-bound RPG quests, local `Home Narrator` Jinja2 voice, and midnight `"On This Day"` yearly almanac snapshots stored in `.storage/home_chronicle*`.
- **Path B (`full` Assist / LLM):** Single-flight `conversation.process` governor with 4-layer budget/cooldown shield, curated & custom narrator personas, schema-quarantined bespoke quests, and multi-appliance Group Chat with opt-in `person.*` privacy tiers.
- **Companion Card (`custom:home-chronicle`):** MDI-first navigation, top-of-drawer `Admin Lock`, native Home Assistant theme tokens, 7-intent Companion App Haptics, automatic Lovelace resource registration, and clean `async_remove_entry` uninstall.
