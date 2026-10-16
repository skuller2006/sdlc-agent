"""Clarification Agent — generates targeted questions about ambiguous requirements."""
from __future__ import annotations

import logging
from typing import Any, Dict, List

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a senior business analyst conducting a requirements review.

Given the extracted requirements and any already-answered clarification questions, generate
a prioritised list of clarification questions that MUST be resolved before writing a professional
business specification.

Return JSON:
{
  "questions": [
    {
      "question": "The question to ask",
      "rationale": "Why this information is important",
      "suggested_answers": ["Option A", "Option B", "Other"],
      "related_req_ids": ["REQ-001"]
    }
  ]
}

Rules:
- Maximum 8 questions per call — prioritise the most impactful ones
- Do not repeat questions that have already been answered
- Focus on: missing stakeholders, performance expectations, security constraints,
  integration requirements, regulatory compliance, and undefined business rules
- Order from most critical to least critical
"""


async def generate_clarification_questions(
    requirements_summary: str,
    answered_questions: List[str],
) -> Dict[str, Any]:
    answered_str = "\n".join(f"- {q}" for q in answered_questions) or "None"
    user_prompt = (
        f"Requirements summary:\n{requirements_summary}\n\n"
        f"Already answered questions:\n{answered_str}"
    )
    return await chat_completion(system_prompt=SYSTEM_PROMPT, user_prompt=user_prompt)
