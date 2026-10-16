"""Document section AI improvement agent."""
from __future__ import annotations

import logging
from typing import Any, Dict

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

ACTIONS = {
    "improve_clarity": "Rewrite the section to be clearer and easier to understand, preserving all information.",
    "rewrite_professionally": "Rewrite in a formal, professional business/technical writing style.",
    "simplify_language": "Simplify the language so it is accessible to non-technical stakeholders.",
    "expand": "Expand the section with more detail, examples, and thorough coverage.",
    "summarize": "Write a concise summary of the section in 2–4 sentences.",
    "identify_missing": "Identify what critical information is missing from this section.",
    "regenerate": "Completely regenerate this section from scratch based on the context provided.",
    "suggest_acceptance_criteria": "Generate clear, testable acceptance criteria for the requirements in this section.",
}

SYSTEM_PROMPT = """You are an expert technical writer and business analyst.

Perform the requested action on the provided document section and return:
{
  "proposed": "The improved content (markdown)",
  "explanation": "Brief explanation of the key changes made"
}

Rules:
- Do not remove any factual information unless asked to summarize
- Preserve requirement identifiers (REQ-NNN, BR-NNN, TECH-NNN)
- Return only the improved content, not meta-commentary about your improvements
"""


async def improve_section(
    section_content: str,
    action: str,
    context: str = "",
) -> Dict[str, Any]:
    action_instruction = ACTIONS.get(action, ACTIONS["improve_clarity"])
    user_prompt = f"""Action: {action_instruction}

Section content:
{section_content}

{"Additional context: " + context if context else ""}
"""
    result = await chat_completion(system_prompt=SYSTEM_PROMPT, user_prompt=user_prompt)
    return {
        "original": section_content,
        "proposed": result.get("proposed", section_content),
        "action": action,
        "explanation": result.get("explanation", ""),
    }
