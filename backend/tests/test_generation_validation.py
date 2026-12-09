"""Accept the section contracts used by both live prompts and mock responses."""
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints.documents import _generate_safely
from app.utils.doc_utils import sections_to_tiptap
from app.agents.provider import _mock_response
from app.agents.business_spec_agent import SYSTEM_PROMPT as BUSINESS_PROMPT
from app.agents.technical_spec_agent import SYSTEM_PROMPT as TECHNICAL_PROMPT
from app.agents.clarification_agent import SYSTEM_PROMPT as CLARIFICATION_PROMPT


@pytest.mark.parametrize("prompt, title", [
    (BUSINESS_PROMPT, "Business Specification"),
    (TECHNICAL_PROMPT, "Technical Specification"),
])
def test_actual_specification_prompts_route_to_documents(prompt, title):
    result = _mock_response(prompt, "Project requirements")
    assert title in result["title"]
    assert result["sections"]


def test_clarification_prompt_still_returns_questions():
    assert _mock_response(CLARIFICATION_PROMPT, "Requirements")["questions"]


@pytest.mark.asyncio
@pytest.mark.parametrize("heading_key", ["heading", "title"])
async def test_generation_accepts_live_and_mock_headings(heading_key):
    payload = {"sections": [{heading_key: "Executive summary", "content": "Project overview"}]}
    result = await _generate_safely(AsyncMock(return_value=payload), None, AsyncMock())
    document = sections_to_tiptap(result["sections"])
    assert document["content"][0]["content"][0]["text"] == "Executive summary"


@pytest.mark.asyncio
async def test_generation_rejects_malformed_sections():
    with pytest.raises(HTTPException) as exc:
        await _generate_safely(
            AsyncMock(return_value={"sections": [{"heading": "Summary", "content": 123}]}),
            None, AsyncMock(),
        )
    assert exc.value.status_code == 502
