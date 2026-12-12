from jarvis.config import Settings, load_settings


def test_defaults_match_the_target_hardware():
    s = load_settings({})
    assert s.ollama_model == "qwen2.5:3b"
    assert s.ollama_num_ctx == 4096  # small context: friendly to 4 GB VRAM
    assert s.route == "auto"
    assert s.cloud_enabled is False
    assert s.speak is True


def test_env_overrides_and_original_names_still_work():
    s = load_settings({
        "OLLAMA_URL": "http://10.0.0.5:11434/",
        "OLLAMA_MODEL": " qwen3:4b ",
        "OPENAI_API_KEY": "  sk-abc  ",
        "OPENAI_MODEL": "my-model",
        "OPENAI_BASE_URL": "https://example.test/v1/",
        "JARVIS_SPEAK": "false",
        "JARVIS_ROUTE": "LOCAL",
    })
    assert s.ollama_url == "http://10.0.0.5:11434"  # trailing slash stripped
    assert s.ollama_model == "qwen3:4b"
    assert s.cloud_api_key == "sk-abc" and s.cloud_enabled
    assert s.cloud_base_url == "https://example.test/v1"
    assert s.speak is False
    assert s.route == "local"


def test_invalid_values_fall_back_safely():
    s = load_settings({
        "JARVIS_ROUTE": "banana",
        "OLLAMA_NUM_CTX": "abc",
        "OLLAMA_URL": "localhost:11434",  # missing scheme
        "JARVIS_SPEAK": "maybe",
        "JARVIS_HISTORY_TURNS": "0",
    })
    assert s.route == "auto"
    assert s.ollama_num_ctx == 4096
    assert s.ollama_url == "http://localhost:11434"
    assert s.speak is True
    assert s.history_turns == 6


def test_api_key_is_never_in_repr():
    s = Settings(cloud_api_key="sk-super-secret-999")
    assert "sk-super-secret-999" not in repr(s)
    assert "sk-super-secret-999" not in str(s)


def test_bilingual_defaults_and_overrides():
    s = load_settings({})
    assert s.bilingual is True and s.en_voice == "david"
    s = load_settings({"JARVIS_BILINGUAL": "false", "JARVIS_EN_VOICE": " Zira "})
    assert s.bilingual is False and s.en_voice == "zira"
