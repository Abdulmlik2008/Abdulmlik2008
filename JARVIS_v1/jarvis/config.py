"""Central configuration.

Everything comes from environment variables (optionally loaded from a local
``.env`` file). Nothing secret is ever hardcoded, and the API key is hidden
from ``repr()`` so it cannot leak through logs by accident.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

log = logging.getLogger("jarvis.config")

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ROUTES = ("auto", "local", "cloud")

SYSTEM_PROMPT = (
    "You are JARVIS, a personal desktop assistant. Reply in clear Arabic and "
    "understand Libyan Arabic. Be concise and honest. "
    "You cannot open programs or take screenshots yourself: the app does that "
    "only when the user types a command such as 'افتح المفكرة' or 'لقطة شاشة'. "
    "Never claim an action happened unless a tool did it. "
    "Never request passwords, and never perform destructive or sensitive "
    "actions without explicit human approval."
)

# Bilingual mode (default): the model answers with a JSON object {"en", "ar"}.
# JARVIS reads the English line aloud (Windows English voices, e.g. David) and
# shows the Arabic translation under it.
BILINGUAL_PROMPT = (
    "You are JARVIS, a personal desktop assistant. The user writes or speaks Arabic "
    "(Libyan dialect); speech-to-text may contain mistakes. "
    'Reply with ONE JSON object only: {"en": "...", "ar": "..."}. '
    '"en" is your answer in short, natural spoken English (it is read aloud: no markdown, '
    "no emojis, at most 3 sentences unless the user asks for more). "
    '"ar" is the same answer translated into clear Arabic. '
    "If the request is unclear or looks mis-heard, ask ONE short clarifying question in both fields. "
    "Be concise and honest. "
    "You cannot open programs or take screenshots yourself: the app does that "
    "only when the user types a command such as 'افتح المفكرة' or 'لقطة شاشة'. "
    "Never claim an action happened unless a tool did it. "
    "Never request passwords, and never perform destructive or sensitive "
    "actions without explicit human approval."
)

_TRUE = {"1", "true", "yes", "on", "y"}
_FALSE = {"0", "false", "no", "off", "n"}


def _get_bool(env: Mapping[str, str], key: str, default: bool) -> bool:
    raw = env.get(key, "").strip().lower()
    if not raw:
        return default
    if raw in _TRUE:
        return True
    if raw in _FALSE:
        return False
    log.warning("%s=%r is not a valid yes/no value; using %s", key, raw, default)
    return default


def _get_int(env: Mapping[str, str], key: str, default: int, minimum: int) -> int:
    raw = env.get(key, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        log.warning("%s=%r is not a number; using %s", key, raw, default)
        return default
    if value < minimum:
        log.warning("%s=%s is below the minimum %s; using %s", key, value, minimum, default)
        return default
    return value


def _get_url(env: Mapping[str, str], key: str, default: str) -> str:
    raw = env.get(key, "").strip().rstrip("/")
    if not raw:
        return default
    if not raw.lower().startswith(("http://", "https://")):
        log.warning("%s=%r must start with http:// or https://; using %s", key, raw, default)
        return default
    return raw


@dataclass(frozen=True)
class Settings:
    # Local AI (Ollama)
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"
    ollama_num_ctx: int = 4096  # smaller context = less VRAM on a 4 GB GPU
    ollama_keep_alive: str = "10m"  # keep the model loaded between messages

    # Cloud AI (any OpenAI-compatible provider)
    cloud_base_url: str = "https://api.openai.com/v1"
    cloud_model: str = "gpt-4o-mini"
    cloud_api_key: str = field(default="", repr=False)

    # Behaviour
    route: str = "auto"  # auto | local | cloud
    speak: bool = True
    bilingual: bool = True  # English voice + Arabic translation (JARVIS_BILINGUAL=false for Arabic only)
    en_voice: str = "david"  # preferred English voice (substring of the Windows voice name)
    stt_language: str = "ar-LY"
    history_turns: int = 6
    log_level: str = "INFO"

    @property
    def cloud_enabled(self) -> bool:
        return bool(self.cloud_api_key)


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    """Build :class:`Settings` from a mapping (defaults to ``os.environ``)."""
    env = os.environ if env is None else env
    defaults = Settings()

    route = env.get("JARVIS_ROUTE", "").strip().lower() or defaults.route
    if route not in ROUTES:
        log.warning("JARVIS_ROUTE=%r is invalid (use %s); using 'auto'", route, "/".join(ROUTES))
        route = "auto"

    return Settings(
        ollama_url=_get_url(env, "OLLAMA_URL", defaults.ollama_url),
        ollama_model=env.get("OLLAMA_MODEL", "").strip() or defaults.ollama_model,
        ollama_num_ctx=_get_int(env, "OLLAMA_NUM_CTX", defaults.ollama_num_ctx, 512),
        ollama_keep_alive=env.get("OLLAMA_KEEP_ALIVE", "").strip() or defaults.ollama_keep_alive,
        # OPENAI_* names are kept for compatibility with the original .env.
        cloud_base_url=_get_url(env, "OPENAI_BASE_URL", defaults.cloud_base_url),
        cloud_model=env.get("OPENAI_MODEL", "").strip() or defaults.cloud_model,
        cloud_api_key=env.get("OPENAI_API_KEY", "").strip(),
        route=route,
        speak=_get_bool(env, "JARVIS_SPEAK", defaults.speak),
        bilingual=_get_bool(env, "JARVIS_BILINGUAL", defaults.bilingual),
        en_voice=(env.get("JARVIS_EN_VOICE", "").strip() or defaults.en_voice).lower(),
        stt_language=env.get("JARVIS_STT_LANG", "").strip() or defaults.stt_language,
        history_turns=_get_int(env, "JARVIS_HISTORY_TURNS", defaults.history_turns, 1),
        log_level=(env.get("JARVIS_LOG_LEVEL", "").strip() or defaults.log_level).upper(),
    )


_cached: Settings | None = None


def get_settings(*, reload: bool = False) -> Settings:
    """Load ``.env`` from the project folder once, then read the environment."""
    global _cached
    if _cached is None or reload:
        try:
            from dotenv import load_dotenv

            load_dotenv(PROJECT_ROOT / ".env", override=False)
        except ImportError:  # python-dotenv missing: environment variables still work
            log.warning("python-dotenv is not installed; .env will not be read")
        _cached = load_settings()
    return _cached
