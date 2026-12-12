"""The "brain": talks to local Ollama and to any OpenAI-compatible cloud API,
and decides which one to use for each message.

Design rules
------------
* Local-first for simple chat; cloud for long / complex requests (when a key
  is configured); automatic fallback to the other backend on failure.
* ``route="local"`` never sends anything to the cloud.
* A failed answer is returned as ``Reply(ok=False)`` and must NOT be stored in
  the conversation history (the original starter polluted history with errors).
* Secrets are only sent in the Authorization header and never logged.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from typing import Any

import requests

from .config import BILINGUAL_PROMPT, SYSTEM_PROMPT, Settings

log = logging.getLogger("jarvis.brain")

Message = dict[str, str]

_THINK = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)

# Words that hint a request is hard enough to prefer the (stronger) cloud model.
_COMPLEX_HINTS = (
    "حلل", "تحليل", "اشرح بالتفصيل", "بالتفصيل", "لخص", "ترجم", "قارن", "خطة",
    "برمج", "اكتب كود", "كود", "بحث", "تقرير", "فاتورة", "excel", "اكسل",
    "analy", "explain", "summar", "translate", "compare", "write code", "plan",
    "essay", "report",
)
_LONG_MESSAGE = 280


class BackendError(Exception):
    """A backend failed. ``kind`` is machine-readable; ``detail`` is for logs."""

    def __init__(self, kind: str, detail: str = "") -> None:
        super().__init__(f"{kind}: {detail}" if detail else kind)
        self.kind = kind
        self.detail = detail


@dataclass(frozen=True)
class Reply:
    text: str
    ok: bool
    backend: str  # "local" | "cloud" | "none"
    label: str  # short label shown in the UI
    detail: str = ""  # technical detail (logs only)
    en: str = ""  # English line (read aloud) in bilingual mode; ``text`` is then the Arabic one

    @property
    def history_content(self) -> str:
        """What to store in the conversation history (keeps the JSON shape the model must follow)."""
        if self.en:
            return json.dumps({"en": self.en, "ar": self.text}, ensure_ascii=False)
        return self.text


# ----------------------------------------------------------------- helpers


def is_complex(text: str) -> bool:
    """Heuristic used by ``auto`` routing. A starting point to tune, not gospel."""
    lowered = text.lower()
    return (
        len(text) > _LONG_MESSAGE
        or text.count("\n") >= 3
        or any(hint in lowered for hint in _COMPLEX_HINTS)
    )


def _clean(text: str) -> str:
    return _THINK.sub("", text).strip()


def parse_bilingual(raw: str) -> tuple[str, str]:
    """Split a model answer into ``(arabic, english)``.

    Accepts ``{"en": ..., "ar": ...}`` (also inside a code fence or surrounded by
    chatter). Anything else is returned untouched as ``(raw, "")`` so a model that
    ignores the format never loses its answer.
    """
    raw = raw.strip()
    candidates = [raw]
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    if match:
        candidates.append(match.group(0))
    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except ValueError:
            continue
        if isinstance(data, dict):
            en = str(data.get("en") or "").strip()
            ar = str(data.get("ar") or "").strip()
            if en or ar:
                return ar or en, en
    return raw, ""


def _status_to_kind(status: int) -> str:
    if status in (401, 403):
        return "auth"
    if status == 404:
        return "model_missing"
    if status == 429:
        return "rate_limit"
    return "http"


def _send(session: requests.Session, method: str, url: str, *, timeout: tuple[float, float],
          **kwargs: Any) -> requests.Response:
    try:
        response = session.request(method, url, timeout=timeout, **kwargs)
    except requests.exceptions.ConnectionError as exc:  # includes ConnectTimeout
        raise BackendError("unreachable", type(exc).__name__) from exc
    except requests.exceptions.Timeout as exc:
        raise BackendError("timeout", type(exc).__name__) from exc
    except requests.exceptions.RequestException as exc:
        raise BackendError("http", f"{type(exc).__name__}: {exc}") from exc
    if response.status_code >= 400:
        raise BackendError(_status_to_kind(response.status_code),
                           f"HTTP {response.status_code}: {response.text[:300]}")
    return response


def _json(response: requests.Response) -> Any:
    try:
        return response.json()
    except ValueError as exc:
        raise BackendError("bad_response", "body is not JSON") from exc


# ----------------------------------------------------------------- backends


class OllamaClient:
    name = "local"
    supports_json = True  # Ollama can force valid JSON output ("format": "json")

    def __init__(self, settings: Settings, session: requests.Session | None = None,
                 read_timeout: float = 180.0) -> None:
        self.s = settings
        self.session = session or requests.Session()
        if session is None:
            # Local traffic must never go through a system/corporate proxy.
            self.session.trust_env = False
        self.read_timeout = read_timeout

    @property
    def label(self) -> str:
        return f"محلي · {self.s.ollama_model}"

    def chat(self, messages: list[Message], *, json_mode: bool = False) -> str:
        payload: dict[str, Any] = {
            "model": self.s.ollama_model,
            "messages": messages,
            "stream": False,
            "keep_alive": self.s.ollama_keep_alive,
            "options": {"num_ctx": self.s.ollama_num_ctx},
        }
        if json_mode:
            payload["format"] = "json"
        data = _json(_send(self.session, "POST", f"{self.s.ollama_url}/api/chat",
                           json=payload, timeout=(3, self.read_timeout)))
        try:
            text = _clean(data["message"]["content"])
        except (KeyError, TypeError) as exc:
            raise BackendError("bad_response", "missing message.content") from exc
        if not text:
            raise BackendError("bad_response", "empty answer")
        return text

    def health(self) -> dict[str, Any]:
        """Is Ollama up, and is the configured model installed? (network call)"""
        try:
            data = _json(_send(self.session, "GET", f"{self.s.ollama_url}/api/tags",
                               timeout=(2, 5)))
        except BackendError as exc:
            return {"reachable": False, "model_installed": False, "models": [], "error": exc.kind}
        names = [m.get("name", "") for m in data.get("models", []) if isinstance(m, dict)]
        wanted = self.s.ollama_model
        installed = wanted in names or (":" not in wanted and f"{wanted}:latest" in names)
        return {"reachable": True, "model_installed": installed, "models": names}


class CloudClient:
    """Any OpenAI-compatible ``/chat/completions`` endpoint (plain HTTPS, no SDK)."""

    name = "cloud"

    def __init__(self, settings: Settings, session: requests.Session | None = None,
                 read_timeout: float = 60.0) -> None:
        self.s = settings
        self.session = session or requests.Session()  # honours the user's proxy settings
        self.read_timeout = read_timeout

    @property
    def label(self) -> str:
        return f"سحابي · {self.s.cloud_model}"

    def chat(self, messages: list[Message]) -> str:
        if not self.s.cloud_enabled:
            raise BackendError("not_configured", "no API key")
        data = _json(_send(
            self.session, "POST", f"{self.s.cloud_base_url}/chat/completions",
            json={"model": self.s.cloud_model, "messages": messages},
            headers={"Authorization": f"Bearer {self.s.cloud_api_key}"},
            timeout=(3, self.read_timeout),
        ))
        try:
            text = _clean(data["choices"][0]["message"]["content"] or "")
        except (KeyError, IndexError, TypeError) as exc:
            raise BackendError("bad_response", "missing choices[0].message.content") from exc
        if not text:
            raise BackendError("bad_response", "empty answer")
        return text


# ----------------------------------------------------------------- router


class Router:
    def __init__(self, settings: Settings, local: OllamaClient | None = None,
                 cloud: CloudClient | None = None) -> None:
        self.settings = settings
        self.local = local or OllamaClient(settings)
        self.cloud = cloud or CloudClient(settings)

    # -- planning ---------------------------------------------------------
    def plan(self, messages: list[Message], route: str | None = None) -> list[str]:
        """Order in which backends are tried for this request."""
        route = route or self.settings.route
        cloud_ok = self.settings.cloud_enabled
        if route == "local" or not cloud_ok:
            return ["local"]  # local-only mode, or cloud not configured
        if route == "cloud":
            return ["cloud", "local"]  # fall back to local if offline
        last_user = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
        return ["cloud", "local"] if is_complex(last_user) else ["local", "cloud"]

    def _build(self, messages: list[Message]) -> list[Message]:
        window = messages[-self.settings.history_turns * 2:]
        while window and window[0]["role"] != "user":
            window = window[1:]
        prompt = BILINGUAL_PROMPT if self.settings.bilingual else SYSTEM_PROMPT
        return [{"role": "system", "content": prompt}, *window]

    # -- asking -----------------------------------------------------------
    def ask(self, messages: list[Message], route: str | None = None) -> Reply:
        payload = self._build(messages)
        failures: list[tuple[str, BackendError]] = []
        for name in self.plan(messages, route):
            client = self.local if name == "local" else self.cloud
            try:
                if self.settings.bilingual and getattr(client, "supports_json", False):
                    text = client.chat(payload, json_mode=True)
                else:
                    text = client.chat(payload)
            except BackendError as exc:
                log.warning("%s backend failed: %s", name, exc)
                failures.append((name, exc))
                continue
            log.info("answered by %s backend", name)
            if self.settings.bilingual:
                arabic, english = parse_bilingual(text)
                return Reply(text=arabic, ok=True, backend=name, label=client.label, en=english)
            return Reply(text=text, ok=True, backend=name, label=client.label)

        friendly = [self._explain(name, exc) for name, exc in failures]
        unique = list(dict.fromkeys(friendly))
        return Reply(
            text="تعذر الرد.\n" + "\n".join(unique),
            ok=False, backend="none", label="غير متصل",
            detail="; ".join(f"{n}: {e}" for n, e in failures),
        )

    def _explain(self, backend: str, exc: BackendError) -> str:
        model = self.settings.ollama_model if backend == "local" else self.settings.cloud_model
        if backend == "local":
            return {
                "unreachable": "Ollama مش شغّال. افتح تطبيق Ollama (أو نفّذ: ollama serve) وجرّب مرة ثانية.",
                "model_missing": f"النموذج {model} مش منزّل. نفّذ في PowerShell: ollama pull {model}",
                "timeout": "Ollama تأخر برشا في الرد. يمكن النموذج يتحمّل لأول مرة، جرّب بعد شوية.",
            }.get(exc.kind, "صار خطأ في Ollama. التفاصيل في ملف السجل.")
        return {
            "unreachable": "ما نقدرش نوصل للسحابة. راجع الإنترنت.",
            "timeout": "السحابة تأخرت في الرد. جرّب مرة ثانية.",
            "auth": "مفتاح API مش صحيح أو منتهي. راجع OPENAI_API_KEY في ملف .env.",
            "model_missing": f"النموذج السحابي {model} مش متاح. غيّر OPENAI_MODEL (أو OPENAI_BASE_URL) في .env.",
            "rate_limit": "تجاوزت حد الاستخدام أو الرصيد خلص في حساب السحابة.",
            "not_configured": "السحابة مش مفعّلة (ما فيش OPENAI_API_KEY).",
        }.get(exc.kind, "صار خطأ في السحابة. التفاصيل في ملف السجل.")

    def health(self) -> dict[str, Any]:
        """Snapshot for the status bar. Makes a (fast) network call — not for the UI thread."""
        return {
            "local": self.local.health(),
            "cloud": {"configured": self.settings.cloud_enabled, "model": self.settings.cloud_model},
        }
