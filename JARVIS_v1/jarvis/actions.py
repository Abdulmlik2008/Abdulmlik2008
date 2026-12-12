"""Controlled actions JARVIS may perform.

Safety model
------------
* No shell, no arbitrary commands: only programs from the ``APPS`` allow-list.
* Sensitive actions take a mandatory ``confirm`` callback, so permission is
  enforced *here*, not only in the UI.
* Every action returns an :class:`ActionResult` and is logged (activity log).
"""

from __future__ import annotations

import logging
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from .textutil import normalize_ar

log = logging.getLogger("jarvis.actions")

Confirm = Callable[[str], bool]


@dataclass(frozen=True)
class ActionResult:
    ok: bool
    message: str  # shown to the user (Arabic)
    detail: str = ""  # e.g. file path
    message_en: str = ""  # English line (read aloud in bilingual mode)


@dataclass(frozen=True)
class AppSpec:
    key: str
    label: str
    argv: tuple[str, ...]
    aliases: tuple[str, ...]
    label_en: str = ""


APPS: tuple[AppSpec, ...] = (
    AppSpec("notepad", "المفكرة", ("notepad.exe",), ("notepad", "المفكرة", "مفكرة"), "Notepad"),
    AppSpec("calculator", "الحاسبة", ("calc.exe",),
            ("calculator", "calc", "الحاسبة", "حاسبة", "الالة الحاسبة"), "the Calculator"),
    AppSpec("explorer", "مستكشف الملفات", ("explorer.exe",),
            ("explorer", "file explorer", "الملفات", "ملفات", "مستكشف الملفات"), "File Explorer"),
    AppSpec("paint", "الرسام", ("mspaint.exe",), ("paint", "mspaint", "الرسام", "رسام"), "Paint"),
)

_launch = subprocess.Popen  # replaced in tests


def _alias_table() -> dict[str, AppSpec]:
    table: dict[str, AppSpec] = {}
    for spec in APPS:
        for alias in (*spec.aliases, spec.key, spec.label):
            norm = normalize_ar(alias)
            table[norm] = spec
            if norm.startswith("ال"):
                table[norm[2:]] = spec
    return table


_ALIASES = _alias_table()


def find_app(name: str) -> AppSpec | None:
    norm = normalize_ar(name)
    return _ALIASES.get(norm) or (_ALIASES.get(norm[2:]) if norm.startswith("ال") else None)


def open_app(name: str) -> ActionResult:
    spec = find_app(name)
    if spec is None:
        log.warning("blocked: %r is not in the allow-list", name)
        return ActionResult(False, "البرنامج غير موجود في قائمة البرامج المسموح بها.",
                            message_en="That program is not on my allowed list.")
    try:
        _launch(list(spec.argv), shell=False)
    except OSError as exc:  # e.g. not on Windows, or program missing
        log.error("could not start %s: %s", spec.argv[0], exc)
        return ActionResult(False, f"تعذر فتح {spec.label}.", detail=str(exc),
                            message_en=f"I could not open {spec.label_en}.")
    log.info("opened %s", spec.key)
    return ActionResult(True, f"فتحت {spec.label}.", message_en=f"Opening {spec.label_en}.")


def _default_grab() -> Any:
    from PIL import ImageGrab  # Pillow: ships Windows wheels, no pyautogui needed

    return ImageGrab.grab(all_screens=True)  # all monitors


def screenshot(confirm: Confirm, *, grabber: Callable[[], Any] | None = None,
               folder: Path | None = None, now: datetime | None = None) -> ActionResult:
    """Save a screenshot, but only if ``confirm`` approves. The image stays on disk."""
    if not confirm("هل تسمح بالتقاط صورة للشاشة؟"):
        log.info("screenshot declined by user")
        return ActionResult(False, "تم الإلغاء. ما التقطتش أي صورة.",
                            message_en="Cancelled. I did not take any screenshot.")
    try:
        image = (grabber or _default_grab)()
        folder = folder or Path.home() / "Pictures" / "JARVIS"
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"screen_{(now or datetime.now()):%Y%m%d_%H%M%S}.png"
        image.save(path)
    except Exception as exc:  # grabbing/saving can fail in many OS-specific ways
        log.exception("screenshot failed")
        return ActionResult(False, "تعذر التقاط الشاشة.", detail=str(exc),
                            message_en="I could not capture the screen.")
    log.info("screenshot saved: %s", path)
    return ActionResult(True, f"حُفظت الصورة: {path}", detail=str(path),
                        message_en="Screenshot saved in your Pictures folder.")
