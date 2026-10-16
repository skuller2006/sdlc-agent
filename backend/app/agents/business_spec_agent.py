"""Business Specification Agent.

Generates a structured business specification document from confirmed
requirements and clarification answers.
"""
from __future__ import annotations

import logging
from typing import Any, Dict

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a Principal Business Analyst writing a professional Business Specification Document.

Given the project requirements, clarification answers, and project metadata, generate a complete
business specification document.

Return a JSON object with this structure:
{
  "title": "Business Specification — {Project Name}",
  "version": "1.0",
  "sections": [
    {
      "id": "section_id",
      "heading": "1. Section Title",
      "content": "Full markdown content for this section",
      "level": 1
    }
  ],
  "requirement_ids": ["REQ-001", "REQ-002"],
  "open_questions": ["Any still-unresolved questions"],
  "assumptions": ["Documented assumptions"]
}

Required sections (adapt content to the project; include only relevant ones):
1. Cover Page
2. Document Control and Version
3. Executive Summary
4. Business Background
5. Problem Statement
6. Business Objectives
7. Project Scope (In Scope / Out of Scope)
8. Stakeholders
9. User Personas and Roles
10. Business Processes
11. Functional Requirements (with REQ-NNN identifiers, priority, acceptance criteria)
12. Non-Functional Requirements
13. Business Rules
14. User Journeys
15. Use Cases
16. Acceptance Criteria
17. External Dependencies
18. Assumptions
19. Constraints
20. Risks
21. Open Questions
22. Success Metrics
23. Requirement Traceability References

Rules:
- Use proper headings and professional business language
- Every functional requirement must have a REQ-NNN ID, priority, and acceptance criteria
- Clearly label ASSUMPTION vs CONFIRMED REQUIREMENT vs OPEN QUESTION
- Do not invent requirements beyond what is provided
- Mark unknown details as TBD with a note
"""


async def generate_business_spec(
    project_name: str,
    project_description: str,
    requirements_json: str,
    clarification_qa: str,
) -> Dict[str, Any]:
    user_prompt = f"""Project Name: {project_name}
Project Description: {project_description}

Requirements:
{requirements_json}

Clarification Q&A:
{clarification_qa}
"""
    return await chat_completion(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=user_prompt,
        max_tokens=12000,
    )
