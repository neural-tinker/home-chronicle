"""Constants, defaults, discovery rules, and core domain quests for HomeChronicle."""

from __future__ import annotations

from typing import Any, Final

DOMAIN: Final = "home_chronicle"
VERSION: Final = "1.0.0"
CARD_SLUG: Final = "home-chronicle"
CARD_TITLE: Final = "HomeChronicle"

PLATFORMS: Final[list[str]] = ["sensor", "event", "select", "switch"]

STORAGE_VERSION: Final = 1
STORAGE_KEY: Final = DOMAIN
STORAGE_KEY_ALMANAC: Final = f"{DOMAIN}.almanac"
MEDIA_STORAGE_SUBDIR: Final = f"{DOMAIN}_media"

STATIC_URL_BASE: Final = f"/{DOMAIN}_static"
FRONTEND_SCRIPT_URL: Final = f"{STATIC_URL_BASE}/{CARD_SLUG}.js?v={VERSION}"

MAX_CARD_SETTINGS_ENTRIES: Final = 128

# Operating modes
MODE_LITE: Final = "lite"
MODE_FULL: Final = "full"
OPERATING_MODES: Final[tuple[str, ...]] = (MODE_LITE, MODE_FULL)

# Narrator personas (Path A ships strictly with `home_narrator`)
PERSONA_OFF: Final = "off"
PERSONA_HOME_NARRATOR: Final = "home_narrator"
PERSONA_VICTORIAN_BUTLER: Final = "victorian_butler"
PERSONA_SHIP_AI: Final = "ship_ai"
PERSONA_NOIR_DETECTIVE: Final = "noir_detective"
PERSONA_SARCASTIC_ROOMMATE: Final = "sarcastic_roommate"
PERSONA_CUSTOM: Final = "custom"

LITE_PERSONAS: Final[tuple[str, ...]] = (PERSONA_HOME_NARRATOR,)
FULL_PERSONAS: Final[tuple[str, ...]] = (
    PERSONA_HOME_NARRATOR,
    PERSONA_VICTORIAN_BUTLER,
    PERSONA_SHIP_AI,
    PERSONA_NOIR_DETECTIVE,
    PERSONA_SARCASTIC_ROOMMATE,
    PERSONA_CUSTOM,
)

PERSONA_LABELS: Final[dict[str, str]] = {
    PERSONA_OFF: "Off (Muted)",
    PERSONA_HOME_NARRATOR: "Home Narrator",
    PERSONA_VICTORIAN_BUTLER: "Victorian Butler",
    PERSONA_SHIP_AI: "Starship AI",
    PERSONA_NOIR_DETECTIVE: "Noir Detective",
    PERSONA_SARCASTIC_ROOMMATE: "Sarcastic Roommate",
    PERSONA_CUSTOM: "Custom Persona",
}

PERSONA_SYSTEM_VOICES: Final[dict[str, str]] = {
    PERSONA_HOME_NARRATOR: (
        "Warm, observant tabletop RPG chronicle keeper celebrating household milestones "
        "with dry wit and zero judgment."
    ),
    PERSONA_VICTORIAN_BUTLER: (
        "Impeccably polite Victorian head butler reporting domestic affairs with understated "
        "dignity and gentle aristocratic poise."
    ),
    PERSONA_SHIP_AI: (
        "Calm orbital starship computer logging life-support, hull doors, and crew habits "
        "as mission telemetry."
    ),
    PERSONA_NOIR_DETECTIVE: (
        "Hardboiled 1940s private eye narrating late-night fridge openings and thermostat "
        "adjustments like clues in a rainy mystery."
    ),
    PERSONA_SARCASTIC_ROOMMATE: (
        "Playfully deadpan roommate noticing appliance drama while staying affectionate "
        "and never mean-spirited."
    ),
}

# Household person.* privacy tiers
PRIVACY_ROAST_ME: Final = "roast_me"
PRIVACY_DASHBOARD_ONLY: Final = "dashboard_only"
PRIVACY_GHOST: Final = "ghost"
PRIVACY_TIERS: Final[tuple[str, ...]] = (
    PRIVACY_ROAST_ME,
    PRIVACY_DASHBOARD_ONLY,
    PRIVACY_GHOST,
)

