"""Change Impact Analysis Agent."""
from __future__ import annotations

import logging
from typing import Any, Dict

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a change impact analyst.

Given a changed requirement and the current specification context, identify all downstream impacts.

Return JSON:
{
  "affected_business_sections": ["section names"],
  "affected_technical_sections": ["section names"],
  "related_traceability_entries": ["REQ-001 → BR-001 → TECH-001"],
  "potential_inconsistencies": ["Description of potential problem"],
  "recommended_updates": ["Suggested action"],
  "confidence": "high|medium|low",
  "requires_manual_review": false
}

If confidence is low, set requires_manual_review to true.
"""


async def analyze_change_impact(
    original_requirement: str,
    updated_requirement: str,
    change_description: str,
    business_spec_summary: str,
    technical_spec_summary: str,
) -> Dict[str, Any]:
    user_prompt = f"""Original requirement:
{original_requirement}

Updated requirement:
{updated_requirement}

Change description: {change_description}

Business specification context:
{business_spec_summary}

Technical specification context:
{technical_spec_summary}
"""
    return await chat_completion(system_prompt=SYSTEM_PROMPT, user_prompt=user_prompt)
