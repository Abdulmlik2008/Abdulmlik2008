"""Main window (PySide6).

Background work runs in plain daemon threads that report back through Qt
signals. (QThreads would crash the app if the window is closed while a request
is still waiting on the network.)
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from typing import Any

from PySide6.QtCore import QObject, Qt, Signal
from PySide6.QtGui import QColor, QFont, QTextBlockFormat, QTextCharFormat, QTextCursor
from PySide6.QtWidgets import (
    QComboBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

from . import actions
from .brain import Reply, Router
from .commands import Command, parse_command
from .config import Settings, get_settings
from .textutil import is_rtl
from .voice import Speaker, VoiceError, listen_once

log = logging.getLogger("jarvis.ui")

STYLE = """
QWidget { background:#07111f; color:#d9f4ff; font-family:"Segoe UI","Tahoma",sans-serif; font-size:14px; }
QLabel#title { color:#55d9ff; font-size:28px; font-weight:bold; }
QLabel#status { color:#9fe8ff; }
QTextEdit, QLineEdit, QComboBox { background:#0d1d30; border:1px solid #174666;
  border-radius:8px; padding:9px; color:#fff; }
QPushButton { background:#103653; border:1px solid #247da5; border-radius:8px; padding:9px; color:#fff; }
QPushButton:hover { background:#16506f; }
QPushButton:disabled { color:#6b8796; border-color:#143a52; }
QPushButton#stop { background:#5a1420; border-color:#c0392b; font-weight:bold; }
"""

COLORS = {"user": "#9fe8ff", "jarvis": "#55d9ff", "system": "#f5c26b", "error": "#ff7b7b"}


class Bridge(QObject):
    """Carries results from background threads to the UI thread."""

    reply = Signal(int, object)  # token, Reply
    health = Signal(object)
    heard = Signal(str)
    listen_failed = Signal(str)
    notice = Signal(str)


def _default_confirm(parent: QWidget) -> Callable[[str], bool]:
    def confirm(message: str) -> bool:
        answer = QMessageBox.question(
            parent, "تأكيد", message,
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        return answer == QMessageBox.StandardButton.Yes

    return confirm


class JarvisWindow(QMainWindow):
    def __init__(self, settings: Settings | None = None, router: Router | None = None,
                 speaker: Speaker | None = None, listen: Callable[[], str] | None = None,
                 confirm: Callable[[str], bool] | None = None) -> None:
        super().__init__()
        self.settings = settings or get_settings()
        self.router = router or Router(self.settings)
        self._listen = listen or (lambda: listen_once(self.settings.stt_language))
        self._confirm = confirm or _default_confirm(self)
        self.history: list[dict[str, str]] = []
        self._token = 0  # bumped by STOP so late answers are ignored
        self._busy = False

        self.bridge = Bridge()
        self.bridge.reply.connect(self._on_reply)
        self.bridge.health.connect(self._on_health)
        self.bridge.heard.connect(self._on_heard)
        self.bridge.listen_failed.connect(self._on_listen_failed)
        self.bridge.notice.connect(lambda msg: self.add_message("JARVIS", msg, "system"))

        if speaker is not None:
            self.speaker: Speaker | None = speaker
        elif self.settings.speak:
            self.speaker = Speaker(on_warning=self.bridge.notice.emit, en_voice=self.settings.en_voice)
        else:
            self.speaker = None

        self.setWindowTitle("JARVIS · Personal AI")
        self.resize(920, 680)
        self.setLayoutDirection(Qt.LayoutDirection.RightToLeft)
        self.setStyleSheet(STYLE)
        self._build()
        self.add_message("JARVIS", "أهلاً! أنا جارفس. اكتبلي أو اضغط استمع.", "jarvis")
        self.refresh_health()

    # ------------------------------------------------------------- layout
    def _build(self) -> None:
        root = QWidget()
        layout = QVBoxLayout(root)

        top = QHBoxLayout()
        title = QLabel("J.A.R.V.I.S")
        title.setObjectName("title")
        title.setLayoutDirection(Qt.LayoutDirection.LeftToRight)
        self.status = QLabel("جاهز")
        self.status.setObjectName("status")
        self.stop_btn = QPushButton("⏹ إيقاف")
        self.stop_btn.setObjectName("stop")
        self.stop_btn.clicked.connect(self.stop)
        top.addWidget(title)
        top.addStretch()
        top.addWidget(self.status)
        top.addWidget(self.stop_btn)
        layout.addLayout(top)

        info = QHBoxLayout()
        self.local_lbl = QLabel("محلي: ...")
        self.cloud_lbl = QLabel("سحابي: ...")
        self.route_box = QComboBox()
        for text, value in (("توجيه: تلقائي", "auto"), ("محلي فقط", "local"), ("سحابي أولاً", "cloud")):
            self.route_box.addItem(text, value)
        self.route_box.setCurrentIndex(max(0, self.route_box.findData(self.settings.route)))
        if not self.settings.cloud_enabled:
            self.route_box.model().item(2).setEnabled(False)  # needs an API key
        info.addWidget(self.local_lbl)
        info.addWidget(self.cloud_lbl)
        info.addStretch()
        info.addWidget(self.route_box)
        layout.addLayout(info)

        self.log = QTextEdit()
        self.log.setReadOnly(True)
        layout.addWidget(self.log, 1)

        row = QHBoxLayout()
        self.entry = QLineEdit()
        self.entry.setPlaceholderText("اكتب أمرك هنا...")
        self.entry.returnPressed.connect(self.send)
        self.send_btn = QPushButton("إرسال")
        self.send_btn.clicked.connect(self.send)
        self.listen_btn = QPushButton("🎙 استمع")
        self.listen_btn.clicked.connect(self.listen)
        row.addWidget(self.entry, 1)
        row.addWidget(self.send_btn)
        row.addWidget(self.listen_btn)
        layout.addLayout(row)

        quick = QHBoxLayout()
        for label, command in (("افتح المفكرة", Command("open_app", "notepad")),
                               ("افتح الحاسبة", Command("open_app", "calculator")),
                               ("افتح الملفات", Command("open_app", "explorer")),
                               ("لقطة شاشة", Command("screenshot"))):
            button = QPushButton(label)
            button.clicked.connect(lambda _=False, c=command: self.run_command(c))
            quick.addWidget(button)
        layout.addLayout(quick)
        self.setCentralWidget(root)

    # ----------------------------------------------------------- rendering
    def add_message(self, who: str, text: str, kind: str = "jarvis") -> None:
        """Append one message block. Direction is set explicitly per block:
        QTextEdit.append() would inherit the previous block's direction, and HTML
        ``dir``/``align`` attributes are ignored for appended blocks."""
        rtl = is_rtl(text)
        cursor = self.log.textCursor()
        cursor.movePosition(QTextCursor.MoveOperation.End)
        block = QTextBlockFormat()
        block.setLayoutDirection(Qt.LayoutDirection.RightToLeft if rtl else Qt.LayoutDirection.LeftToRight)
        side = Qt.AlignmentFlag.AlignRight if rtl else Qt.AlignmentFlag.AlignLeft
        block.setAlignment(side | Qt.AlignmentFlag.AlignAbsolute)
        block.setBottomMargin(10)
        if self.log.document().isEmpty():
            cursor.setBlockFormat(block)
        else:
            cursor.insertBlock(block)
        name_format = QTextCharFormat()
        name_format.setFontWeight(QFont.Weight.Bold)
        name_format.setForeground(QColor(COLORS.get(kind, COLORS["jarvis"])))
        cursor.insertText(who, name_format)
        # U+2028 = line break *inside* the block (a plain "\n" would start a new block).
        body = text.replace("\r\n", "\n").replace("\n", "\u2028")
        cursor.insertText("\u2028" + body, QTextCharFormat())
        self.log.setTextCursor(cursor)
        self.log.ensureCursorVisible()

    def _say(self, text: str) -> None:
        if self.speaker is not None:
            self.speaker.speak(text)

    def _set_busy(self, busy: bool, status: str) -> None:
        self._busy = busy
        self.entry.setDisabled(busy)
        self.send_btn.setDisabled(busy)
        self.status.setText(status)

    # ------------------------------------------------------------ commands
    def run_command(self, command: Command) -> None:
        is_shot = command.kind == "screenshot"
        result = actions.screenshot(self._confirm) if is_shot else actions.open_app(command.arg)
        kind = "jarvis" if result.ok else "error"
        if result.message_en and self.settings.bilingual:
            self.add_message("JARVIS", result.message_en, kind)  # English line (spoken)
            self.add_message("الترجمة", result.message, kind)  # Arabic translation
            self._say(result.message_en)
        else:
            self.add_message("JARVIS", result.message, kind)
            self._say(result.message)

    # ---------------------------------------------------------------- chat
    def send(self) -> None:
        text = self.entry.text().strip()
        if not text or self._busy:
            return
        self.entry.clear()
        self.add_message("أنت", text, "user")

        command = parse_command(text)
        if command is not None:
            self.run_command(command)
            return

        self.history.append({"role": "user", "content": text})
        self._set_busy(True, "يفكر...")
        token = self._token
        messages = list(self.history)
        route = self.route_box.currentData()
        threading.Thread(target=self._ask_worker, args=(token, messages, route),
                         name="jarvis-ask", daemon=True).start()

    def _ask_worker(self, token: int, messages: list[dict[str, str]], route: str) -> None:
        try:
            reply = self.router.ask(messages, route)
        except Exception as exc:  # noqa: BLE001 - never leave the UI stuck on "thinking"
            log.exception("unexpected error while asking the model")
            reply = Reply("صار خطأ غير متوقع. التفاصيل في ملف السجل.", False, "none", "خطأ", repr(exc))
        self.bridge.reply.emit(token, reply)

    def _on_reply(self, token: int, reply: Reply) -> None:
        if token != self._token:  # user pressed STOP meanwhile
            return
        self._set_busy(False, "جاهز")
        if reply.ok:
            self.history.append({"role": "assistant", "content": reply.history_content})
            if reply.en:
                self.add_message(f"JARVIS · {reply.label}", reply.en, "jarvis")  # English line (spoken)
                if reply.text != reply.en:
                    self.add_message("الترجمة", reply.text, "jarvis")  # Arabic translation
                self._say(reply.en)
            else:
                self.add_message(f"JARVIS · {reply.label}", reply.text, "jarvis")
                self._say(reply.text)
        else:
            if self.history and self.history[-1]["role"] == "user":
                self.history.pop()  # keep errors (and the unanswered turn) out of the context
            self.add_message("JARVIS · " + reply.label, reply.text, "error")

    def stop(self) -> None:
        """Emergency stop: silence the voice and discard any pending answer."""
        self._token += 1
        if self.speaker is not None:
            self.speaker.stop()
        if self._busy:
            if self.history and self.history[-1]["role"] == "user":
                self.history.pop()
            self.add_message("JARVIS", "تم الإيقاف.", "system")
        self._set_busy(False, "جاهز")
        self.listen_btn.setDisabled(False)
        log.info("STOP pressed")

    # --------------------------------------------------------------- voice
    def listen(self) -> None:
        self.listen_btn.setDisabled(True)
        self.status.setText("نسمع فيك...")
        threading.Thread(target=self._listen_worker, name="jarvis-listen", daemon=True).start()

    def _listen_worker(self) -> None:
        try:
            self.bridge.heard.emit(self._listen())
        except VoiceError as exc:
            self.bridge.listen_failed.emit(exc.message)
        except Exception as exc:  # noqa: BLE001
            log.exception("listening failed")
            self.bridge.listen_failed.emit(f"مشكلة غير متوقعة في الصوت: {exc}")

    def _on_heard(self, text: str) -> None:
        self.listen_btn.setDisabled(False)
        self.status.setText("جاهز")
        self.entry.setText(text)
        self.send()

    def _on_listen_failed(self, message: str) -> None:
        self.listen_btn.setDisabled(False)
        self.status.setText("جاهز")
        self.add_message("JARVIS", message, "error")

    # -------------------------------------------------------------- status
    def refresh_health(self) -> None:
        threading.Thread(target=lambda: self.bridge.health.emit(self._safe_health()),
                         name="jarvis-health", daemon=True).start()

    def _safe_health(self) -> dict[str, Any]:
        try:
            return self.router.health()
        except Exception:  # noqa: BLE001
            log.exception("health check failed")
            return {"local": {"reachable": False, "model_installed": False}, "cloud": {"configured": False}}

    def _on_health(self, info: dict[str, Any]) -> None:
        local, cloud = info["local"], info["cloud"]
        model = self.settings.ollama_model
        if not local["reachable"]:
            self.local_lbl.setText("محلي: ✖ Ollama مش شغّال")
        elif not local["model_installed"]:
            self.local_lbl.setText(f"محلي: ⚠ النموذج {model} مش منزّل")
            self.add_message("JARVIS", f"النموذج {model} مش منزّل. نفّذ: ollama pull {model}", "system")
        else:
            self.local_lbl.setText(f"محلي: ✔ {model}")
        self.cloud_lbl.setText(f"سحابي: ✔ {cloud['model']}" if cloud["configured"] else "سحابي: غير مفعّل")

    # --------------------------------------------------------------- close
    def closeEvent(self, event: Any) -> None:  # noqa: N802 (Qt naming)
        if self.speaker is not None:
            self.speaker.shutdown()
        super().closeEvent(event)
