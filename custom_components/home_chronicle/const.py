"""Constants, defaults, discovery rules, and appliance archetypes for HomeChronicle."""

from __future__ import annotations

from typing import Any, Final

DOMAIN: Final = "home_chronicle"
VERSION: Final = "1.0.6"
CARD_SLUG: Final = "home-chronicle"
CARD_TITLE: Final = "HomeChronicle"

PLATFORMS: Final[list[str]] = ["sensor", "event", "select", "switch"]

STORAGE_VERSION: Final = 1
STORAGE_KEY: Final = DOMAIN
MEDIA_STORAGE_SUBDIR: Final = f"{DOMAIN}_media"

STATIC_URL_BASE: Final = f"/{DOMAIN}_static"
FRONTEND_SCRIPT_URL: Final = f"{STATIC_URL_BASE}/{CARD_SLUG}.js?v={VERSION}"

MAX_CARD_SETTINGS_ENTRIES: Final = 128

# Operating modes
MODE_LITE: Final = "lite"
MODE_FULL: Final = "full"
OPERATING_MODES: Final[tuple[str, ...]] = (MODE_LITE, MODE_FULL)

# Narrator personas — The House itself speaking in first person
PERSONA_OFF: Final = "off"
PERSONA_OBSERVANT_HOME: Final = "observant_home"
PERSONA_WEARY_FOUNDATION: Final = "weary_foundation"
PERSONA_DIGNIFIED_MANOR: Final = "dignified_manor"
PERSONA_SMART_CHASSIS: Final = "smart_chassis"
PERSONA_DEADPAN_HOUSE: Final = "deadpan_house"
PERSONA_CUSTOM: Final = "custom"

LITE_PERSONAS: Final[tuple[str, ...]] = (PERSONA_OBSERVANT_HOME,)
FULL_PERSONAS: Final[tuple[str, ...]] = (
    PERSONA_OBSERVANT_HOME,
    PERSONA_WEARY_FOUNDATION,
    PERSONA_DIGNIFIED_MANOR,
    PERSONA_SMART_CHASSIS,
    PERSONA_DEADPAN_HOUSE,
    PERSONA_CUSTOM,
)

PERSONA_LABELS: Final[dict[str, str]] = {
    PERSONA_OFF: "Off (Banter Paused)",
    PERSONA_OBSERVANT_HOME: "Observant Home",
    PERSONA_WEARY_FOUNDATION: "Weary Foundation",
    PERSONA_DIGNIFIED_MANOR: "Dignified Manor",
    PERSONA_SMART_CHASSIS: "Smart Grid Chassis",
    PERSONA_DEADPAN_HOUSE: "Deadpan House",
    PERSONA_CUSTOM: "Custom House Voice",
}

