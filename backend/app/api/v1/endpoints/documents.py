"""Document generation, editing, versioning, and approval endpoints."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.business_spec_agent import generate_business_spec
from app.agents.section_agent import improve_section
from app.agents.technical_spec_agent import generate_technical_spec
from app.database import get_db
from app.models import (
    AuditAction,
    AuditLog,
    ClarificationQuestion,
    ClarificationStatus,
    DocumentApproval,
    DocumentStatus,
    DocumentType,
    DocumentVersion,
    Project,
    Requirement,
    SpecificationDocument,
    User,
    WorkflowStage,
)
from app.schemas import (
    DocumentApproveRequest,
    DocumentOut,
    DocumentRequestChangesRequest,
    DocumentUpdateRequest,
    DocumentVersionOut,
    MessageResponse,
    SectionImproveRequest,
    SectionImproveResponse,
)
from app.utils.deps import get_current_user
from app.utils.doc_utils import bump_version, sections_to_tiptap, tiptap_to_text

router = APIRouter(tags=["documents"])


async def _get_project_or_404(project_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> Project:
    result = await db.execute(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


async def _get_doc_or_404(doc_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> SpecificationDocument:
    result = await db.execute(
        select(SpecificationDocument).where(SpecificationDocument.id == doc_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    # Authorization via project ownership
    await _get_project_or_404(doc.project_id, user_id, db)
    return doc


async def _snapshot_version(doc: SpecificationDocument, user_id: uuid.UUID, summary: str, db: AsyncSession) -> DocumentVersion:
    ver = DocumentVersion(
        document_id=doc.id,
        version_number=doc.current_version,
        content=doc.content,
        content_text=doc.content_text,
        change_summary=summary,
        author_id=user_id,
    )
    db.add(ver)
    await db.flush()
    return ver


# ---------------------------------------------------------------------------
# Business Specification Generation
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/business-spec/generate", response_model=DocumentOut)
async def generate_business_specification(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)

    # Gather requirements
    req_result = await db.execute(
        select(Requirement).where(Requirement.project_id == project_id).order_by(Requirement.req_id)
    )
    requirements = req_result.scalars().all()
    if not requirements:
        raise HTTPException(status_code=400, detail="No requirements found. Run requirement analysis first.")

    # Gather clarification answers
    clar_result = await db.execute(
        select(ClarificationQuestion).where(ClarificationQuestion.project_id == project_id)
    )
    clarifications = clar_result.scalars().all()
    qa_lines = []
    for q in clarifications:
        if q.status == ClarificationStatus.ANSWERED:
            qa_lines.append(f"Q: {q.question}\nA: {q.answer}")
        elif q.status == ClarificationStatus.SKIPPED:
            qa_lines.append(f"Q: {q.question}\nA: [SKIPPED — unresolved]")

    req_json = json.dumps(
        [{"req_id": r.req_id, "title": r.title, "description": r.description, "category": r.category.value, "priority": r.priority.value, "acceptance_criteria": r.acceptance_criteria}
         for r in requirements],
        indent=2,
    )

    # Set status to processing
    existing_doc = await _find_doc(project_id, DocumentType.BUSINESS_SPEC, db)
    if existing_doc:
        existing_doc.status = DocumentStatus.PROCESSING
        await db.commit()

    ai_result = await _generate_safely(generate_business_spec, existing_doc, db,
        project_name=project.name,
        project_description=project.description or "",
        requirements_json=req_json,
        clarification_qa="\n\n".join(qa_lines),
    )

    sections = ai_result.get("sections", [])
    tiptap_content = sections_to_tiptap(sections)
    plain_text = tiptap_to_text(tiptap_content)
    doc_title = ai_result.get("title", f"Business Specification — {project.name}")

    if existing_doc:
        existing_doc.approved_version_id = None
        await _invalidate_downstream(existing_doc, db)
        existing_doc.content = tiptap_content
        existing_doc.content_text = plain_text
        existing_doc.title = doc_title
        existing_doc.status = DocumentStatus.DRAFT
        existing_doc.current_version = bump_version(existing_doc.current_version)
        doc = existing_doc
    else:
        doc = SpecificationDocument(
            project_id=project_id,
            doc_type=DocumentType.BUSINESS_SPEC,
            status=DocumentStatus.DRAFT,
            title=doc_title,
            content=tiptap_content,
            content_text=plain_text,
            current_version="1.0",
        )
        db.add(doc)
        await db.flush()

    await _snapshot_version(doc, current_user.id, "AI-generated draft", db)

    project.workflow_stage = WorkflowStage.BUSINESS_SPEC
    db.add(AuditLog(
        user_id=current_user.id,
        project_id=project_id,
        action=AuditAction.GENERATE,
        entity_type="business_spec",
        entity_id=str(doc.id),
    ))
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.get("/projects/{project_id}/business-spec", response_model=DocumentOut)
async def get_business_spec(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    doc = await _find_doc(project_id, DocumentType.BUSINESS_SPEC, db)
    if not doc:
        raise HTTPException(status_code=404, detail="Business specification not yet generated")
    return DocumentOut.model_validate(doc)


# ---------------------------------------------------------------------------
# Technical Specification Generation (gated on business approval)
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/technical-spec/generate", response_model=DocumentOut)
async def generate_technical_specification(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)

    # APPROVAL GATE
    biz_doc = await _find_doc(project_id, DocumentType.BUSINESS_SPEC, db)
    if not biz_doc or biz_doc.status != DocumentStatus.APPROVED:
        raise HTTPException(
            status_code=400,
            detail="Business specification must be approved before generating technical specification.",
        )

    req_result = await db.execute(
        select(Requirement).where(Requirement.project_id == project_id).order_by(Requirement.req_id)
    )
    requirements = req_result.scalars().all()
    req_json = json.dumps(
        [{"req_id": r.req_id, "title": r.title, "description": r.description, "category": r.category.value}
         for r in requirements],
        indent=2,
    )

    clar_result = await db.execute(
        select(ClarificationQuestion).where(ClarificationQuestion.project_id == project_id, ClarificationQuestion.status == ClarificationStatus.ANSWERED)
    )
    clarifications = clar_result.scalars().all()
    qa_lines = [f"Q: {q.question}\nA: {q.answer}" for q in clarifications]

    biz_content_text = biz_doc.content_text or ""

    existing_tech = await _find_doc(project_id, DocumentType.TECHNICAL_SPEC, db)
    if existing_tech:
        existing_tech.status = DocumentStatus.PROCESSING
        await db.commit()

    ai_result = await _generate_safely(generate_technical_spec, existing_tech, db,
        project_name=project.name,
        business_spec_content=biz_content_text,
        requirements_json=req_json,
        clarification_qa="\n\n".join(qa_lines),
    )

    sections = ai_result.get("sections", [])
    tiptap_content = sections_to_tiptap(sections)
    plain_text = tiptap_to_text(tiptap_content)
    doc_title = ai_result.get("title", f"Technical Specification — {project.name}")

    if existing_tech:
        existing_tech.approved_version_id = None
        existing_tech.content = tiptap_content
        existing_tech.content_text = plain_text
        existing_tech.title = doc_title
        existing_tech.status = DocumentStatus.DRAFT
        existing_tech.current_version = bump_version(existing_tech.current_version)
        doc = existing_tech
    else:
        doc = SpecificationDocument(
            project_id=project_id,
            doc_type=DocumentType.TECHNICAL_SPEC,
            status=DocumentStatus.DRAFT,
            title=doc_title,
            content=tiptap_content,
            content_text=plain_text,
            current_version="1.0",
        )
        db.add(doc)
        await db.flush()

    version = await _snapshot_version(doc, current_user.id, "AI-generated from approved business spec", db)
    version.based_on_business_version_id = biz_doc.approved_version_id
    project.workflow_stage = WorkflowStage.TECHNICAL_SPEC
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.get("/projects/{project_id}/technical-spec", response_model=DocumentOut)
async def get_technical_spec(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    doc = await _find_doc(project_id, DocumentType.TECHNICAL_SPEC, db)
    if not doc:
        raise HTTPException(status_code=404, detail="Technical specification not yet generated")
    return DocumentOut.model_validate(doc)


# ---------------------------------------------------------------------------
# Generic document editing
# ---------------------------------------------------------------------------


@router.patch("/documents/{document_id}", response_model=DocumentOut)
async def update_document(
    document_id: uuid.UUID,
    body: DocumentUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_doc_or_404(document_id, current_user.id, db)
    if doc.status == DocumentStatus.APPROVED:
        raise HTTPException(status_code=400, detail="Approved documents are immutable. Create a new draft first.")

    if body.content is not None:
        doc.content = body.content
    if body.content_text is not None:
        doc.content_text = body.content_text
    if body.title is not None:
        doc.title = body.title
    if doc.status == DocumentStatus.APPROVED:
        doc.status = DocumentStatus.DRAFT

    doc.current_version = bump_version(doc.current_version)
    await _snapshot_version(doc, current_user.id, "User edit", db)
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


# ---------------------------------------------------------------------------
# Approval workflow
# ---------------------------------------------------------------------------


@router.post("/documents/{document_id}/approve", response_model=DocumentOut)
async def approve_document(
    document_id: uuid.UUID,
    body: DocumentApproveRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_doc_or_404(document_id, current_user.id, db)

    if doc.status not in (DocumentStatus.DRAFT, DocumentStatus.IN_REVIEW, DocumentStatus.CHANGES_REQUESTED):
        raise HTTPException(status_code=409, detail="Document is not ready for approval")

    # Create immutable version snapshot
    ver = await _snapshot_version(doc, current_user.id, "Approved version", db)
    ver.is_approved = True
    await db.flush()

    doc.status = DocumentStatus.APPROVED
    doc.approved_version_id = ver.id

    approval = DocumentApproval(
        document_id=doc.id,
        version_id=ver.id,
        approved_by_id=current_user.id,
        action="approved",
        comments=body.comments,
    )
    db.add(approval)
    db.add(AuditLog(
        user_id=current_user.id,
        project_id=doc.project_id,
        action=AuditAction.APPROVE,
        entity_type=doc.doc_type.value,
        entity_id=str(doc.id),
    ))

    # Advance workflow stage
    project_result = await db.execute(select(Project).where(Project.id == doc.project_id))
    project = project_result.scalar_one()
    if doc.doc_type == DocumentType.BUSINESS_SPEC:
        project.workflow_stage = WorkflowStage.BUSINESS_APPROVAL
    elif doc.doc_type == DocumentType.TECHNICAL_SPEC:
        project.workflow_stage = WorkflowStage.TECHNICAL_APPROVAL

    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.post("/documents/{document_id}/request-changes", response_model=DocumentOut)
async def request_document_changes(
    document_id: uuid.UUID,
    body: DocumentRequestChangesRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_doc_or_404(document_id, current_user.id, db)
    doc.approved_version_id = None
    await _invalidate_downstream(doc, db)
    doc.status = DocumentStatus.CHANGES_REQUESTED
    db.add(AuditLog(
        user_id=current_user.id,
        project_id=doc.project_id,
        action=AuditAction.REJECT,
        entity_type=doc.doc_type.value,
        entity_id=str(doc.id),
        details={"comments": body.comments},
    ))
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


# ---------------------------------------------------------------------------
# AI section improvement
# ---------------------------------------------------------------------------


@router.post("/documents/{document_id}/improve-section", response_model=SectionImproveResponse)
async def improve_document_section(
    document_id: uuid.UUID,
    body: SectionImproveRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_doc_or_404(document_id, current_user.id, db)
    result = await improve_section(
        section_content=body.section_content,
        action=body.action,
        context=body.context or "",
    )
    return SectionImproveResponse(**result)


# ---------------------------------------------------------------------------
# Version history
# ---------------------------------------------------------------------------


@router.get("/documents/{document_id}/versions", response_model=List[DocumentVersionOut])
async def list_versions(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_doc_or_404(document_id, current_user.id, db)
    result = await db.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.created_at.desc())
    )
    return [DocumentVersionOut.model_validate(v) for v in result.scalars().all()]


@router.post("/documents/{document_id}/restore-version", response_model=DocumentOut)
async def restore_version(
    document_id: uuid.UUID,
    version_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_doc_or_404(document_id, current_user.id, db)
    ver_result = await db.execute(
        select(DocumentVersion).where(
            DocumentVersion.id == version_id, DocumentVersion.document_id == document_id
        )
    )
    ver = ver_result.scalar_one_or_none()
    if not ver:
        raise HTTPException(status_code=404, detail="Version not found")

    doc.approved_version_id = None
    await _invalidate_downstream(doc, db)
    # Restore creates a new draft (does not delete history)
    doc.content = ver.content
    doc.content_text = ver.content_text
    doc.status = DocumentStatus.DRAFT
    doc.current_version = bump_version(doc.current_version)
    await _snapshot_version(doc, current_user.id, f"Restored from version {ver.version_number}", db)
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _find_doc(project_id: uuid.UUID, doc_type: DocumentType, db: AsyncSession) -> Optional[SpecificationDocument]:
    result = await db.execute(
        select(SpecificationDocument).where(
            SpecificationDocument.project_id == project_id,
            SpecificationDocument.doc_type == doc_type,
        )
    )
    return result.scalar_one_or_none()

async def _invalidate_downstream(doc, db):
    if doc.doc_type == DocumentType.BUSINESS_SPEC:
        tech = await _find_doc(doc.project_id, DocumentType.TECHNICAL_SPEC, db)
        if tech:
            tech.status = DocumentStatus.OUTDATED
            tech.approved_version_id = None


async def _generate_safely(generator, existing, db, **kwargs):
    try:
        result = await generator(**kwargs)
        sections = result.get("sections")
        if not isinstance(sections, list) or not sections or any(
            not isinstance(s, dict) or not isinstance(s.get("heading") or s.get("title"), str)
            or not isinstance(s.get("content"), str) for s in sections
        ):
            raise ValueError("Invalid generated specification sections")
        return result
    except Exception as exc:
        if existing:
            existing.status = DocumentStatus.FAILED
            existing.approved_version_id = None
            await _invalidate_downstream(existing, db)
            await db.commit()
        raise HTTPException(status_code=502, detail="Specification generation failed; retry the request") from exc

