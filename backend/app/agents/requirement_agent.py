"""Requirement Understanding Agent.

Accepts raw text (from user input or extracted file content) and returns
structured requirement data using the AI provider.
"""
from __future__ import annotations

import logging
from typing import Any, Dict

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert business analyst and requirements engineer.

Analyze the provided project description and extract ALL requirements. Return a JSON object with:
{
  "requirements": [
    {
      "req_id": "REQ-001",
      "title": "Short descriptive title",
      "description": "Full requirement statement",
      "category": "functional|non_functional|business_rule|constraint|assumption|risk|dependency|open_question",
      "priority": "critical|high|medium|low",
      "acceptance_criteria": "How we verify this requirement is met",
      "assumptions": "Any assumptions made",
      "dependencies": "IDs or descriptions of other requirements this depends on",
      "confidence": 0.0-1.0
    }
  ],
  "open_questions": ["Question about unclear aspects"],
  "ambiguous_items": ["Ambiguous statements found"],
  "missing_information": ["What information is missing"]
}

Rules:
- Assign sequential REQ-NNN identifiers starting from REQ-001
- Never invent requirements not implied by the input
- Distinguish confirmed facts from assumptions
- Flag contradictions
- Be thorough but precise
"""


async def analyze_requirements(text: str) -> Dict[str, Any]:
    """Extract structured requirements from raw text."""
    logger.info("Running requirement analysis (text length=%d)", len(text))
    result = await chat_completion(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=f"Project description:\n\n{text}",
    )
    return result
