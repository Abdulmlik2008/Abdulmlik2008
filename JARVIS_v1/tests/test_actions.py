from datetime import datetime

from jarvis import actions


def test_open_allowed_app_uses_no_shell(monkeypatch):
    calls = []
    monkeypatch.setattr(actions, "_launch", lambda argv, **kw: calls.append((argv, kw)))
    result = actions.open_app("المفكرة")
    assert result.ok
    assert calls == [(["notepad.exe"], {"shell": False})]


def test_unknown_app_is_blocked(monkeypatch):
    calls = []
    monkeypatch.setattr(actions, "_launch", lambda *a, **k: calls.append(a))
    for name in ("cmd.exe", "powershell", "rm -rf /", "../../evil.exe", ""):
        result = actions.open_app(name)
        assert not result.ok
    assert calls == []


def test_launch_failure_is_reported_not_raised(monkeypatch):
    def boom(*a, **k):
        raise FileNotFoundError("notepad.exe")

    monkeypatch.setattr(actions, "_launch", boom)
    result = actions.open_app("notepad")
    assert not result.ok and "تعذر" in result.message


class FakeImage:
    def __init__(self):
        self.saved = None

    def save(self, path):
        self.saved = path
        path.write_bytes(b"png")


def test_screenshot_declined_takes_nothing(tmp_path):
    grabbed = []
    result = actions.screenshot(lambda msg: False, grabber=lambda: grabbed.append(1), folder=tmp_path)
    assert not result.ok and grabbed == []
    assert list(tmp_path.iterdir()) == []


def test_screenshot_confirmed_saves_file(tmp_path):
    image = FakeImage()
    result = actions.screenshot(lambda msg: True, grabber=lambda: image, folder=tmp_path / "shots",
                                now=datetime(2026, 1, 2, 3, 4, 5))
    assert result.ok
    assert (tmp_path / "shots" / "screen_20260102_030405.png").exists()


def test_screenshot_failure_is_reported(tmp_path):
    def broken():
        raise OSError("no display")

    result = actions.screenshot(lambda msg: True, grabber=broken, folder=tmp_path)
    assert not result.ok and "تعذر" in result.message


def test_confirm_is_mandatory():
    import inspect

    sig = inspect.signature(actions.screenshot)
    assert sig.parameters["confirm"].default is inspect.Parameter.empty