# Config Entry / Options keys
CONF_HOUSE_NAME: Final = "house_name"
CONF_OPERATING_MODE: Final = "operating_mode"
CONF_CONVERSATION_AGENT_ID: Final = "conversation_agent_id"
CONF_NARRATOR_PERSONA: Final = "narrator_persona"
CONF_CUSTOM_PERSONA_PROMPT: Final = "custom_persona_prompt"
CONF_QUIET_HOURS_START: Final = "quiet_hours_start"
CONF_QUIET_HOURS_END: Final = "quiet_hours_end"
CONF_NOTIFY_TARGET: Final = "notify_target"
CONF_TRACKED_ENTITIES: Final = "tracked_entities"
CONF_PERSON_PRIVACY: Final = "person_privacy"
CONF_CAST_MEMBERS: Final = "cast_members"
CONF_CHRONICLE_CHIME_IN: Final = "chronicle_chime_in"
CONF_DAILY_LLM_CAP: Final = "daily_llm_cap"
CONF_GLOBAL_BANTER_COOLDOWN_MIN: Final = "global_banter_cooldown_min"
CONF_PER_ENTITY_COOLDOWN_MIN: Final = "per_entity_cooldown_min"
CONF_BATCH_WINDOW_SEC: Final = "batch_window_sec"
CONF_LLM_TIMEOUT_SEC: Final = "llm_timeout_sec"

# Validated defaults & bounds
DEFAULT_HOUSE_NAME: Final = "Home"
DEFAULT_OPERATING_MODE: Final = MODE_LITE
DEFAULT_NARRATOR_PERSONA: Final = PERSONA_HOME_NARRATOR
DEFAULT_CUSTOM_PERSONA_PROMPT: Final = ""
MAX_CUSTOM_PERSONA_CHARS: Final = 350

DEFAULT_QUIET_HOURS_START: Final = "22:00"
DEFAULT_QUIET_HOURS_END: Final = "07:30"
DEFAULT_CHRONICLE_CHIME_IN: Final = True

DEFAULT_DAILY_LLM_CAP: Final = 20
MIN_DAILY_LLM_CAP: Final = 5
MAX_DAILY_LLM_CAP: Final = 100
PRIORITY_RESERVE_RATIO: Final = 0.80  # At 80% used, casual banter pauses

DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN: Final = 45
MIN_GLOBAL_BANTER_COOLDOWN_MIN: Final = 10
MAX_GLOBAL_BANTER_COOLDOWN_MIN: Final = 240

DEFAULT_PER_ENTITY_COOLDOWN_MIN: Final = 180
MIN_PER_ENTITY_COOLDOWN_MIN: Final = 30
MAX_PER_ENTITY_COOLDOWN_MIN: Final = 1440

DEFAULT_BATCH_WINDOW_SEC: Final = 90
MIN_BATCH_WINDOW_SEC: Final = 15
MAX_BATCH_WINDOW_SEC: Final = 300

DEFAULT_LLM_TIMEOUT_SEC: Final = 8
MIN_LLM_TIMEOUT_SEC: Final = 3
MAX_LLM_TIMEOUT_SEC: Final = 30

MAX_CAST_MEMBERS: Final = 10
DEFAULT_CAST_MEMBERS_CAP: Final = 6

# Engine & Storage limits
FLAP_DEBOUNCE_SEC: Final = 5.0
STATE_SAVE_DEBOUNCE_SEC: Final = 300.0
STREAK_FREEZE_HOURS: Final = 48.0
GROUP_CHAT_RING_CAP: Final = 50
GROUP_CHAT_MAX_MSG_CHARS: Final = 160
MAX_ACTIVE_LLM_QUESTS: Final = 5
QUEST_XP_MIN: Final = 50
QUEST_XP_MAX: Final = 500

# Smart Auto-Discovery rules
DISCOVERY_MAX_PRESELECTED: Final = 20

