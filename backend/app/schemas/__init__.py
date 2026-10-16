"""Pydantic v2 schemas for API request/response validation."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models import (
    ClarificationStatus,
    DocumentStatus,
    DocumentType,
    ProjectStatus,
    RequirementCategory,
    RequirementPriority,
    RequirementStatus,
    UserRole,
    WorkflowStage,
)

# ---------------------------------------------------------------------------
# Common
# ---------------------------------------------------------------------------


class MessageResponse(BaseModel):
    message: str


class PaginationMeta(BaseModel):
    total: int
    page: int
    per_page: int
    pages: int


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


class UserRegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(min_length=3, max_length=50)
    full_name: Optional[str] = None
    password: str = Field(min_length=8)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    username: str
    full_name: Optional[str]
    role: UserRole
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    business_domain: Optional[str] = None
    objectives: Optional[str] = None
    stakeholders: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    business_domain: Optional[str] = None
    objectives: Optional[str] = None
    stakeholders: Optional[str] = None
    status: Optional[ProjectStatus] = None
    workflow_stage: Optional[WorkflowStage] = None


class ProjectOut(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    name: str
    description: Optional[str]
    business_domain: Optional[str]
    objectives: Optional[str]
    stakeholders: Optional[str]
    status: ProjectStatus
    workflow_stage: WorkflowStage
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProjectListResponse(BaseModel):
    projects: List[ProjectOut]
    meta: PaginationMeta


# ---------------------------------------------------------------------------
# Requirements
# ---------------------------------------------------------------------------


class RequirementCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=1)
    category: RequirementCategory = RequirementCategory.FUNCTIONAL
    priority: RequirementPriority = RequirementPriority.MEDIUM
    acceptance_criteria: Optional[str] = None
    assumptions: Optional[str] = None
    dependencies: Optional[str] = None
    notes: Optional[str] = None


class RequirementOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    req_id: str
    title: str
    description: str
    category: RequirementCategory
    priority: RequirementPriority
    status: RequirementStatus
    source: Optional[str]
    source_page: Optional[int]
    confidence: Optional[float]
    acceptance_criteria: Optional[str]
    assumptions: Optional[str]
    dependencies: Optional[str]
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class RequirementUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[RequirementCategory] = None
    priority: Optional[RequirementPriority] = None
    status: Optional[RequirementStatus] = None
    acceptance_criteria: Optional[str] = None
    assumptions: Optional[str] = None
    notes: Optional[str] = None


class RequirementAnalyzeRequest(BaseModel):
    text_input: Optional[str] = None  # Free-form text entered by user


class RequirementAnalyzeResponse(BaseModel):
    requirements: List[RequirementOut]
    open_questions_count: int
    ambiguous_count: int
    message: str
    open_questions: Optional[List[str]] = []
    ambiguous_items: Optional[List[str]] = []
    missing_information: Optional[List[str]] = []
    risks: Optional[List[str]] = []
    mock_mode: Optional[bool] = False


class UploadedDocumentOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    filename: str
    original_filename: str
    file_type: str
    file_size_bytes: int
    extracted_text: Optional[str] = None
    extraction_status: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Clarifications
# ---------------------------------------------------------------------------


class ClarificationQuestionOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    question: str
    rationale: Optional[str]
    suggested_answers: Optional[List[str]]
    status: ClarificationStatus
    answer: Optional[str]
    answered_at: Optional[datetime]
    order_index: int
    related_req_ids: Optional[List[str]]
    created_at: datetime

    model_config = {"from_attributes": True}


class ClarificationAnswerRequest(BaseModel):
    answers: List[Dict[str, Any]]  # [{question_id: ..., answer: ..., skipped: bool}]


class ClarificationApplyResponse(BaseModel):
    message: str
    updated_count: int
    requirements: List[RequirementOut]


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


class DocumentOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    doc_type: DocumentType
    status: DocumentStatus
    title: str
    content: Optional[Dict[str, Any]]
    content_text: Optional[str]
    current_version: str
    approved_version_id: Optional[uuid.UUID]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentUpdateRequest(BaseModel):
    content: Optional[Dict[str, Any]] = None
    content_text: Optional[str] = None
    title: Optional[str] = None


class DocumentApproveRequest(BaseModel):
    comments: Optional[str] = None


class DocumentRequestChangesRequest(BaseModel):
    comments: str


class DocumentVersionOut(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    version_number: str
    change_summary: Optional[str]
    author_id: Optional[uuid.UUID]
    is_approved: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SectionImproveRequest(BaseModel):
    section_content: str
    action: str  # improve_clarity | rewrite_professionally | expand | summarize | regenerate
    context: Optional[str] = None


class SectionImproveResponse(BaseModel):
    original: str
    proposed: str
    action: str
    explanation: Optional[str]


# ---------------------------------------------------------------------------
# Traceability
# ---------------------------------------------------------------------------


class TraceabilityLinkOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    requirement_id: Optional[uuid.UUID]
    req_identifier: Optional[str]
    business_ref: Optional[str]
    technical_ref: Optional[str]
    test_case_ref: Optional[str]
    acceptance_criteria: Optional[str]
    coverage_status: str
    notes: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Change Impact
# ---------------------------------------------------------------------------


class AnalyzeImpactRequest(BaseModel):
    requirement_id: uuid.UUID
    change_description: str
    original_value: Optional[str] = None
    new_value: Optional[str] = None


class ChangeImpactReportOut(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    changed_requirement_id: Optional[uuid.UUID]
    change_description: str
    original_value: Optional[str]
    new_value: Optional[str]
    impact_analysis: Optional[Dict[str, Any]]
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Validate
# ---------------------------------------------------------------------------


class ValidationResult(BaseModel):
    valid: bool
    issues: List[Dict[str, str]]
    warnings: List[Dict[str, str]]
    info: List[str]