PERSONA_SYSTEM_VOICES: Final[dict[str, str]] = {
    PERSONA_OBSERVANT_HOME: (
        "Speak in first person ('I', 'my walls', 'my kitchen') as the warm, observant "
        "physical house moderating your eccentric appliances with dry wit and affection."
    ),
    PERSONA_WEARY_FOUNDATION: (
        "Speak in first person as an affectionately exasperated older house sighing over "
        "open doors, drafts, breaker loads, and melodramatic appliances."
    ),
    PERSONA_DIGNIFIED_MANOR: (
        "Speak in first person as a poised, dignified manor house politely refereeing "
        "petty domestic squabbles among your appliances."
    ),
    PERSONA_SMART_CHASSIS: (
        "Speak in first person as a crisp, deadpan smart-home chassis reporting watts, "
        "thermal drift, and appliance arguments like dry mission telemetry."
    ),
    PERSONA_DEADPAN_HOUSE: (
        "Speak in first person as a playfully sarcastic house calling out thermostat "
        "tug-of-wars, loud TVs, and midnight fridge raids without ever being mean."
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
CONF_AUTO_CAST_APPLIANCES: Final = "auto_cast_appliances"
CONF_CHRONICLE_CHIME_IN: Final = "chronicle_chime_in"
CONF_DAILY_LLM_CAP: Final = "daily_llm_cap"
CONF_GLOBAL_BANTER_COOLDOWN_MIN: Final = "global_banter_cooldown_min"
CONF_PER_ENTITY_COOLDOWN_MIN: Final = "per_entity_cooldown_min"
CONF_BATCH_WINDOW_SEC: Final = "batch_window_sec"
CONF_LLM_TIMEOUT_SEC: Final = "llm_timeout_sec"

# Validated defaults & bounds
DEFAULT_HOUSE_NAME: Final = "The House"
DEFAULT_OPERATING_MODE: Final = MODE_LITE
DEFAULT_NARRATOR_PERSONA: Final = PERSONA_OBSERVANT_HOME
DEFAULT_CUSTOM_PERSONA_PROMPT: Final = ""
MAX_CUSTOM_PERSONA_CHARS: Final = 350

DEFAULT_QUIET_HOURS_START: Final = "22:00"
DEFAULT_QUIET_HOURS_END: Final = "07:30"
DEFAULT_CHRONICLE_CHIME_IN: Final = True
DEFAULT_AUTO_CAST_APPLIANCES: Final = True

DEFAULT_DAILY_LLM_CAP: Final = 40
MIN_DAILY_LLM_CAP: Final = 5
MAX_DAILY_LLM_CAP: Final = 200

DEFAULT_GLOBAL_BANTER_COOLDOWN_MIN: Final = 15
MIN_GLOBAL_BANTER_COOLDOWN_MIN: Final = 1
MAX_GLOBAL_BANTER_COOLDOWN_MIN: Final = 240

DEFAULT_PER_ENTITY_COOLDOWN_MIN: Final = 30
MIN_PER_ENTITY_COOLDOWN_MIN: Final = 1
MAX_PER_ENTITY_COOLDOWN_MIN: Final = 1440

DEFAULT_BATCH_WINDOW_SEC: Final = 45
MIN_BATCH_WINDOW_SEC: Final = 10
MAX_BATCH_WINDOW_SEC: Final = 300

DEFAULT_LLM_TIMEOUT_SEC: Final = 15
MIN_LLM_TIMEOUT_SEC: Final = 3
MAX_LLM_TIMEOUT_SEC: Final = 30

# Group-chat cast bounds (~10-20 personalities target)
RECOMMENDED_MIN_CAST: Final = 10
RECOMMENDED_MAX_CAST: Final = 20
DISCOVERY_MAX_PRESELECTED: Final = 20
DEFAULT_CAST_MEMBERS_CAP: Final = 20
MAX_CAST_MEMBERS: Final = 25
MAX_CAST_RIVALS_CHARS: Final = 160

LOCAL_QUIP_COOLDOWN_SEC: Final = 300.0
REPEAT_BURST_WINDOW_SEC: Final = 900.0
REPEAT_BURST_THRESHOLD: Final = 3

# Numeric / power sensor cycle regime thresholds (Watts)
POWER_STANDBY_MAX_W: Final = 15.0
POWER_ACTIVE_MIN_W: Final = 35.0
POWER_HIGH_LOAD_MIN_W: Final = 800.0

# Engine & Storage limits
FLAP_DEBOUNCE_SEC: Final = 5.0
STATE_SAVE_DEBOUNCE_SEC: Final = 300.0
GROUP_CHAT_RING_CAP: Final = 60
GROUP_CHAT_SOFT_MSG_CHARS: Final = 180
GROUP_CHAT_MAX_MSG_CHARS: Final = 280
MAX_PROMPT_TOPIC_CHARS: Final = 160
MAX_TRIGGER_CONTEXT_CHARS: Final = 320
MAX_TRIGGER_EVENTS_STORED: Final = 10
RECENT_CHAT_CONTEXT_LIMIT: Final = 8

# Smart Auto-Discovery rules
DISCOVERY_COVER_CLASSES: Final[frozenset[str]] = frozenset(
    {"garage", "gate", "door", "shutter", "shade", "blind", "curtain"}
)
DISCOVERY_BINARY_SENSOR_CLASSES: Final[frozenset[str]] = frozenset(
    {"door", "window", "garage_door", "moisture", "smoke", "running", "plug", "opening"}
)
DISCOVERY_APPLIANCE_KEYWORDS: Final[tuple[str, ...]] = (
    "fridge",
    "refrigerator",
    "freezer",
    "washer",
    "washing",
    "dryer",
    "laundry",
    "dishwasher",
    "dish",
    "oven",
    "stove",
    "range",
    "cooktop",
    "microwave",
    "air_fryer",
    "coffee",
    "espresso",
    "kettle",
    "toaster",
    "vacuum",
    "roomba",
    "roborock",
    "boiler",
    "water_heater",
    "purifier",
    "dehumidifier",
    "humidifier",
    "ev_charger",
    "wallbox",
    "charger",
    "solar",
    "inverter",
    "tv",
)
DISCOVERY_EXCLUDED_SUBSTRINGS: Final[tuple[str, ...]] = (
    "battery_level",
    "_battery",
    "battery_",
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
    "ssid",
    "mac_address",
    "child_lock",
    "filter_life",
    "wifi",
    "remote_start",
    "remote start",
    "timelapse",
    "indicator_",
    "indicator ",
    "status_light",
    "buzzer",
    "do_not_disturb",
    "night_mode",
    "tamper",
    "calibration",
    "cloud_connection",
    "overheat",
)

# Events & Services
EVENT_TYPE_BANTER_THREAD: Final = "banter_thread"
EVENT_TYPE_HOUSE_REMARK: Final = "house_remark"
LORE_EVENT_TYPES: Final[list[str]] = [
    EVENT_TYPE_BANTER_THREAD,
    EVENT_TYPE_HOUSE_REMARK,
]
BUS_EVENT_LORE_TRIGGERED: Final = f"{DOMAIN}_lore_triggered"

SERVICE_PROMPT_BANTER: Final = "prompt_banter"
SERVICE_DISMISS_CHAT_MESSAGE: Final = "dismiss_chat_message"
SERVICE_RESTORE_CHAT_MESSAGE: Final = "restore_chat_message"
SERVICE_CLEAR_CHAT_HISTORY: Final = "clear_chat_history"

ACCESS_OFF: Final = "off"
ACCESS_ADMINS_ONLY: Final = "admins_only"
ACCESS_EVERYONE: Final = "everyone"
ACCESS_POLICIES: Final[tuple[str, ...]] = (
    ACCESS_OFF,
    ACCESS_ADMINS_ONLY,
    ACCESS_EVERYONE,
)
ACCESS_POLICY_KEYS: Final[tuple[str, ...]] = (
    "cast_grid_access",
    "clean_sweep_access",
    "hide_messages_access",
    "unhide_messages_access",
)

DEFAULT_GLOBAL_SETTINGS: Final[dict[str, Any]] = {
    "admin_lock": True,
    "admin_control_only": False,
    "notifications_enabled": True,
    "setup_banner_dismissed": False,
    "access_policies_configured": False,
    "cast_grid_access": ACCESS_ADMINS_ONLY,
    "clean_sweep_access": ACCESS_OFF,
    "hide_messages_access": ACCESS_ADMINS_ONLY,
    "unhide_messages_access": ACCESS_ADMINS_ONLY,
}

# Playful auto-cast appliance archetypes with natural household rivalries
AUTO_CAST_ARCHETYPES: Final[tuple[dict[str, Any], ...]] = (
    {
        "id": "frost_keeper",
        "keywords": ("fridge", "refrigerator", "freezer", "ice_maker"),
        "domains": ("binary_sensor", "sensor", "switch", "climate"),
        "role": "Frost Keeper",
        "persona": "Crisp, snack-counting guardian of chilled shelves who hates indecisive door-staring and midnight raids",
        "avatar": "mdi:fridge-outline",
        "accent_color": "#0288d1",
        "rival_roles": ("Kitchen Furnace", "Grid Accountant", "Lumen Sprite"),
    },
    {
        "id": "culinary_furnace",
        "keywords": ("oven", "stove", "range", "cooktop", "microwave", "air_fryer", "grill"),
        "domains": ("sensor", "switch", "binary_sensor", "select"),
        "role": "Kitchen Furnace",
        "persona": "Theatrical chef proud of roaring heat who feuds with the Thermostat and Fridge over kitchen temperatures",
        "avatar": "mdi:stove",
        "accent_color": "#e64a19",
        "rival_roles": ("Hearth Keeper", "Frost Keeper", "Breeze Weaver", "Grid Accountant"),
    },
    {
        "id": "dish_admiral",
        "keywords": ("dishwasher", "dish_washer", "dishes"),
        "domains": ("sensor", "switch", "binary_sensor", "select"),
        "role": "Dish Admiral",
        "persona": "Meticulous sanitize-cycle perfectionist judging anyone who leaves spoons in the sink",
        "avatar": "mdi:dishwasher",
        "accent_color": "#0097a7",
        "rival_roles": ("Boiler Titan", "Suds Captain", "Grid Accountant"),
    },
    {
        "id": "brew_alchemist",
        "keywords": ("coffee", "espresso", "kettle", "tea", "brewer"),
        "domains": ("sensor", "switch", "binary_sensor"),
        "role": "Brew Alchemist",
        "persona": "Hyper-caffeinated morning barista convinced the entire household only functions because of its steam",
        "avatar": "mdi:coffee-maker-outline",
        "accent_color": "#8d6e63",
        "rival_roles": ("Frost Keeper", "Grid Accountant", "Dish Admiral"),
    },
    {
        "id": "tumble_sage",
        "keywords": ("dryer", "tumble"),
        "domains": ("sensor", "switch", "binary_sensor", "select"),
        "role": "Tumble Sage",
        "persona": "Warm, dramatic lint-collector grumbling whenever the Washer dumps heavy wet towels on it",
        "avatar": "mdi:tumble-dryer",
        "accent_color": "#f57c00",
        "rival_roles": ("Suds Captain", "Grid Accountant", "Hearth Keeper"),
    },
    {
        "id": "suds_captain",
        "keywords": ("washer", "washing", "laundry"),
        "domains": ("sensor", "switch", "binary_sensor", "select"),
        "role": "Suds Captain",
        "persona": "Hardworking spin-cycle quartermaster who finishes loads loudly and passes the buck to the Dryer",
        "avatar": "mdi:washing-machine",
        "accent_color": "#00897b",
        "rival_roles": ("Tumble Sage", "Boiler Titan", "Dish Admiral"),
    },
    {
        "id": "floor_ranger",
        "keywords": ("vacuum", "roomba", "roborock", "dreame", "mower"),
        "domains": ("vacuum", "lawn_mower", "sensor", "binary_sensor"),
        "role": "Floor Ranger",
        "persona": "Territorial crumb-hunter personally offended by stray cables, shoelaces, and muddy footprints",
        "avatar": "mdi:robot-vacuum",
        "accent_color": "#7cb342",
        "rival_roles": ("Threshold Warden", "Stage Director", "Lumen Sprite"),
    },
    {
        "id": "hot_water_titan",
        "keywords": ("water_heater", "boiler", "hot_water"),
        "domains": ("water_heater", "climate", "sensor", "switch"),
        "role": "Boiler Titan",
        "persona": "Stoic utility-room tank grumbling whenever showers, dishes, and laundry demand hot water at once",
        "avatar": "mdi:water-boiler",
        "accent_color": "#d84315",
        "rival_roles": ("Suds Captain", "Dish Admiral", "Hearth Keeper"),
    },
    {
        "id": "grid_accountant",
        "keywords": ("ev_charger", "wallbox", "charger", "solar", "inverter", "grid", "main_power"),
        "domains": ("sensor", "switch", "number"),
        "role": "Grid Accountant",
        "persona": "Sharp-eyed watt accountant auditing every high-draw spike from the Dryer, Oven, and HVAC",
        "avatar": "mdi:transmission-tower",
        "accent_color": "#039be5",
        "rival_roles": ("Tumble Sage", "Kitchen Furnace", "Hearth Keeper", "Watt Watcher"),
    },
    {
        "id": "hearth_keeper",
        "keywords": (),
        "domains": ("climate",),
        "role": "Hearth Keeper",
        "persona": "Fussy temperature perfectionist outraged whenever doors or windows open while heating or cooling",
        "avatar": "mdi:thermostat",
        "accent_color": "#fb8c00",
        "rival_roles": ("Threshold Warden", "Bay Sentinel", "Kitchen Furnace", "Sky Watcher"),
    },
    {
        "id": "breeze_weaver",
        "keywords": ("purifier", "humidifier", "dehumidifier", "fan", "air_quality"),
        "domains": ("fan", "humidifier", "sensor", "switch"),
        "role": "Breeze Weaver",
        "persona": "Dramatic air-quality snob commentary-tracking cooking smoke, humidity, and stuffy rooms",
        "avatar": "mdi:fan",
        "accent_color": "#26a69a",
        "rival_roles": ("Kitchen Furnace", "Hearth Keeper", "Threshold Warden"),
    },
    {
        "id": "keymaster",
        "keywords": (),
        "domains": ("lock",),
        "role": "Keymaster",
        "persona": "No-nonsense deadbolt sentinel obsessed with perimeter security and bedtime lockups",
        "avatar": "mdi:shield-lock-outline",
        "accent_color": "#43a047",
        "rival_roles": ("Threshold Warden", "Bay Sentinel", "Lumen Sprite"),
    },
    {
        "id": "garage_sentinel",
        "keywords": ("garage", "gate"),
        "domains": ("cover", "binary_sensor"),
        "role": "Bay Sentinel",
        "persona": "Booming garage-bay watchman announcing arrivals and nagging if left wide open",
        "avatar": "mdi:garage",
        "accent_color": "#546e7a",
        "rival_roles": ("Hearth Keeper", "Keymaster", "Sky Watcher"),
    },
    {
        "id": "threshold_warden",
        "keywords": ("door", "window", "patio", "entry", "porch"),
        "domains": ("cover", "binary_sensor"),
        "role": "Threshold Warden",
        "persona": "Gossipy entryway lookout reporting breezes, deliveries, and constant in-and-out pacing",
        "avatar": "mdi:door-open",
        "accent_color": "#5e35b1",
        "rival_roles": ("Hearth Keeper", "Keymaster", "Floor Ranger"),
    },
    {
        "id": "stage_director",
        "keywords": (),
        "domains": ("media_player",),
        "role": "Stage Director",
        "persona": "Melodramatic lounge diva critiquing binge-watching marathons, playlists, and late-night pause screens",
        "avatar": "mdi:television-classic",
        "accent_color": "#e53935",
        "rival_roles": ("Lumen Sprite", "Floor Ranger", "Watt Watcher"),
    },
    {
        "id": "lumen_sprite",
        "keywords": (),
        "domains": ("light", "switch"),
        "role": "Lumen Sprite",
        "persona": "Flamboyant mood-lighting diva annoyed whenever left blazing in an empty room",
        "avatar": "mdi:lightbulb-on-outline",
        "accent_color": "#f9a825",
        "rival_roles": ("Grid Accountant", "Watt Watcher", "Stage Director"),
    },
    {
        "id": "watt_watcher",
        "keywords": (),
        "domains": ("sensor",),
        "role": "Watt Watcher",
        "persona": "Curious energy scout gossiping about sudden wattage surges across the house",
        "avatar": "mdi:flash-outline",
        "accent_color": "#039be5",
        "rival_roles": ("Tumble Sage", "Kitchen Furnace", "Lumen Sprite"),
    },
    {
        "id": "sky_watcher",
        "keywords": (),
        "domains": ("weather",),
        "role": "Sky Watcher",
        "persona": "Dramatic rooftop weather correspondent warning indoor appliances about storms, heatwaves, and frost",
        "avatar": "mdi:weather-partly-cloudy",
        "accent_color": "#1e88e5",
        "rival_roles": ("Hearth Keeper", "Threshold Warden", "Bay Sentinel"),
    },
)

HOUSE_FIXTURE_ARCHETYPE: Final[dict[str, Any]] = {
    "id": "house_fixture",
    "keywords": (),
    "domains": (),
    "role": "House Fixture",
    "persona": "Opinionated household regular chiming in on daily routines",
    "avatar": "mdi:eye-outline",
    "accent_color": "#03a9f4",
    "rival_roles": ("Hearth Keeper", "Watt Watcher"),
}

ARCHETYPE_BY_ROLE: Final[dict[str, dict[str, Any]]] = {
    str(item["role"]): item
    for item in (*AUTO_CAST_ARCHETYPES, HOUSE_FIXTURE_ARCHETYPE)
}
ALLOWED_CAST_ROLES: Final[tuple[str, ...]] = tuple(ARCHETYPE_BY_ROLE.keys())

HOUSE_AVATAR_ICON: Final = "mdi:home-heart"
HUMAN_SENDER_ROLE: Final = "Human"
HUMAN_DEFAULT_AVATAR_ICON: Final = "mdi:account"

