"""Small Arabic/Latin text helpers shared by commands, UI and voice."""

from __future__ import annotations

import re
import unicodedata

# Tashkeel (diacritics), Quranic marks, and tatweel.
_MARKS = re.compile("[ؐ-ًؚ-ٰٟۖ-ۭـ]")
_PUNCT = re.compile("[.,!?;:\"'()\\[\\]{}؟،؛]+")


def normalize_ar(text: str) -> str:
    """Normalise text for matching (not for display).

    Lower-cases Latin, removes diacritics/tatweel/punctuation and unifies the
    letter variants people type inconsistently: أ إ آ → ا, ى → ي, ة → ه.
    """
    t = unicodedata.normalize("NFKC", text).lower()
    t = _MARKS.sub("", t)
    t = re.sub("[أإآ]", "ا", t)
    t = t.replace("ى", "ي").replace("ة", "ه")
    t = _PUNCT.sub(" ", t)
    return re.sub(r"\s+", " ", t).strip()


def has_arabic(text: str) -> bool:
    return any(
        "؀" <= ch <= "ۿ" or "ݐ" <= ch <= "ݿ" or "ࢠ" <= ch <= "ࣿ"
        for ch in text
    )


def is_rtl(text: str) -> bool:
    """True if the first strongly-directional character is right-to-left."""
    for ch in text:
        kind = unicodedata.bidirectional(ch)
        if kind in ("R", "AL"):
            return True
        if kind == "L":
            return False
    return False
