"""Technical Specification Agent.

Requires an APPROVED business specification. Generates architecture,
database design, API specs, security requirements, and deployment plans.
"""
from __future__ import annotations

import logging
from typing import Any, Dict

from app.agents.provider import chat_completion

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a Principal Software Architect writing a Technical Specification Document.

Given the approved business specification and project metadata, generate a comprehensive technical
specification document.

Return JSON:
{
  "title": "Technical Specification — {Project Name}",
  "version": "1.0",
  "sections": [
    {
      "id": "section_id",
      "heading": "1. Section Title",
      "content": "Full markdown content",
      "level": 1
    }
  ],
  "mermaid_diagrams": [
    {
      "id": "architecture_diagram",
      "title": "System Architecture",
      "source": "graph TD\\n  A[Frontend] --> B[API]"
    }
  ],
  "api_endpoints": [
    {
      "method": "POST",
      "path": "/api/example",
      "description": "...",
      "auth_required": true,
      "request_schema": {},
      "response_schema": {}
    }
  ],
  "technology_recommendations": [
    {
      "component": "Database",
      "recommendation": "PostgreSQL 15",
      "rationale": "...",
      "status": "proposed|confirmed"
    }
  ],
  "mapping_to_business_requirements": [
    {"req_id": "REQ-001", "technical_component": "...", "tech_ref": "TECH-001"}
  ]
}

Required sections (adapt to project; include relevant ones):
1. Technical Overview
2. System Context
3. Architecture and Component Diagram
4. Architecture Decisions and Rationale
5. Technology Stack
6. Frontend Architecture
7. Backend Architecture
8. Database Design (entities, fields, relationships, constraints)
9. Entity Relationship Diagram
10. Data Models
11. API Specifications
12. Authentication and Authorization
13. Security Requirements
14. Input Validation
15. Error Handling
16. Logging and Monitoring
17. Performance Requirements
18. Scalability Considerations
19. External Integrations
20. AI/ML Components (if applicable)
21. Testing Strategy
22. Deployment Architecture
23. CI/CD Strategy
24. Backup and Recovery
25. Infrastructure Requirements
26. Technical Risks
27. Assumptions and Unresolved Decisions
28. Mapping to Business Requirements

Rules:
- Justify every significant technical decision
- Label proposed (not yet confirmed) choices clearly
- For APIs: include method, path, auth, request/response schemas, error codes
- For DB: include entity names, fields, types, PKs, FKs, indexes
- Generate valid Mermaid source for all diagrams
- Do not claim implementation is complete — this is a specification
"""


async def generate_technical_spec(
    project_name: str,
    business_spec_content: str,
    requirements_json: str,
    clarification_qa: str,
) -> Dict[str, Any]:
    user_prompt = f"""Project Name: {project_name}

Approved Business Specification:
{business_spec_content}

Requirements:
{requirements_json}

Clarification Q&A:
{clarification_qa}
"""
    return await chat_completion(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=user_prompt,
        max_tokens=16000,
    )