DISCOVERY_COVER_CLASSES: Final[frozenset[str]] = frozenset({"garage", "gate", "door"})
DISCOVERY_BINARY_SENSOR_CLASSES: Final[frozenset[str]] = frozenset(
    {"door", "window", "moisture", "smoke", "vibration", "occupancy"}
)
DISCOVERY_APPLIANCE_POWER_KEYWORDS: Final[tuple[str, ...]] = (
    "washer",
    "dryer",
    "coffee",
    "espresso",
    "dish",
    "tv",
    "fridge",
    "refrigerator",
    "freezer",
    "oven",
    "kettle",
)
DISCOVERY_EXCLUDED_SUBSTRINGS: Final[tuple[str, ...]] = (
    "battery",
    "linkquality",
    "lqi",
    "rssi",
    "signal",
    "uptime",
    "cpu",
    "memory",
    "disk",
    "update",
    "firmware",
    "led",
    "identify",
    "restart",
    "ip_address",
)

# Lore Events & Services
EVENT_TYPE_ACHIEVEMENT_UNLOCKED: Final = "achievement_unlocked"
EVENT_TYPE_ANOMALY_REMARK: Final = "anomaly_remark"
EVENT_TYPE_ON_THIS_DAY: Final = "on_this_day"
LORE_EVENT_TYPES: Final[list[str]] = [
    EVENT_TYPE_ACHIEVEMENT_UNLOCKED,
    EVENT_TYPE_ANOMALY_REMARK,
    EVENT_TYPE_ON_THIS_DAY,
]
BUS_EVENT_LORE_TRIGGERED: Final = f"{DOMAIN}_lore_triggered"

SERVICE_DISMISS_QUEST: Final = "dismiss_quest"
SERVICE_REROLL_QUESTS: Final = "reroll_quests"
SERVICE_DISMISS_CHAT_MESSAGE: Final = "dismiss_chat_message"
SERVICE_TRIGGER_WEEKLY_RECAP: Final = "trigger_weekly_recap"

# Quest Rule Primitives
PRIMITIVE_COUNT_IN_WINDOW: Final = "count_in_window"
PRIMITIVE_DURATION_EXCEEDED: Final = "duration_exceeded"
PRIMITIVE_TIME_WINDOW_EVENT: Final = "time_window_event"
PRIMITIVE_STATE_CORRELATION: Final = "state_correlation"
PRIMITIVE_STREAK_DAYS: Final = "streak_days"
SUPPORTED_RULE_PRIMITIVES: Final[frozenset[str]] = frozenset(
    {
        PRIMITIVE_COUNT_IN_WINDOW,
        PRIMITIVE_DURATION_EXCEEDED,
        PRIMITIVE_TIME_WINDOW_EVENT,
        PRIMITIVE_STATE_CORRELATION,
        PRIMITIVE_STREAK_DAYS,
    }
)

# House Level Curve & Titles
XP_PER_LEVEL_BASE: Final = 250
XP_PER_LEVEL_STEP: Final = 100

HOUSE_LEVEL_TITLES: Final[tuple[tuple[int, str], ...]] = (
    (1, "Humble Hearth"),
    (2, "Watchful Homestead"),
    (3, "Clockwork Manor"),
    (5, "Chronicle Keep"),
    (8, "Bastion of Routine"),
    (12, "Sovereign Citadel"),
    (16, "Mythic Sanctuary"),
)

DEFAULT_GLOBAL_SETTINGS: Final[dict[str, Any]] = {
    "admin_lock": True,
    "admin_control_only": False,
    "notifications_enabled": True,
}

