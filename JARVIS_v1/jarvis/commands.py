"""Recognise the few commands the app handles itself (no AI needed).

Matching is strict (whole sentence) on purpose, so a question such as
"اشرح لي كيف آخذ لقطة شاشة" goes to the AI instead of triggering an action.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .actions import find_app
from .textutil import normalize_ar


@dataclass(frozen=True)
class Command:
    kind: str  # "open_app" | "screenshot"
    arg: str = ""


# Matched on text already passed through normalize_ar (ة→ه, أ→ا, no diacritics).
_WAKE = re.compile(r"^(?:يا\s+)?(?:جارفس|جاروس|جارفيس|jarvis)\s+")
_OPEN = re.compile(
    r"^(?:افتح|شغل|open|launch|start|run)(?:\s?لي)?\s+(?:برنامج\s+|تطبيق\s+|the\s+)?(?P<app>.+)$"
)
_SHOT = re.compile(
    r"^(?:(?:خذ|اخذ|التقط|اعمل|سوي)\s+)?(?:لي\s+)?"
    r"(?:لقطه\s+(?:ال|لل|ل)?شاشه|صوره\s+(?:ال|لل|ل)?شاشه|صور\s+(?:ال)?شاشه|سكرين\s?شوت"
    r"|(?:take\s+(?:a\s+)?)?screen\s?shot)$"
)


def parse_command(text: str) -> Command | None:
    norm = _WAKE.sub("", normalize_ar(text))
    if _SHOT.fullmatch(norm):
        return Command("screenshot")
    match = _OPEN.fullmatch(norm)
    if match and find_app(match.group("app")):
        return Command("open_app", match.group("app"))
    return None
