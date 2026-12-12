import threading
import time
import types

import pytest

from jarvis.voice import NO_ARABIC_VOICE_TIP, Speaker, VoiceError, listen_once, pick_english_voice, pick_voice


def V(id_, name, langs=()):
    return types.SimpleNamespace(id=id_, name=name, languages=list(langs))


EN = V("HKEY\\TTS_MS_EN-US_ZIRA_11.0", "Microsoft Zira Desktop - English (United States)")
AR = V("HKEY\\TTS_MS_AR-EG_HODA_11.0", "Microsoft Hoda Desktop - Arabic (Egypt)")


def test_pick_voice():
    assert pick_voice([EN, AR], arabic=True) is AR
    assert pick_voice([EN], arabic=True) is None
    assert pick_voice([EN, AR], arabic=False) is None
    assert pick_voice([V("x", "Naayf")], arabic=True).name == "Naayf"


class FakeEngine:
    def __init__(self, voices, log):
        self.voices, self.log, self.props, self.cb, self.queued = voices, log, {}, None, None

    def setProperty(self, k, v):
        self.props[k] = v

    def getProperty(self, k):
        return self.voices if k == "voices" else None

    def connect(self, topic, cb):
        self.cb = cb

    def say(self, text):
        self.queued = text

    def runAndWait(self):
        self.log.append(("spoke", self.queued, self.props.get("voice")))
        if self.cb:
            self.cb("w", 0, 1)

    def stop(self):
        self.log.append(("stopped", self.queued))


def wait_for(cond, timeout=3.0):
    end = time.time() + timeout
    while time.time() < end:
        if cond():
            return True
        time.sleep(0.01)
    return False


def test_speaker_uses_arabic_voice_and_runs_in_one_thread():
    log, threads = [], set()

    def factory():
        threads.add(threading.current_thread().name)
        return FakeEngine([EN, AR], log)

    sp = Speaker(engine_factory=factory)
    sp.speak("مرحبا بك")
    sp.speak("hello")
    assert wait_for(lambda: len(log) >= 2)
    assert log[0][1] == "مرحبا بك" and log[0][2] == AR.id
    assert log[1][1] == "hello"
    assert threads == {"jarvis-tts"}  # engine created inside the worker thread only
    sp.shutdown()


def test_speaker_warns_once_when_no_arabic_voice():
    log, warnings = [], []
    sp = Speaker(engine_factory=lambda: FakeEngine([EN], log), on_warning=warnings.append)
    sp.speak("مرحبا")
    sp.speak("اهلا")
    assert wait_for(lambda: len(warnings) == 1)
    time.sleep(0.2)
    assert warnings == [NO_ARABIC_VOICE_TIP]
    assert log == []  # nothing spoken with the wrong voice
    sp.shutdown()


def test_stop_interrupts_current_speech_and_drops_queue():
    log = []
    release = threading.Event()

    class SlowEngine(FakeEngine):
        def runAndWait(self):
            self.log.append(("start", self.queued))
            release.wait(2)
            if self.cb:
                self.cb("w", 0, 1)  # word boundary AFTER stop(): engine must be told to stop

    sp = Speaker(engine_factory=lambda: SlowEngine([EN], log))
    sp.speak("one")
    assert wait_for(lambda: ("start", "one") in log)
    sp.speak("two")  # queued behind "one"
    sp.stop()
    release.set()
    assert wait_for(lambda: ("stopped", "one") in log)
    time.sleep(0.2)
    assert ("start", "two") not in log  # queue was dropped
    sp.shutdown()


def test_tts_failure_does_not_kill_the_worker():
    calls = {"n": 0}
    log = []

    def factory():
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("driver exploded")
        return FakeEngine([EN], log)

    sp = Speaker(engine_factory=factory)
    sp.speak("first")
    sp.speak("second")
    assert wait_for(lambda: any(x[1] == "second" for x in log))
    sp.shutdown()


# ---- listen_once with a fake speech_recognition module -------------------------
def fake_sr(*, mic_error=None, listen_error=None, recog_error=None, text="مرحبا"):
    class WaitTimeoutError(Exception): ...

    class UnknownValueError(Exception): ...

    class RequestError(Exception): ...

    class Mic:
        def __enter__(self):
            if mic_error:
                raise mic_error
            return self

        def __exit__(self, *a):
            return False

    class Rec:
        def adjust_for_ambient_noise(self, *a, **k): ...

        def listen(self, *a, **k):
            if listen_error:
                raise listen_error(ns)
            return b"audio"

        def recognize_google(self, audio, language):
            if recog_error:
                raise recog_error(ns)
            return f"{text}|{language}"

    ns = types.SimpleNamespace(WaitTimeoutError=WaitTimeoutError, UnknownValueError=UnknownValueError,
                               RequestError=RequestError, Microphone=Mic, Recognizer=Rec)
    return ns


def kind_of(sr):
    with pytest.raises(VoiceError) as info:
        listen_once(sr_module=sr)
    return info.value.kind


def test_listen_ok_passes_language():
    assert listen_once("ar-LY", sr_module=fake_sr()) == "مرحبا|ar-LY"


def test_listen_no_default_input_device():
    assert kind_of(fake_sr(mic_error=OSError("No Default Input Device Available"))) == "no_mic"


def test_listen_without_pyaudio_is_a_clear_error():
    assert kind_of(fake_sr(mic_error=AttributeError("Could not find PyAudio"))) == "no_mic"


def test_listen_silence():
    assert kind_of(fake_sr(listen_error=lambda ns: ns.WaitTimeoutError())) == "no_speech"


def test_listen_unintelligible():
    assert kind_of(fake_sr(recog_error=lambda ns: ns.UnknownValueError())) == "not_understood"


def test_listen_service_offline():
    assert kind_of(fake_sr(recog_error=lambda ns: ns.RequestError("offline"))) == "network"


DAVID = V("HKEY\\TTS_MS_EN-US_DAVID_11.0", "Microsoft David Desktop - English (United States)")


def test_pick_english_voice_prefers_hint_then_any_english():
    assert pick_english_voice([EN, AR, DAVID], "david") is DAVID
    assert pick_english_voice([AR, EN], "david") is EN  # hint missing: any English voice
    assert pick_english_voice([AR], "david") is None  # never an Arabic voice for English text
    assert pick_english_voice([], "david") is None


def test_speaker_reads_english_with_the_preferred_english_voice():
    log = []
    sp = Speaker(engine_factory=lambda: FakeEngine([AR, EN, DAVID], log), en_voice="david")
    sp.speak("Opening Notepad.")
    assert wait_for(lambda: len(log) >= 1)
    assert log[0][1] == "Opening Notepad." and log[0][2] == DAVID.id
    sp.shutdown()