# Domain / device_class-only deterministic streaks (zero hardcoded entity IDs)
CORE_STREAK_DEFINITIONS: Final[tuple[dict[str, Any], ...]] = (
    {
        "id": "secure_threshold",
        "title": "Sealed Thresholds",
        "description": "No exterior door or garage left open longer than 15 minutes.",
        "type": "avoidance",
        "violation_max_open_sec": 900,
        "domains": ["cover", "binary_sensor"],
        "device_classes": ["garage", "gate", "door"],
    },
    {
        "id": "steady_hearth",
        "title": "Steady Hearth",
        "description": "Avoid more than 6 manual thermostat mode/setpoint flips in one day.",
        "type": "avoidance",
        "max_daily_changes": 6,
        "domains": ["climate"],
    },
    {
        "id": "night_watch_lockup",
        "title": "Night Watch Lockup",
        "description": "Lock up or close an exterior portal during evening watch (19:00-23:59).",
        "type": "habit",
        "domains": ["lock", "cover", "binary_sensor"],
        "target_states": ["locked", "closed", "off"],
        "window_start": "19:00",
        "window_end": "23:59",
    },
    {
        "id": "morning_ritual",
        "title": "Morning Spark",
        "description": "Trigger morning household activity or appliance power between 05:30 and 10:30.",
        "type": "habit",
        "domains": ["sensor", "binary_sensor", "climate", "media_player"],
        "window_start": "05:30",
        "window_end": "10:30",
    },
)

# Domain / device_class-bound Path A core quests (zero hardcoded entity IDs)
CORE_DOMAIN_QUESTS: Final[tuple[dict[str, Any], ...]] = (
    {
        "id": "core_portal_patrol",
        "source": "core",
        "title": "Portal Patrol",
        "flavor": "Open or close household doors, windows, or gates 3 times within an hour.",
        "xp": 100,
        "rarity": "common",
        "rule": {
            "primitive": PRIMITIVE_COUNT_IN_WINDOW,
            "domain": "binary_sensor",
            "device_classes": ["door", "window", "occupancy"],
            "to_states": ["on", "off"],
            "count": 3,
            "window_sec": 3600,
        },
    },
    {
        "id": "core_fortress_sealed",
        "source": "core",
        "title": "Bastion Under Lock",
        "flavor": "Keep a smart lock secured continuously for 60 minutes.",
        "xp": 150,
        "rarity": "uncommon",
        "rule": {
            "primitive": PRIMITIVE_DURATION_EXCEEDED,
            "domain": "lock",
            "target_state": "locked",
            "duration_sec": 3600,
        },
    },
    {
        "id": "core_dawn_chronicle",
        "source": "core",
        "title": "Dawn Awakens",
        "flavor": "Record a household doorway, climate, or power change during early morning hours.",
        "xp": 120,
        "rarity": "common",
        "rule": {
            "primitive": PRIMITIVE_TIME_WINDOW_EVENT,
            "domains": ["binary_sensor", "cover", "climate", "lock", "sensor"],
            "start_time": "05:30",
            "end_time": "10:30",
        },
    },
    {
        "id": "core_climate_harmony",
        "source": "core",
        "title": "Draft Discipline",
        "flavor": "Adjust or run climate comfort while exterior doors or windows stand closed.",
        "xp": 175,
        "rarity": "rare",
        "rule": {
            "primitive": PRIMITIVE_STATE_CORRELATION,
            "primary_domain": "climate",
            "primary_not_states": ["unavailable", "unknown"],
            "secondary_domain": "binary_sensor",
            "secondary_device_classes": ["door", "window"],
            "secondary_state": "off",
        },
    },
    {
        "id": "core_keeper_of_keys",
        "source": "core",
        "title": "Three-Night Watch",
        "flavor": "Maintain any household habit or avoidance streak for 3 consecutive days.",
        "xp": 250,
        "rarity": "epic",
        "rule": {
            "primitive": PRIMITIVE_STREAK_DAYS,
            "streak_id": "any",
            "target_days": 3,
        },
    },
)

