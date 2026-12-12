"""JARVIS entry point:  python main.py"""

import logging
import sys


def main() -> int:
    from jarvis.config import get_settings
    from jarvis.logging_setup import setup_logging

    settings = get_settings()
    log_file = setup_logging(settings.log_level)
    log = logging.getLogger("jarvis")
    log.info("starting JARVIS (log file: %s)", log_file)

    def log_uncaught(exc_type, exc, tb):
        log.critical("uncaught exception", exc_info=(exc_type, exc, tb))

    sys.excepthook = log_uncaught

    try:
        from PySide6.QtWidgets import QApplication
    except ImportError:
        print("PySide6 غير مثبت. شغّل install.bat أولاً.")
        return 1

    from jarvis.ui import JarvisWindow

    app = QApplication(sys.argv)
    window = JarvisWindow(settings)
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
