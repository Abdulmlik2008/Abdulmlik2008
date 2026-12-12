from jarvis.brain import CloudClient, OllamaClient, Reply, Router, is_complex, parse_bilingual

HI = [{"role": "user", "content": "مرحبا"}]
HARD = [{"role": "user", "content": "حلل لي هذا التقرير بالتفصيل"}]


def make(server, **overrides):
    s = server.settings(**overrides)
    return Router(s, OllamaClient(s, read_timeout=0.5), CloudClient(s, read_timeout=0.5))


# ---- routing decisions -------------------------------------------------------
def test_is_complex_heuristic():
    assert not is_complex("السلام عليكم")
    assert is_complex("حلل البيانات")
    assert is_complex("please summarize this")
    assert is_complex("x" * 400)


def test_plan_simple_goes_local_first(server):
    assert make(server).plan(HI) == ["local", "cloud"]


def test_plan_hard_goes_cloud_first(server):
    assert make(server).plan(HARD) == ["cloud", "local"]


def test_plan_without_key_is_local_only(server):
    assert make(server, cloud_api_key="").plan(HARD) == ["local"]


def test_plan_local_mode_never_touches_cloud(server):
    assert make(server, route="local").plan(HARD) == ["local"]


def test_plan_cloud_mode_falls_back_to_local(server):
    assert make(server, route="cloud").plan(HI) == ["cloud", "local"]


# ---- real HTTP round trips ---------------------------------------------------
def test_local_answer_and_request_shape(server):
    reply = make(server).ask(HI)
    assert reply.ok and reply.backend == "local"
    assert reply.text == "مرحبا من المحلي"  # <think> block stripped
    req = server.requests[0]
    assert req["path"] == "/api/chat"
    assert req["body"]["model"] == "qwen2.5:3b"
    assert req["body"]["stream"] is False
    assert req["body"]["options"]["num_ctx"] == 4096
    assert req["body"]["messages"][0]["role"] == "system"


def test_cloud_answer_sends_key_only_in_auth_header(server):
    reply = make(server).ask(HARD)
    assert reply.ok and reply.backend == "cloud"
    req = next(r for r in server.requests if r["path"] == "/v1/chat/completions")
    assert req["headers"]["Authorization"] == "Bearer sk-test-key-123456"
    assert "sk-test-key-123456" not in str(req["body"])


def test_local_down_falls_back_to_cloud(server, closed_port_url):
    s = server.settings(ollama_url=closed_port_url)
    router = Router(s, OllamaClient(s, read_timeout=0.5), CloudClient(s, read_timeout=0.5))
    reply = router.ask(HI)
    assert reply.ok and reply.backend == "cloud"


def test_cloud_down_falls_back_to_local(server):
    server.cloud_mode = "auth"
    reply = make(server).ask(HARD)
    assert reply.ok and reply.backend == "local"


def test_local_mode_with_ollama_down_does_not_leak_to_cloud(server, closed_port_url):
    s = server.settings(ollama_url=closed_port_url, route="local")
    router = Router(s, OllamaClient(s, read_timeout=0.5), CloudClient(s, read_timeout=0.5))
    reply = router.ask(HI)
    assert not reply.ok
    assert not any(r["path"] == "/v1/chat/completions" for r in server.requests)
    assert "Ollama مش شغّال" in reply.text


def test_model_missing_message_names_the_pull_command(server):
    server.ollama_mode = "missing"
    reply = make(server, cloud_api_key="").ask(HI)
    assert not reply.ok and "ollama pull qwen2.5:3b" in reply.text


def test_timeout_is_reported(server):
    server.ollama_mode = "slow"
    reply = make(server, cloud_api_key="").ask(HI)
    assert not reply.ok and "تأخر" in reply.text


def test_empty_and_server_errors_do_not_crash(server):
    for mode in ("empty", "error500"):
        server.ollama_mode = mode
        reply = make(server, cloud_api_key="").ask(HI)
        assert not reply.ok and reply.backend == "none"


def test_cloud_error_kinds_have_friendly_messages(server):
    for mode, expected in (("auth", "مفتاح API"), ("rate", "حد الاستخدام"),
                           ("model404", "OPENAI_MODEL"), ("badjson", "خطأ في السحابة")):
        server.cloud_mode = mode
        server.ollama_mode = "error500"
        reply = make(server, route="cloud").ask(HI)
        assert not reply.ok and expected in reply.text, (mode, reply.text)


