"""UI tests run headless (QT_QPA_PLATFORM=offscreen). Skipped if PySide6 is unavailable."""

import os
import time

import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
QtWidgets = pytest.importorskip("PySide6.QtWidgets", reason="PySide6 not installed", exc_type=ImportError)

from PySide6.QtCore import Qt  # noqa: E402

from jarvis import actions  # noqa: E402
from jarvis.brain import Reply  # noqa: E402
from jarvis.config import Settings  # noqa: E402
from jarvis.ui import JarvisWindow  # noqa: E402
from jarvis.voice import VoiceError  # noqa: E402


@pytest.fixture(scope="module")
def app():
    return QtWidgets.QApplication.instance() or QtWidgets.QApplication([])


class FakeRouter:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []

    def ask(self, messages, route=None):
        self.calls.append((list(messages), route))
        time.sleep(0.05)
        return self.replies.pop(0)

    def health(self):
        return {"local": {"reachable": True, "model_installed": True}, "cloud": {"configured": False, "model": "m"}}


class FakeSpeaker:
    def __init__(self):
        self.spoken, self.stops = [], 0

    def speak(self, text):
        self.spoken.append(text)

    def stop(self):
        self.stops += 1

    def shutdown(self):
        pass


def pump(app, cond, timeout=3.0):
    end = time.time() + timeout
    while time.time() < end:
        app.processEvents()
        if cond():
            return True
        time.sleep(0.01)
    return False


def make_window(app, replies=(), confirm=lambda m: False, listen=None):
    router, speaker = FakeRouter(replies), FakeSpeaker()
    win = JarvisWindow(Settings(), router=router, speaker=speaker, confirm=confirm, listen=listen)
    pump(app, lambda: "✔" in win.local_lbl.text())
    return win, router, speaker


def test_window_builds_rtl_with_status(app):
    win, _, _ = make_window(app)
    assert win.layoutDirection() == Qt.LayoutDirection.RightToLeft
    assert "✔" in win.local_lbl.text()
    assert "غير مفعّل" in win.cloud_lbl.text()
    assert not win.route_box.model().item(2).isEnabled()  # cloud option disabled without a key


def test_chat_roundtrip_speaks_and_keeps_history(app):
    win, _, speaker = make_window(app, [Reply("أهلا بيك\nسطر ثاني", True, "local", "محلي · m")])
    win.entry.setText("مرحبا")
    win.send()
    assert win._busy and not win.entry.isEnabled()
    assert pump(app, lambda: not win._busy)
    assert win.history == [{"role": "user", "content": "مرحبا"},
                           {"role": "assistant", "content": "أهلا بيك\nسطر ثاني"}]
    assert speaker.spoken == ["أهلا بيك\nسطر ثاني"]
    assert "سطر ثاني" in win.log.document().toPlainText()


def test_arabic_blocks_are_right_to_left(app):
    win, _, _ = make_window(app)
    win.add_message("أنت", "مرحبا كيف الحال", "user")
    win.add_message("you", "hello there", "user")
    directions = {}
    block = win.log.document().begin()
    while block.isValid():
        directions[block.text().split("\u2028")[-1]] = block.textDirection()  # last line = message body
        block = block.next()
    assert directions["مرحبا كيف الحال"] == Qt.LayoutDirection.RightToLeft
    assert directions["hello there"] == Qt.LayoutDirection.LeftToRight


def test_failed_reply_is_not_stored_in_history(app):
    win, _, speaker = make_window(app, [Reply("تعذر الرد.", False, "none", "غير متصل")])
    win.entry.setText("سؤال")
    win.send()
    assert pump(app, lambda: not win._busy)
    assert win.history == []
    assert speaker.spoken == []
    assert win.entry.isEnabled()


def test_typed_command_opens_app_without_calling_the_ai(app, monkeypatch):
    launched = []
    monkeypatch.setattr(actions, "_launch", lambda argv, **kw: launched.append(argv))
    win, router, speaker = make_window(app)
    win.entry.setText("افتح المفكرة")  # the starter's regex never matched this
    win.send()
    assert launched == [["notepad.exe"]]
    assert router.calls == []
    assert speaker.spoken == ["Opening Notepad."]  # bilingual: English is spoken...
    assert "فتحت المفكرة." in win.log.document().toPlainText()  # ...Arabic translation is shown


def test_screenshot_requires_confirmation(app, monkeypatch):
    grabbed = []
    monkeypatch.setattr(actions, "_default_grab", lambda: grabbed.append(1))
    win, _, _ = make_window(app, confirm=lambda m: False)
    win.entry.setText("لقطة شاشة")
    win.send()
    assert grabbed == []
    assert "تم الإلغاء" in win.log.document().toPlainText()


def test_stop_discards_pending_answer(app):
    win, _, speaker = make_window(app, [Reply("متأخر", True, "local", "محلي")])
    win.entry.setText("مرحبا")
    win.send()
    win.stop()
    assert not win._busy and win.history == [] and speaker.stops == 1
    pump(app, lambda: False, timeout=0.4)  # let the late answer arrive
    assert "متأخر" not in win.log.document().toPlainText()
    assert speaker.spoken == []


def test_unexpected_router_exception_does_not_freeze_ui(app):
    class Exploding(FakeRouter):
        def ask(self, messages, route=None):
            raise RuntimeError("kaboom")

    win = JarvisWindow(Settings(), router=Exploding([]), speaker=FakeSpeaker())
    win.entry.setText("مرحبا")
    win.send()
    assert pump(app, lambda: not win._busy)
    assert win.entry.isEnabled() and win.history == []


def test_voice_error_is_shown_and_button_reenabled(app):
    def failing():
        raise VoiceError("no_mic", "ما لقيتش ميكروفون")

    win, _, _ = make_window(app, listen=failing)
    win.listen()
    assert pump(app, lambda: win.listen_btn.isEnabled())
    assert "ما لقيتش ميكروفون" in win.log.document().toPlainText()


def test_heard_text_is_sent_as_a_message(app):
    win, router, _ = make_window(app, [Reply("تمام", True, "local", "محلي")], listen=lambda: "كيف الحال")
    win.listen()
    assert pump(app, lambda: len(win.history) == 2)
    assert router.calls[0][0][0]["content"] == "كيف الحال"


def test_bilingual_reply_speaks_english_and_shows_arabic(app):
    win, _, speaker = make_window(app, [Reply("أهلاً بك.", True, "local", "محلي · m", en="Hello there.")])
    win.entry.setText("مرحبا")
    win.send()
    assert pump(app, lambda: not win._busy)
    shown = win.log.document().toPlainText()
    assert "Hello there." in shown and "الترجمة" in shown and "أهلاً بك." in shown
    assert speaker.spoken == ["Hello there."]  # only the English line is read aloud
    assert win.history[-1] == {"role": "assistant", "content": '{"en": "Hello there.", "ar": "أهلاً بك."}'}


def test_arabic_only_mode_keeps_old_behaviour(app, monkeypatch):
    monkeypatch.setattr(actions, "_launch", lambda argv, **kw: None)
    router, speaker = FakeRouter([]), FakeSpeaker()
    win = JarvisWindow(Settings(bilingual=False), router=router, speaker=speaker)
    win.entry.setText("افتح المفكرة")
    win.send()
    assert speaker.spoken == ["فتحت المفكرة."]
