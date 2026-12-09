"""AI provider abstraction layer.

When OPENAI_API_KEY is absent the module operates in MOCK mode — every call
returns deterministic, labelled stub responses so non-AI workflows can be
tested without incurring API costs or requiring credentials.
"""
from __future__ import annotations

import json
import logging
from typing import Any, Dict, Optional

from app.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Optional import — gracefully degrade if openai is not installed
# ---------------------------------------------------------------------------
try:
    from openai import AsyncOpenAI

    _openai_client: Optional[AsyncOpenAI] = (
        AsyncOpenAI(
            api_key=settings.OPENAI_API_KEY.strip() or "lm-proxy",
            base_url=settings.OPENAI_BASE_URL.strip() or None,
        )
        if not settings.ai_mock_mode
        else None
    )
except ImportError:
    _openai_client = None  # type: ignore[assignment]


# ---------------------------------------------------------------------------
# Public interface
# ---------------------------------------------------------------------------


async def chat_completion(
    system_prompt: str,
    user_prompt: str,
    response_format: str = "json_object",
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
) -> Dict[str, Any]:
    """Call the configured AI provider and return a parsed JSON dict.

    In mock mode this returns a clearly-labelled stub response so that
    developers can verify non-AI workflows without a real API key.
    """
    if settings.ai_mock_mode or _openai_client is None:
        return _mock_response(system_prompt, user_prompt)

    temp = temperature if temperature is not None else settings.OPENAI_TEMPERATURE
    tokens = max_tokens if max_tokens is not None else settings.OPENAI_MAX_TOKENS

    try:
        response = await _openai_client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            temperature=temp,
            max_tokens=tokens,
            **({"response_format": {"type": response_format}} if settings.OPENAI_JSON_MODE else {}),
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        raw = response.choices[0].message.content or "{}"
        # Some compatible proxies return fenced JSON despite JSON-only prompts.
        raw = raw.strip()
        if raw.startswith("```") and raw.endswith("```"):
            raw = raw.split("\n", 1)[1].rsplit("```", 1)[0].strip()
        return json.loads(raw)
    except Exception as exc:
        logger.error("AI provider error: %s", exc)
        raise


def _mock_response(system_prompt: str, user_prompt: str) -> Dict[str, Any]:
    """Return a deterministic stub tagged [MOCK MODE]."""
    logger.info("[MOCK MODE] Returning stub AI response")
    sp = system_prompt.lower()

    # Route by the declared role before inspecting incidental cross-references.
    # Business prompts mention clarification; technical prompts mention business specs.
    role = sp.splitlines()[0] if sp else ""
    if "technical specification" in role:
        return _mock_technical_spec()
    if "business specification" in role:
        return _mock_business_spec()

    if "clarification" in sp:
        return _mock_clarification(user_prompt)
    if "requirement" in sp and "extract" in sp:
        return _mock_requirement_extraction(user_prompt)
    if "business specification" in sp or "business spec" in sp:
        return _mock_business_spec()
    if "technical specification" in sp or "technical spec" in sp:
        return _mock_technical_spec()
    if "impact" in sp:
        return _mock_impact()
    if "improve" in sp or "rewrite" in sp or "section" in sp:
        return _mock_section_improvement(user_prompt)
    if "validation" in sp or "validate" in sp:
        return _mock_validation()

    return {"mock": True, "message": "[MOCK MODE] Generic AI stub response"}


# ---------------------------------------------------------------------------
# Stub response factories
# ---------------------------------------------------------------------------


