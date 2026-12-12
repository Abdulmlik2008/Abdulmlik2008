from jarvis import doctor


def test_check_ollama_ok(server):
    lines = doctor.check_ollama(server.settings())
    assert lines[0][0] == doctor.OK


def test_check_ollama_model_missing(server):
    server.models = ["other:1b"]
    mark, text = doctor.check_ollama(server.settings())[0]
    assert mark == doctor.BAD and "ollama pull qwen2.5:3b" in text


def test_check_ollama_down(server, closed_port_url):
    mark, _ = doctor.check_ollama(server.settings(ollama_url=closed_port_url))[0]
    assert mark == doctor.BAD


def test_check_cloud_never_prints_the_key(server):
    text = " ".join(t for _, t in doctor.check_cloud(server.settings()))
    assert "sk-test-key-123456" not in text


def test_run_returns_failure_code_on_bad_check(capsys):
    assert doctor.run([("x", lambda: [(doctor.BAD, "broken")])]) == 1
    assert doctor.run([("x", lambda: [(doctor.WARN, "meh")])]) == 0
    assert doctor.run([("x", lambda: 1 / 0)]) == 1  # a crashing check is reported, not raised
    capsys.readouterr()
