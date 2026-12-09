from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.config import Settings
from app.agents import provider


@pytest.mark.parametrize("key,url,mock", [
    ("", "", True), ("key", "", False),
    ("", "http://localhost:4000/openai/v1", False),
])
def test_proxy_configuration_selects_live_mode(key, url, mock):
    config = Settings(_env_file=None, OPENAI_API_KEY=key, OPENAI_BASE_URL=url)
    assert config.ai_mock_mode is mock


@pytest.mark.asyncio
@pytest.mark.parametrize("json_mode", [True, False])
async def test_compatible_request_and_fenced_response(monkeypatch, json_mode):
    monkeypatch.setattr(provider.settings, "OPENAI_BASE_URL", "http://localhost:4000/openai/v1")
    monkeypatch.setattr(provider.settings, "OPENAI_JSON_MODE", json_mode)
    create = AsyncMock(return_value=SimpleNamespace(choices=[
        SimpleNamespace(message=SimpleNamespace(content='```json\n{"ok": true}\n```'))
    ]))
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_openai_client", client)
    assert await provider.chat_completion("Return JSON", "Test") == {"ok": True}
    assert ("response_format" in create.call_args.kwargs) is json_mode