DEFAULT_STATE: Final[dict[str, Any]] = {
    "schema_version": STORAGE_VERSION,
    "revision": 1,
    "global_settings": dict(DEFAULT_GLOBAL_SETTINGS),
    "card_settings": {},
    "house": {
        "name": "Chronicle Manor",
        "operating_mode": MODE_LITE,
        "narrator_persona": PERSONA_HOME_NARRATOR,
        "xp": 120,
        "level": 1,
        "xp_to_next_level": 250,
        "title": "Humble Hearth",
        "last_midnight_rollover": "2026-12-16",
    },
    "budget": {
        "date": "2026-12-16",
        "daily_cap": DEFAULT_DAILY_LLM_CAP,
        "llm_calls_used": 0,
        "remaining": DEFAULT_DAILY_LLM_CAP,
        "in_priority_reserve": False,
        "quiet_hours_active": False,
        "last_banter_ts": None,
        "entity_cooldowns": {},
    },
    "streaks": {
        "secure_threshold": {
            "id": "secure_threshold",
            "title": "Sealed Thresholds",
            "description": "No exterior door or garage left open longer than 15 minutes.",
            "type": "avoidance",
            "current": 2,
            "best": 5,
            "violated_today": False,
            "completed_today": False,
            "last_updated": "2026-12-16T08:00:00+00:00",
            "last_broken_reason": "",
        },
        "morning_ritual": {
            "id": "morning_ritual",
            "title": "Morning Spark",
            "description": "Trigger morning household activity or appliance power between 05:30 and 10:30.",
            "type": "habit",
            "current": 3,
            "best": 4,
            "violated_today": False,
            "completed_today": True,
            "last_updated": "2026-12-16T07:45:00+00:00",
            "last_broken_reason": "",
        },
    },
    "quests": {
        "active": [
            {
                "id": "core_portal_patrol",
                "source": "core",
                "title": "Portal Patrol",
                "flavor": "Open or close household doors, windows, or gates 3 times within an hour.",
                "xp": 100,
                "rarity": "common",
                "rule": {
                    "primitive": PRIMITIVE_COUNT_IN_WINDOW,
                    "domain": "binary_sensor",
                    "device_classes": ["door", "window", "occupancy"],
                    "to_states": ["on", "off"],
                    "count": 3,
                    "window_sec": 3600,
                },
                "progress": {"current": 1, "target": 3},
                "expires_at": None,
            },
            {
                "id": "core_keeper_of_keys",
                "source": "core",
                "title": "Three-Night Watch",
                "flavor": "Maintain any household habit or avoidance streak for 3 consecutive days.",
                "xp": 250,
                "rarity": "epic",
                "rule": {
                    "primitive": PRIMITIVE_STREAK_DAYS,
                    "streak_id": "any",
                    "target_days": 3,
                },
                "progress": {"current": 2, "target": 3},
                "expires_at": None,
            },
        ],
        "unlocked": [
            {
                "id": "core_dawn_chronicle",
                "title": "Dawn Awakens",
                "unlocked_at": "2026-12-16T07:45:00+00:00",
                "xp": 120,
                "rarity": "common",
                "flavor_text": "Home Narrator notes the first morning stirrings across the threshold (+120 XP).",
            }
        ],
    },
    "group_chat": [
        {
            "id": "welcome_chronicle",
            "thread_id": "thread_boot",
            "ts": "2026-12-16T08:00:00+00:00",
            "sender_type": "chronicle",
            "sender_entity": None,
            "sender_name": "Home Narrator",
            "avatar": "mdi:book-open-page-variant-outline",
            "accent_color": "",
            "message": "The ledger lies open. Passive household chronicles and streaks are now recording.",
            "trigger_context": "startup",
            "is_roast": False,
            "dismissed": False,
        }
    ],
    "almanac_today": [],
    "weekly_recap": None,
}


def compute_level_from_xp(total_xp: int) -> tuple[int, int, str]:
    """Return `(level, xp_to_next_level, house_title)` for `total_xp`."""
    xp = max(0, int(total_xp))
    level = 1
    remaining = xp
    threshold = XP_PER_LEVEL_BASE
    while remaining >= threshold:
        remaining -= threshold
        level += 1
        threshold = XP_PER_LEVEL_BASE + (level - 1) * XP_PER_LEVEL_STEP

    xp_to_next = max(1, threshold - remaining)
    house_title = HOUSE_LEVEL_TITLES[0][1]
    for min_lvl, candidate_title in HOUSE_LEVEL_TITLES:
        if level >= min_lvl:
            house_title = candidate_title
    return level, xp_to_next, house_title