def _mock_requirement_extraction(user_prompt: str = "") -> Dict[str, Any]:
    p = user_prompt.lower()
    
    if any(k in p for k in ("log", "telemetry", "metric", "trace", "syslog", "stream")):
        return {
            "mock": True,
            "requirements": [
                {
                    "req_id": "REQ-001",
                    "title": "High-Throughput Log Ingestion",
                    "description": "The system shall ingest log streams via REST API, Syslog, and file upload (plain text, JSON, gzip).",
                    "category": "functional",
                    "priority": "critical",
                    "acceptance_criteria": "Supports file uploads up to 100MB and ingests REST payloads with HTTP 202 response.",
                    "assumptions": "Standard ISO-8601 or common Unix timestamps are used in log lines.",
                    "dependencies": None,
                    "confidence": 0.96,
                },
                {
                    "req_id": "REQ-002",
                    "title": "Full-Text Search & Regex Querying",
                    "description": "The system shall provide a search interface supporting full-text keywords, regex matching, and time-range filtering.",
                    "category": "functional",
                    "priority": "high",
                    "acceptance_criteria": "Search queries execute in under 1 second across 1,000,000 indexed log entries.",
                    "assumptions": "Logs are indexed asynchronously upon receipt.",
                    "dependencies": "REQ-001",
                    "confidence": 0.94,
                },
                {
                    "req_id": "REQ-003",
                    "title": "Anomaly & Error Pattern Detection",
                    "description": "The system shall automatically detect error spikes, group recurring stack traces, and highlight anomalous spikes in log volume.",
                    "category": "functional",
                    "priority": "high",
                    "acceptance_criteria": "Repeated exception patterns are clustered and distinct error signatures are displayed on the dashboard.",
                    "assumptions": "Error logs contain recognizable severity tags (e.g., ERROR, FATAL, CRITICAL).",
                    "dependencies": "REQ-001, REQ-002",
                    "confidence": 0.88,
                },
                {
                    "req_id": "REQ-004",
                    "title": "Alerting & Webhook Notifications",
                    "description": "The system shall dispatch immediate alerts via email and webhook when configured error count thresholds are exceeded.",
                    "category": "functional",
                    "priority": "medium",
                    "acceptance_criteria": "Alerts trigger within 30 seconds of threshold breach with cooldown periods to prevent notification storms.",
                    "assumptions": "External webhook endpoints provide valid HTTPS endpoints.",
                    "dependencies": "REQ-003",
                    "confidence": 0.89,
                },
                {
                    "req_id": "REQ-005",
                    "title": "Ingestion Latency & Concurrency SLA",
                    "description": "The system shall process a sustained volume of 10,000 events/second with 95th percentile ingestion latency below 500ms.",
                    "category": "non_functional",
                    "priority": "critical",
                    "acceptance_criteria": "Benchmarked under peak load without message loss or queue overflow.",
                    "assumptions": "Underlying storage has sufficient IOPS capacity.",
                    "dependencies": None,
                    "confidence": 0.85,
                },
                {
                    "req_id": "REQ-006",
                    "title": "Data Retention & Cold Storage Archival",
                    "description": "The system shall retain hot logs for 30 days and automatically compress and archive older logs to secondary storage.",
                    "category": "constraint",
                    "priority": "medium",
                    "acceptance_criteria": "Automated daily cron moves logs older than 30 days to archive and updates storage index.",
                    "assumptions": "Archived logs may have higher query latency upon retrieval.",
                    "dependencies": None,
                    "confidence": 0.92,
                },
            ],
            "open_questions": [
                "Which specific log formats (JSON, Apache, Nginx, Syslog, Custom) must be parsed out of the box?",
                "Should sensitive data (PII, passwords, credit card numbers) be masked or redacted at ingestion time?",
                "What is the maximum retention period required for regulatory compliance?",
            ],
            "ambiguous_items": [
                "Real-time processing latency target was unspecified in raw notes.",
                "Notification channels required beyond email/webhooks were not detailed.",
            ],
            "missing_information": [
                "Expected peak ingestion bandwidth (MB/s) and cluster sizing parameters.",
                "Access control requirements for multi-tenant log isolation.",
            ],
            "risks": [
                "High ingestion spikes could overwhelm memory buffers if backpressure is not enforced.",
                "Unindexed wildcard searches across large date ranges could degrade cluster performance.",
            ],
        }
    elif any(k in p for k in ("health", "clinic", "patient", "telehealth", "doctor")):
        return {
            "mock": True,
            "requirements": [
                {
                    "req_id": "REQ-001",
                    "title": "Patient & Provider Identity Management",
                    "description": "The platform shall authenticate patients and healthcare providers using MFA with role-based access control.",
                    "category": "functional",
                    "priority": "critical",
                    "acceptance_criteria": "MFA mandatory for provider login; distinct permission sets for doctors, nurses, and patients.",
                    "assumptions": "SMS or authenticator app available to users.",
                    "dependencies": None,
                    "confidence": 0.98,
                },
                {
                    "req_id": "REQ-002",
                    "title": "HIPAA-Compliant Video Consultations",
                    "description": "The system shall provide end-to-end encrypted video appointments between patients and licensed physicians.",
                    "category": "functional",
                    "priority": "critical",
                    "acceptance_criteria": "WebRTC sessions are encrypted with WebRTC DTLS/SRTP; zero video recordings saved without explicit patient consent.",
                    "assumptions": "Standard broadband connection on client devices.",
                    "dependencies": "REQ-001",
                    "confidence": 0.95,
                },
                {
                    "req_id": "REQ-003",
                    "title": "Electronic Health Record (EHR) Sync",
                    "description": "The system shall synchronize patient consultation summaries and vitals with HL7 FHIR-compliant EHR systems.",
                    "category": "functional",
                    "priority": "high",
                    "acceptance_criteria": "FHIR JSON resources validate against US Core Implementation Guide.",
                    "assumptions": "Target hospital systems expose standard FHIR endpoints.",
                    "dependencies": "REQ-001",
                    "confidence": 0.90,
                },
                {
                    "req_id": "REQ-004",
                    "title": "HIPAA Audit Trail & Access Logging",
                    "description": "Every access, modification, or export of Protected Health Information (PHI) must generate an immutable audit log.",
                    "category": "business_rule",
                    "priority": "critical",
                    "acceptance_criteria": "Audit records cannot be altered or deleted and must be retained for 7 years.",
                    "assumptions": "Append-only storage partition available.",
                    "dependencies": None,
                    "confidence": 0.97,
                },
            ],
            "open_questions": [
                "Which specific EHR vendors (Epic, Cerner, AthenaHealth) require direct integration?",
                "Will e-prescriptions be transmitted via Surescripts network?",
            ],
            "ambiguous_items": ["Patient consent revocation workflow needs formal legal specification."],
            "missing_information": ["Insurance claims adjudication service provider details."],
            "risks": ["Failure to adhere to HIPAA security standards could lead to severe regulatory fines."],
        }
    else:
        return {
            "mock": True,
            "requirements": [
                {
                    "req_id": "REQ-001",
                    "title": "User Authentication & Authorization",
                    "description": "The system shall provide secure user registration, token-based authentication (JWT), and role-based permissions.",
                    "category": "functional",
                    "priority": "critical",
                    "acceptance_criteria": "Passwords securely hashed with bcrypt; access tokens expire after 24 hours.",
                    "assumptions": "Email addresses are unique across all accounts.",
                    "dependencies": None,
                    "confidence": 0.95,
                },
                {
                    "req_id": "REQ-002",
                    "title": "Core Domain Entity Lifecycle Management",
                    "description": "The application shall support full creation, retrieval, modification, and archiving of primary business entities.",
                    "category": "functional",
                    "priority": "high",
                    "acceptance_criteria": "Database transactions guarantee ACID compliance; soft-delete preserves historical integrity.",
                    "assumptions": "PostgreSQL relational database handles data persistence.",
                    "dependencies": "REQ-001",
                    "confidence": 0.92,
                },
                {
                    "req_id": "REQ-003",
                    "title": "Sub-Second API Response Latency",
                    "description": "The system shall respond to 95% of standard read API queries within 250 milliseconds under normal load.",
                    "category": "non_functional",
                    "priority": "high",
                    "acceptance_criteria": "Load tested with 500 concurrent connections maintaining <250ms p95 latency.",
                    "assumptions": "Appropriate database indexes are maintained on query filters.",
                    "dependencies": None,
                    "confidence": 0.88,
                },
                {
                    "req_id": "REQ-004",
                    "title": "Comprehensive Audit Trail & Activity Logging",
                    "description": "The platform shall capture an immutable log of critical administrative and data mutation operations.",
                    "category": "business_rule",
                    "priority": "medium",
                    "acceptance_criteria": "Audit entries record user ID, action type, timestamp, IP address, and changed entity ID.",
                    "assumptions": "Logs are stored in a dedicated partitioned database table.",
                    "dependencies": "REQ-001",
                    "confidence": 0.91,
                },
            ],
            "open_questions": [
                "What third-party services (payment, email, SMS, SSO) must be integrated?",
                "What are the specific data retention and compliance requirements?",
                "Who are the primary administrative personas and what permissions do they require?",
            ],
            "ambiguous_items": ["Unspecified expected peak user concurrency levels."],
            "missing_information": ["Target cloud deployment environment and infrastructure specifications."],
            "risks": ["Undefined scale requirements may lead to architectural rework under high user growth."],
        }


