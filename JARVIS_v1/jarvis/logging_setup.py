"""Logging with automatic secret redaction.

Logs go to a rotating file in ``%LOCALAPPDATA%\\JARVIS\\logs`` on Windows
(deliberately outside OneDrive) and to the console. Anything that looks like an
API key or bearer token is masked before it is written.
"""

from __future__ import annotations

import logging
import os
import re
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path

_SECRETS = [
    (re.compile(r"sk-[A-Za-z0-9_\-]{8,}"), "sk-***"),
    (re.compile(r"(?i)(bearer\s+)[A-Za-z0-9._\-]{8,}"), r"\1***"),
    (re.compile(r"(?i)((?:api[_-]?key|token|password|secret)[\"']?\s*[:=]\s*[\"']?)[^\s\"',;]{4,}"), r"\1***"),
]
_FORMAT = "%(asctime)s %(levelname)-7s %(name)s: %(message)s"


def redact(text: str) -> str:
    for pattern, replacement in _SECRETS:
        text = pattern.sub(replacement, text)
    return text


class RedactingFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return redact(super().format(record))


def default_log_dir() -> Path:
    if os.name == "nt":
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(base) / "JARVIS" / "logs"
    return Path.home() / ".local" / "share" / "jarvis" / "logs"


def setup_logging(level: str = "INFO", log_dir: Path | None = None) -> Path:
    """Configure the root logger (idempotent). Returns the log file path."""
    log_dir = log_dir or default_log_dir()
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / "jarvis.log"

    root = logging.getLogger()
    for handler in list(root.handlers):
        if getattr(handler, "_jarvis", False):
            root.removeHandler(handler)
            handler.close()

    formatter = RedactingFormatter(_FORMAT)
    file_handler = RotatingFileHandler(log_file, maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    console = logging.StreamHandler(sys.stderr)
    for handler in (file_handler, console):
        handler.setFormatter(formatter)
        handler._jarvis = True  # type: ignore[attr-defined]
        root.addHandler(handler)

    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    # Never let HTTP libraries log request bodies/headers at debug level.
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    return log_file
