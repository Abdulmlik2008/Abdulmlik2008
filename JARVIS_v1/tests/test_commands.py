import pytest

from jarvis.commands import Command, parse_command


@pytest.mark.parametrize("text, app", [
    ("افتح المفكرة", "notepad"),            # REGRESSION: the starter's regex never matched this
    ("شغل الحاسبة", "calculator"),
    ("افتح notepad", "notepad"),
    ("Open Calculator", "calculator"),
    ("يا جارفس افتح الملفات", "explorer"),
    ("افتحلي المفكره", "notepad"),          # no space, ة typed as ه
    ("افتح لي الرسام!", "paint"),
    ("  افتح   المفكّرة  ", "notepad"),     # extra spaces + diacritics
    ("افتح برنامج المفكرة", "notepad"),
])
def test_open_app_commands(text, app):
    cmd = parse_command(text)
    assert cmd is not None and cmd.kind == "open_app"
    from jarvis.actions import find_app
    assert find_app(cmd.arg).key == app


@pytest.mark.parametrize("text", [
    "لقطة شاشة", "خذ لقطة شاشة", "لقطة للشاشة", "صورة الشاشة", "سكرين شوت",
    "take a screenshot", "screenshot", "يا جارفس لقطة شاشة", "التقط لي لقطة الشاشة",
])
def test_screenshot_commands(text):
    assert parse_command(text) == Command("screenshot")


@pytest.mark.parametrize("text", [
    "اشرح لي كيف آخذ لقطة شاشة",     # a question -> AI, not an action
    "افتح لي نكتة",                   # not an allow-listed app -> AI
    "افتح واتساب",
    "شغل الحاسبة وبعدها احذف الملفات",  # extra instructions must not slip through
    "ما هي المفكرة؟",
    "مرحبا",
    "",
])
def test_non_commands_go_to_the_ai(text):
    assert parse_command(text) is None
