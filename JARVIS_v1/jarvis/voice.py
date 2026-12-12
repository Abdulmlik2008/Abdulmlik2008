"""Voice I/O (Phase 1: repaired starter; the full voice system is Phase 2).

Fixes over the starter version
------------------------------
* The TTS engine lives in ONE dedicated worker thread (COM on Windows must be
  initialised in the thread that uses it; the starter created the engine on the
  UI thread, used it from other threads, and even built a whole TTS engine just
  to listen).
* Speech is queued (no "run loop already started" errors) and can be stopped.
* Microphone problems are reported with a clear reason instead of one generic
  message.

NOT verified on real hardware yet: needs a Windows machine with a microphone and
an installed Arabic voice (Settings → Time & language → Speech).
"""

from __future__ import annotations

import importlib
import logging
import queue
import re
import threading
from collections.abc import Callable
from typing import Any

from .textutil import has_arabic

log = logging.getLogger("jarvis.voice")

_ARABIC_VOICE = re.compile(r"arab|(?<![a-z])ar[-_]|hoda|naayf|hamed|shakir|salma|zariyah|laila")

NO_ARABIC_VOICE_TIP = (
    "ما لقيتش صوت عربي في ويندوز، فما نقدرش نقرأ الرد بصوت. "
    "نزّله من: الإعدادات ← الوقت واللغة ← الكلام ← إضافة أصوات."
)


class VoiceError(Exception):
    def __init__(self, kind: str, message: str) -> None:
        super().__init__(message)
        self.kind = kind
        self.message = message


# ------------------------------------------------------------------- speaking


def pick_voice(voices: list[Any], arabic: bool) -> Any | None:
    """Return an Arabic voice when ``arabic`` is requested and one exists."""
    if not arabic:
        return None
    for voice in voices:
        blob = " ".join(
            str(part) for part in (getattr(voice, "id", ""), getattr(voice, "name", ""),
                                   *(getattr(voice, "languages", None) or ()))
        ).lower()
        if _ARABIC_VOICE.search(blob):
            return voice
    return None


def pick_english_voice(voices: list[Any], hint: str = "david") -> Any | None:
    """Prefer the voice whose name contains ``hint`` (default: David, a male voice that
    suits JARVIS), then any other English voice, else ``None`` (engine default)."""
    english = []
    for voice in voices:
        langs = " ".join(str(lang) for lang in (getattr(voice, "languages", None) or ()))
        blob = f"{getattr(voice, 'id', '')} {getattr(voice, 'name', '')} {langs}".lower()
        if re.search(r"(?<![a-z])en[-_ ]|english|david|zira|mark|hazel|george|ryan", blob):
            english.append((voice, blob))
    wanted = hint.strip().lower()
    for voice, blob in english:
        if wanted and wanted in blob:
            return voice
    return english[0][0] if english else None


def _default_engine() -> Any:
    import pyttsx3

    return pyttsx3.init()


def _com_init() -> None:
    try:  # Windows only; harmless elsewhere
        import comtypes

        comtypes.CoInitialize()
    except Exception:  # noqa: BLE001 - optional dependency / non-Windows
        pass


class Speaker:
    """Non-blocking text-to-speech with a stop button."""

    def __init__(self, engine_factory: Callable[[], Any] | None = None, rate: int = 175,
                 on_warning: Callable[[str], None] | None = None, en_voice: str = "david") -> None:
        self._factory = engine_factory or _default_engine
        self._rate = rate
        self._en_voice = en_voice
        self._on_warning = on_warning
        self._queue: queue.Queue[tuple[int, str] | None] = queue.Queue()
        self._generation = 0
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()
        self._warned = False

    def speak(self, text: str) -> None:
        if not text.strip():
            return
        with self._lock:
            if self._thread is None:
                self._thread = threading.Thread(target=self._run, name="jarvis-tts", daemon=True)
                self._thread.start()
            self._queue.put((self._generation, text))

    def stop(self) -> None:
        """Interrupt the current sentence and drop everything queued."""
        with self._lock:
            self._generation += 1
            while True:
                try:
                    self._queue.get_nowait()
                except queue.Empty:
                    break

    def shutdown(self) -> None:
        self.stop()
        self._queue.put(None)

    # -- worker thread ------------------------------------------------------
    def _warn_once(self, message: str) -> None:
        if not self._warned:
            self._warned = True
            log.warning(message)
            if self._on_warning:
                self._on_warning(message)

    def _run(self) -> None:
        _com_init()
        engine: Any = None
        while True:
            item = self._queue.get()
            if item is None:
                return
            generation, text = item
            if generation != self._generation:
                continue
            try:
                if engine is None:
                    engine = self._factory()
                    engine.setProperty("rate", self._rate)
                arabic = has_arabic(text)
                voices = engine.getProperty("voices")
                voice = pick_voice(voices, arabic) if arabic else pick_english_voice(voices, self._en_voice)
                if arabic and voice is None:
                    self._warn_once(NO_ARABIC_VOICE_TIP)
                    continue
                if voice is not None:
                    engine.setProperty("voice", voice.id)

                interrupted = False

                def on_word(*_args: Any, _gen: int = generation, _engine: Any = engine) -> None:
                    nonlocal interrupted
                    if self._generation != _gen:
                        interrupted = True
                        _engine.stop()

                engine.connect("started-word", on_word)
                engine.say(text)
                engine.runAndWait()
                if interrupted:
                    engine = None  # rebuild after a stop: avoids stuck run loops
            except Exception:  # noqa: BLE001 - TTS must never crash the app
                log.exception("text-to-speech failed")
                engine = None


# ------------------------------------------------------------------ listening


def listen_once(language: str = "ar-LY", *, timeout: float = 5, phrase_time_limit: float = 12,
                sr_module: Any = None) -> str:
    """Record one phrase and transcribe it (online: audio goes to Google's service).

    Raises :class:`VoiceError` with a user-friendly message on every failure.
    """
    try:
        sr = sr_module or importlib.import_module("speech_recognition")
    except ImportError as exc:
        raise VoiceError("missing_dependency", "مكتبة SpeechRecognition ما هيش مثبتة.") from exc

    recognizer = sr.Recognizer()
    try:
        with sr.Microphone() as source:
            recognizer.adjust_for_ambient_noise(source, duration=0.5)
            audio = recognizer.listen(source, timeout=timeout, phrase_time_limit=phrase_time_limit)
    except sr.WaitTimeoutError as exc:
        raise VoiceError("no_speech", "ما سمعتش حاجة. جرّب مرة ثانية.") from exc
    except (OSError, AttributeError) as exc:  # no mic / PyAudio missing
        log.error("microphone unavailable: %s", exc)
        raise VoiceError("no_mic", "ما لقيتش ميكروفون يشتغل. راجع الميكروفون وتثبيت PyAudio.") from exc

    try:
        return recognizer.recognize_google(audio, language=language)
    except sr.UnknownValueError as exc:
        raise VoiceError("not_understood", "ما فهمتش الكلام. جرّب مرة ثانية وبصوت أوضح.") from exc
    except sr.RequestError as exc:
        log.error("speech service error: %s", exc)
        raise VoiceError("network", "ما نقدرش نوصل لخدمة التعرف على الصوت. راجع الإنترنت.") from exc