def test_failure_detail_never_contains_the_api_key(server):
    server.cloud_mode = "auth"
    server.ollama_mode = "error500"
    reply = make(server).ask(HARD)
    assert "sk-test-key-123456" not in reply.text + reply.detail


def test_history_window_drops_leading_assistant_turns(server):
    history = [{"role": "assistant", "content": "old"}] + [
        {"role": "user" if i % 2 == 0 else "assistant", "content": f"m{i}"} for i in range(30)
    ]
    router = make(server, history_turns=2)
    router.ask(history, route="local")
    sent = server.requests[-1]["body"]["messages"]
    assert sent[0]["role"] == "system"
    assert sent[1]["role"] == "user"
    assert len(sent) <= 1 + 4


# ---- health ------------------------------------------------------------------
def test_health_reports_installed_model(server):
    h = make(server).health()
    assert h["local"]["reachable"] and h["local"]["model_installed"]
    assert h["cloud"]["configured"] is True


def test_health_model_not_installed(server):
    server.models = ["llama3:8b"]
    h = make(server).health()
    assert h["local"]["reachable"] and not h["local"]["model_installed"]


def test_health_unreachable(server, closed_port_url):
    s = server.settings(ollama_url=closed_port_url)
    h = Router(s).health()
    assert h["local"]["reachable"] is False


# ---- bilingual mode (English voice + Arabic translation) ------------------------
def test_parse_bilingual_variants():
    assert parse_bilingual('{"en": "Hi.", "ar": "أهلاً."}') == ("أهلاً.", "Hi.")
    assert parse_bilingual('```json\n{"en": "Hi.", "ar": "أهلاً."}\n```') == ("أهلاً.", "Hi.")
    assert parse_bilingual('Sure: {"en": "Hi.", "ar": "أهلاً."} done') == ("أهلاً.", "Hi.")
    assert parse_bilingual('{"en": "Only English."}') == ("Only English.", "Only English.")
    assert parse_bilingual("مرحبا بك") == ("مرحبا بك", "")  # not JSON: never lose the answer
    assert parse_bilingual('{"foo": 1}') == ('{"foo": 1}', "")
    assert parse_bilingual("[1, 2]") == ("[1, 2]", "")


def test_bilingual_reply_splits_english_and_arabic(server):
    server.ollama_mode = "json"
    reply = make(server).ask(HI)
    assert reply.ok and reply.en == "Hello there." and reply.text == "أهلاً بك."
    body = server.requests[0]["body"]
    assert body["format"] == "json"  # Ollama is forced to return valid JSON
    assert '"en"' in body["messages"][0]["content"]
    assert reply.history_content == '{"en": "Hello there.", "ar": "أهلاً بك."}'


def test_bilingual_handles_code_fences_and_missing_arabic(server):
    server.ollama_mode = "jsonfence"
    assert make(server).ask(HI).en == "Done."
    server.ollama_mode = "enonly"
    reply = make(server).ask(HI)
    assert reply.en == "Only English." and reply.text == "Only English."


def test_bilingual_plain_answer_is_kept_not_lost(server):
    reply = make(server).ask(HI)  # fake server answers plain Arabic text
    assert reply.ok and reply.en == "" and reply.text == "مرحبا من المحلي"
    assert reply.history_content == "مرحبا من المحلي"


def test_bilingual_off_uses_old_prompt_and_no_json_format(server):
    reply = make(server, bilingual=False).ask(HI)
    body = server.requests[0]["body"]
    assert "format" not in body and "Reply in clear Arabic" in body["messages"][0]["content"]
    assert reply.en == "" and reply.text == "مرحبا من المحلي"


def test_cloud_gets_bilingual_prompt_without_response_format(server):
    make(server).ask(HARD)
    req = next(r for r in server.requests if r["path"] == "/v1/chat/completions")
    assert "response_format" not in req["body"] and '"en"' in req["body"]["messages"][0]["content"]


def test_reply_default_en_keeps_positional_construction():
    r = Reply("x", True, "local", "l")
    assert r.en == "" and r.history_content == "x"
