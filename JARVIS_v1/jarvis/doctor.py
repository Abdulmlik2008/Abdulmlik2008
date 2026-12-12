"""Self-diagnosis:  python -m jarvis.doctor

Checks everything JARVIS depends on and tells you, in plain words, what to fix.
Nothing here sends your data anywhere (it only asks your local Ollama and lists
your own microphones / voices).
"""

from __future__ import annotations

import importlib.util
import struct
import sys
from collections.abc import Callable

from .brain import OllamaClient
from .config import Settings, get_settings
from .voice import pick_voice

OK, WARN, BAD = "OK ", "!! ", "XX "

REQUIRED = {
    "PySide6": "PySide6-Essentials",
    "requests": "requests",
    "dotenv": "python-dotenv",
    "PIL": "Pillow",
    "pyttsx3": "pyttsx3",
    "speech_recognition": "SpeechRecognition",
    "pyaudio": "PyAudio",
}

Line = tuple[str, str]


def check_python() -> list[Line]:
    version = ".".join(map(str, sys.version_info[:3]))
    bits = struct.calcsize("P") * 8
    if not (3, 11) <= sys.version_info[:2] <= (3, 13):
        return [(WARN, f"Python {version}: المجرَّب هو 3.11 إلى 3.13 (غيره قد يفشل تثبيت PyAudio معه).")]
    if bits != 64:
        return [(BAD, "Python 32-bit: ثبّت نسخة 64-bit.")]
    return [(OK, f"Python {version} (64-bit)")]


def check_modules() -> list[Line]:
    lines: list[Line] = []
    for module, package in REQUIRED.items():
        if importlib.util.find_spec(module) is None:
            lines.append((BAD, f"المكتبة {package} ناقصة. نفّذ: pip install {package}"))
    return lines or [(OK, "كل المكتبات المطلوبة مثبتة")]


def check_ollama(settings: Settings) -> list[Line]:
    health = OllamaClient(settings).health()
    if not health["reachable"]:
        return [(BAD, f"Ollama مش شغّال على {settings.ollama_url}. افتح تطبيق Ollama.")]
    if not health["model_installed"]:
        return [(BAD, f"النموذج {settings.ollama_model} مش منزّل. نفّذ: ollama pull {settings.ollama_model}")]
    return [(OK, f"Ollama شغّال والنموذج {settings.ollama_model} موجود")]


def check_cloud(settings: Settings) -> list[Line]:
    if settings.cloud_enabled:
        return [(OK, f"السحابة مفعّلة ({settings.cloud_model}) — المفتاح موجود (مخفي)")]
    return [(WARN, "السحابة غير مفعّلة (اختياري): ضع OPENAI_API_KEY في .env")]


def check_microphones() -> list[Line]:
    try:
        import pyaudio
    except ImportError:
        return [(BAD, "PyAudio غير مثبت، فالميكروفون ما يشتغلش.")]
    audio = pyaudio.PyAudio()
    try:
        names = [
            audio.get_device_info_by_index(i)["name"]
            for i in range(audio.get_device_count())
            if audio.get_device_info_by_index(i).get("maxInputChannels", 0) > 0
        ]
    finally:
        audio.terminate()
    if not names:
        return [(BAD, "ما لقيتش أي ميكروفون. راجع الإعدادات ← النظام ← الصوت ← الإدخال.")]
    return [(OK, f"ميكروفونات ({len(names)}):")] + [("   ", f"- {n}") for n in names]


def check_voices() -> list[Line]:
    try:
        import pyttsx3

        voices = pyttsx3.init().getProperty("voices")
    except Exception as exc:  # noqa: BLE001 - any driver failure is a finding, not a crash
        return [(BAD, f"محرك الصوت ما اشتغلش: {exc}")]
    if pick_voice(voices, arabic=True) is None:
        return [(WARN, "ما فيش صوت عربي. نزّله: الإعدادات ← الوقت واللغة ← الكلام ← إضافة أصوات."),
                *[("   ", f"- {v.name}") for v in voices]]
    return [(OK, "فيه صوت عربي مثبت")]


def run(checks: list[tuple[str, Callable[[], list[Line]]]]) -> int:
    worst = 0
    for title, check in checks:
        print(f"\n[{title}]")
        try:
            lines = check()
        except Exception as exc:  # noqa: BLE001
            lines = [(BAD, f"الفحص نفسه فشل: {exc}")]
        for mark, text in lines:
            print(f" {mark} {text}")
            worst = max(worst, {OK: 0, WARN: 1, BAD: 2}.get(mark, 0))
    print("\n" + {0: "كل شيء تمام.", 1: "تمام مع ملاحظات (!!) اختيارية.",
                  2: "فيه مشاكل (XX) لازم تتصلح."}[worst])
    return 1 if worst == 2 else 0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # Arabic in the Windows console
    settings = get_settings()
    return run([
        ("Python", check_python),
        ("المكتبات", check_modules),
        ("الذكاء المحلي (Ollama)", lambda: check_ollama(settings)),
        ("الذكاء السحابي", lambda: check_cloud(settings)),
        ("الميكروفون", check_microphones),
        ("الأصوات", check_voices),
    ])


if __name__ == "__main__":
    raise SystemExit(main())
