"""Shared test helpers: a tiny local HTTP server that imitates Ollama and an
OpenAI-compatible API, so the real ``requests`` code path is exercised."""

from __future__ import annotations

import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from jarvis.config import Settings


@pytest.fixture(autouse=True)
def _no_proxy(monkeypatch):
    # The sandbox/corporate proxy must not intercept our loopback test traffic.
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    monkeypatch.setenv("no_proxy", "127.0.0.1,localhost")


class FakeServer:
    def __init__(self) -> None:
        self.ollama_mode = "ok"  # ok | missing | empty | slow | error500 | json | jsonfence | enonly
        self.cloud_mode = "ok"  # ok | auth | rate | model404 | badjson
        self.models = ["qwen2.5:3b"]
        self.requests: list[dict] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):  # silence
                pass

            def _send(self, status: int, body) -> None:
                raw = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def do_GET(self):
                if self.path == "/api/tags":
                    self._send(200, {"models": [{"name": n} for n in outer.models]})
                else:
                    self._send(404, {"error": "not found"})

            def do_POST(self):
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length) or b"{}")
                outer.requests.append({"path": self.path, "body": body, "headers": dict(self.headers)})
                if self.path == "/api/chat":
                    mode = outer.ollama_mode
                    if mode == "missing":
                        return self._send(404, {"error": f"model '{body.get('model')}' not found"})
                    if mode == "error500":
                        return self._send(500, {"error": "boom"})
                    if mode == "slow":
                        time.sleep(1.5)
                    content = "" if mode == "empty" else "<think>x</think>مرحبا من المحلي"
                    if mode == "json":
                        content = json.dumps({"en": "Hello there.", "ar": "أهلاً بك."}, ensure_ascii=False)
                    if mode == "jsonfence":
                        content = 'Sure!\n```json\n{"en": "Done.", "ar": "تم."}\n```'
                    if mode == "enonly":
                        content = json.dumps({"en": "Only English."})
                    return self._send(200, {"message": {"role": "assistant", "content": content}, "done": True})
                if self.path == "/v1/chat/completions":
                    mode = outer.cloud_mode
                    if mode == "auth":
                        return self._send(401, {"error": {"message": "bad key"}})
                    if mode == "rate":
                        return self._send(429, {"error": {"message": "slow down"}})
                    if mode == "model404":
                        return self._send(404, {"error": {"code": "model_not_found"}})
                    if mode == "badjson":
                        return self._send(200, b"<html>nope</html>")
                    return self._send(200, {"choices": [{"message": {"content": "مرحبا من السحابة"}}]})
                self._send(404, {"error": "not found"})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def settings(self, **overrides) -> Settings:
        base = {
            "ollama_url": self.url,
            "cloud_base_url": f"{self.url}/v1",
            "cloud_api_key": "sk-test-key-123456",
        }
        base.update(overrides)
        return Settings(**base)

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


@pytest.fixture
def server():
    srv = FakeServer()
    yield srv
    srv.stop()


@pytest.fixture
def closed_port_url() -> str:
    """A loopback URL where nothing is listening (connection refused)."""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    return f"http://127.0.0.1:{port}"
