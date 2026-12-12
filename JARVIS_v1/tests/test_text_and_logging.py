import logging

from jarvis.logging_setup import redact, setup_logging
from jarvis.textutil import has_arabic, is_rtl, normalize_ar


def test_normalize_ar():
    assert normalize_ar("  أَفْتَحْ   المفكّرة! ") == "افتح المفكره"
    assert normalize_ar("Open NOTEPAD?") == "open notepad"
    assert normalize_ar("لقطة") == "لقطه"


def test_direction_helpers():
    assert is_rtl("مرحبا hello") and not is_rtl("hello مرحبا")
    assert not is_rtl("") and not is_rtl("123")
    assert has_arabic("abc م") and not has_arabic("abc")


def test_redaction():
    assert "sk-abcdef123456" not in redact("key is sk-abcdef123456 ok")
    assert "abcdefghijkl" not in redact("Authorization: Bearer abcdefghijkl")
    assert "hunter22" not in redact("password=hunter22")
    assert redact("normal message") == "normal message"


def test_log_file_never_contains_secrets(tmp_path):
    path = setup_logging("INFO", tmp_path)
    logging.getLogger("jarvis.test").info("calling with sk-SECRETSECRET99 and api_key=topsecret1")
    for handler in logging.getLogger().handlers:
        handler.flush()
    text = path.read_text(encoding="utf-8")
    assert "sk-SECRETSECRET99" not in text and "topsecret1" not in text
    assert "calling with" in text
    # idempotent: calling again must not duplicate handlers
    setup_logging("INFO", tmp_path)
    jarvis_handlers = [h for h in logging.getLogger().handlers if getattr(h, "_jarvis", False)]
    assert len(jarvis_handlers) == 2