def _mock_clarification(user_prompt: str = "") -> Dict[str, Any]:
    p = user_prompt.lower()
    
    if any(k in p for k in ("log", "telemetry", "metric", "trace", "syslog", "stream")):
        return {
            "mock": True,
            "questions": [
                {
                    "question": "Which log formats must be parsed out-of-the-box by the ingestion pipeline?",
                    "rationale": "Determines whether regex, JSON, or structured Syslog parsers are prioritized for the parser engine.",
                    "suggested_answers": ["JSON & Structured Logs", "Apache & Nginx Combined", "Syslog RFC 5424", "All common formats"],
                    "related_req_ids": ["REQ-001", "REQ-002"],
                },
                {
                    "question": "Should sensitive data (PII, credentials, payment tokens) be automatically masked upon ingestion?",
                    "rationale": "Crucial for compliance (GDPR, PCI-DSS, SOC 2) and affects ingestion pipeline throughput.",
                    "suggested_answers": ["Yes, automatic regex masking", "No, store raw logs only", "Configurable per-project masking rules"],
                    "related_req_ids": ["REQ-001", "REQ-006"],
                },
                {
                    "question": "What is the expected peak volume of incoming log events per second?",
                    "rationale": "Drives decisions regarding message queue buffering (Redis/Kafka) and database write partitioning.",
                    "suggested_answers": ["< 1,000 events/sec", "1,000 - 10,000 events/sec", "> 50,000 events/sec"],
                    "related_req_ids": ["REQ-005"],
                },
                {
                    "question": "What is the mandatory retention duration before logs can be permanently deleted or archived?",
                    "rationale": "Determines cold storage lifecycle policies and disk volume provisioning.",
                    "suggested_answers": ["30 Days", "90 Days", "1 Year", "7 Years (Regulatory)"],
                    "related_req_ids": ["REQ-006"],
                },
            ],
        }
    elif any(k in p for k in ("health", "clinic", "patient", "telehealth", "doctor")):
        return {
            "mock": True,
            "questions": [
                {
                    "question": "Which electronic health record (EHR) standards must be supported for clinical interoperability?",
                    "rationale": "Directly dictates API interface architecture and patient record transformation schemas.",
                    "suggested_answers": ["HL7 FHIR v4", "HL7 v2 Message Broker", "Direct DB Integration", "Proprietary REST API"],
                    "related_req_ids": ["REQ-003"],
                },
                {
                    "question": "Are video consultation recordings required to be stored, or is ephemeral streaming sufficient?",
                    "rationale": "Recording storage significantly increases encrypted cloud storage costs and legal liabilities.",
                    "suggested_answers": ["Ephemeral only (no recordings saved)", "Encrypted recording with patient consent", "Audio transcripts only"],
                    "related_req_ids": ["REQ-002", "REQ-004"],
                },
                {
                    "question": "Which geographical jurisdictions and regulatory frameworks apply to this deployment?",
                    "rationale": "Shapes consent workflows, cross-border data transfer limitations, and encryption specifications.",
                    "suggested_answers": ["United States (HIPAA/HITECH)", "European Union (GDPR)", "Global / Multi-Region"],
                    "related_req_ids": ["REQ-004"],
                },
            ],
        }
    else:
        return {
            "mock": True,
            "questions": [
                {
                    "question": "Who are the primary end users and what administrative roles must exist?",
                    "rationale": "Understanding the user personas directly influences permission sets, UI workflows, and data visibility rules.",
                    "suggested_answers": ["Standard Users & Administrators", "Multi-tenant Organizations with Custom Roles", "Public Access with Tiered Memberships"],
                    "related_req_ids": ["REQ-001"],
                },
                {
                    "question": "What third-party integrations (e.g. payment processors, CRM, SSO, analytics) are mandatory for MVP?",
                    "rationale": "External APIs impact architectural decoupling, webhook handlers, and error resilience design.",
                    "suggested_answers": ["OAuth / Google & GitHub SSO", "Stripe / Payment Gateway", "SendGrid / Transactional Email", "None for MVP"],
                    "related_req_ids": ["REQ-002"],
                },
                {
                    "question": "What are the target SLA and peak concurrent user expectations?",
                    "rationale": "Informs horizontal auto-scaling, caching strategies, and connection pool sizing.",
                    "suggested_answers": ["< 100 concurrent users (Internal tool)", "100 - 1,000 concurrent users", "1,000 - 10,000 concurrent users", "> 10,000 concurrent users"],
                    "related_req_ids": ["REQ-003"],
                },
                {
                    "question": "Are there specific industry regulatory compliance frameworks that must be satisfied?",
                    "rationale": "Determines data encryption standards, session timeouts, and audit logging rigor.",
                    "suggested_answers": ["GDPR / Privacy Compliance", "SOC 2 Type II", "PCI-DSS (Payment Cards)", "Standard Commercial Best Practices"],
                    "related_req_ids": ["REQ-004"],
                },
            ],
        }


def _mock_business_spec() -> Dict[str, Any]:
    return {
        "mock": True,
        "title": "[MOCK] Business Specification Document",
        "sections": [
            {
                "id": "executive_summary",
                "title": "1. Executive Summary",
                "content": "[MOCK MODE] This document describes the business requirements for the project. Real content will be generated once an OpenAI API key is configured.",
            },
            {
                "id": "business_background",
                "title": "2. Business Background",
                "content": "[MOCK MODE] Business background placeholder.",
            },
            {
                "id": "functional_requirements",
                "title": "3. Functional Requirements",
                "content": "[MOCK MODE] Functional requirements will be detailed here.",
            },
        ],
        "version": "1.0",
        "note": "This is a MOCK response. Configure OPENAI_API_KEY for real AI generation.",
    }


def _mock_technical_spec() -> Dict[str, Any]:
    return {
        "mock": True,
        "title": "[MOCK] Technical Specification Document",
        "sections": [
            {
                "id": "technical_overview",
                "title": "1. Technical Overview",
                "content": "[MOCK MODE] Technical overview placeholder.",
            },
            {
                "id": "architecture",
                "title": "2. Architecture",
                "content": "[MOCK MODE] Architecture description placeholder.",
            },
            {
                "id": "database_design",
                "title": "3. Database Design",
                "content": "[MOCK MODE] Database schema placeholder.",
            },
        ],
        "mermaid_diagram": "graph TD\n  A[Frontend] --> B[API Gateway]\n  B --> C[Backend]\n  C --> D[(Database)]",
        "version": "1.0",
        "note": "This is a MOCK response. Configure OPENAI_API_KEY for real AI generation.",
    }


def _mock_impact() -> Dict[str, Any]:
    return {
        "mock": True,
        "risk_level": "medium",
        "summary": "[MOCK MODE] Downstream change impact analysis completed.",
        "affected_business_sections": ["User Roles", "Business Rules"],
        "affected_technical_sections": ["Authorization Policies", "API Permissions"],
        "affected_technical_components": ["AuthGateway", "SessionStore", "UserPolicyFilter"],
        "related_traceability_entries": [],
        "potential_inconsistencies": ["Role-based access control may need updating."],
        "recommended_updates": [
            "Update the user roles section to include the new role.",
            "Review API endpoint authorization filters.",
        ],
        "recommendations": [
            "Update the user roles section to include the new role.",
            "Review API endpoint authorization filters.",
        ],
        "confidence": "low",
        "note": "[MOCK MODE]",
    }


def _mock_section_improvement(user_prompt: str) -> Dict[str, Any]:
    return {
        "mock": True,
        "proposed": f"[MOCK MODE — AI rewrite would appear here]\n\nOriginal content:\n{user_prompt[:200]}...",
        "explanation": "[MOCK MODE] Real AI improvement requires OPENAI_API_KEY to be set.",
    }


def _mock_validation() -> Dict[str, Any]:
    return {
        "mock": True,
        "valid": True,
        "issues": [],
        "warnings": [
            {"type": "mock", "message": "[MOCK MODE] Validation stub — configure AI key for real checks."}
        ],
        "info": ["Mock validation passed."],
    }
