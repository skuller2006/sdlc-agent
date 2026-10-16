"""Requirements endpoints — intake, file upload, analysis, and CRUD."""
from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.clarification_agent import generate_clarification_questions
from app.agents.requirement_agent import analyze_requirements
from app.config import settings
from app.database import get_db
from app.models import (
    ClarificationQuestion,
    ClarificationStatus,
    Project,
    Requirement,
    RequirementCategory,
    RequirementPriority,
    RequirementStatus,
    UploadedDocument,
    User,
    WorkflowStage,
)
from app.schemas import (
    ClarificationAnswerRequest,
    ClarificationApplyResponse,
    ClarificationQuestionOut,
    MessageResponse,
    RequirementAnalyzeRequest,
    RequirementCreate,
    RequirementOut,
    RequirementUpdate,
    UploadedDocumentOut,
)
from app.utils.deps import get_current_user
from app.utils.file_utils import extract_text, validate_upload

router = APIRouter(tags=["requirements"])


class SingleClarificationAnswer(BaseModel):
    answer: str


async def _get_project_or_404(project_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> Project:
    result = await db.execute(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


# ---------------------------------------------------------------------------
# Requirement analysis (text + optional file / JSON)
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/requirements/analyze")
async def analyze_project_requirements(
    project_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)

    content_type = request.headers.get("content-type", "")
    combined_text = ""
    uploaded_doc_id = None

    if "application/json" in content_type:
        try:
            body = await request.json()
            combined_text = (body.get("text_input") or body.get("raw_text") or "").strip()
        except Exception:
            combined_text = ""
    else:
        # Multipart form data
        form = await request.form()
        text_input = form.get("text_input")
        combined_text = (str(text_input) if text_input else "").strip()
        file = form.get("file")

        if file and hasattr(file, "filename") and file.filename:
            content = await file.read()
            ok, err = validate_upload(file.filename, len(content))
            if not ok:
                raise HTTPException(status_code=400, detail=err)

            upload_dir = Path(settings.UPLOAD_DIR)
            upload_dir.mkdir(parents=True, exist_ok=True)
            safe_name = f"{uuid.uuid4()}_{Path(file.filename).name}"
            dest = upload_dir / safe_name
            dest.write_bytes(content)

            extracted = extract_text(file.filename, content)
            doc = UploadedDocument(
                project_id=project_id,
                filename=safe_name,
                original_filename=file.filename,
                file_type=Path(file.filename).suffix.lower(),
                file_size_bytes=len(content),
                extracted_text=extracted,
                extraction_status="completed",
            )
            db.add(doc)
            await db.flush()
            uploaded_doc_id = doc.id
            combined_text += f"\n\n{extracted}"

    if not combined_text.strip():
        raise HTTPException(status_code=400, detail="No text or file provided")

    # Run AI agent
    ai_result = await analyze_requirements(combined_text)

    # Delete old requirements for fresh analysis
    existing = await db.execute(select(Requirement).where(Requirement.project_id == project_id))
    for req in existing.scalars().all():
        await db.delete(req)

    req_objects = []
    for item in ai_result.get("requirements", []):
        cat = _safe_enum(RequirementCategory, item.get("category", "functional"), RequirementCategory.FUNCTIONAL)
        pri = _safe_enum(RequirementPriority, item.get("priority", "medium"), RequirementPriority.MEDIUM)
        req = Requirement(
            project_id=project_id,
            uploaded_document_id=uploaded_doc_id,
            req_id=item.get("req_id", f"REQ-{len(req_objects)+1:03d}"),
            title=item.get("title", "Untitled Requirement"),
            description=item.get("description", ""),
            category=cat,
            priority=pri,
            status=RequirementStatus.EXTRACTED,
            source=item.get("source"),
            source_page=item.get("source_page"),
            confidence=item.get("confidence", 0.9),
            acceptance_criteria=item.get("acceptance_criteria"),
            assumptions=item.get("assumptions"),
            dependencies=item.get("dependencies"),
        )
        db.add(req)
        req_objects.append(req)

    # Generate clarification questions
    req_summary = "\n".join(
        f"{r.req_id}: {r.title} — {r.description}" for r in req_objects
    )
    clarification_result = await generate_clarification_questions(req_summary, [])

    # Remove old questions
    old_q = await db.execute(
        select(ClarificationQuestion).where(ClarificationQuestion.project_id == project_id)
    )
    for q in old_q.scalars().all():
        await db.delete(q)

    for i, q_data in enumerate(clarification_result.get("questions", [])):
        q = ClarificationQuestion(
            project_id=project_id,
            question=q_data.get("question", ""),
            rationale=q_data.get("rationale"),
            suggested_answers=q_data.get("suggested_answers"),
            order_index=i,
            related_req_ids=q_data.get("related_req_ids"),
        )
        db.add(q)

    # Advance workflow stage
    project.workflow_stage = WorkflowStage.CLARIFICATION
    await db.commit()

    # Refresh and return
    result = await db.execute(select(Requirement).where(Requirement.project_id == project_id))
    requirements = result.scalars().all()

    open_q = ai_result.get("open_questions", [])
    ambiguous = ai_result.get("ambiguous_items", [])
    missing = ai_result.get("missing_information", [])
    risks = ai_result.get("risks", [])

    return {
        "requirements": [RequirementOut.model_validate(r) for r in requirements],
        "open_questions_count": len(open_q),
        "ambiguous_count": len(ambiguous),
        "open_questions": open_q,
        "ambiguous_items": ambiguous,
        "missing_information": missing,
        "risks": risks,
        "message": f"Extracted {len(requirements)} requirements and generated {len(clarification_result.get('questions', []))} clarification questions.",
        "mock_mode": ai_result.get("mock", False),
    }


# ---------------------------------------------------------------------------
# Manual Requirement Creation & Listing
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/requirements", response_model=RequirementOut, status_code=status.HTTP_201_CREATED)
async def create_requirement(
    project_id: uuid.UUID,
    body: RequirementCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(select(Requirement).where(Requirement.project_id == project_id))
    existing_count = len(result.scalars().all())
    req_id = f"REQ-{(existing_count + 1):03d}"

    req = Requirement(
        project_id=project_id,
        req_id=req_id,
        title=body.title,
        description=body.description,
        category=body.category,
        priority=body.priority,
        status=RequirementStatus.CONFIRMED,
        acceptance_criteria=body.acceptance_criteria,
        assumptions=body.assumptions,
        dependencies=body.dependencies,
        notes=body.notes,
    )
    db.add(req)
    await db.commit()
    await db.refresh(req)
    return RequirementOut.model_validate(req)


@router.get("/projects/{project_id}/requirements", response_model=List[RequirementOut])
async def list_requirements(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(
        select(Requirement)
        .where(Requirement.project_id == project_id)
        .order_by(Requirement.req_id)
    )
    return [RequirementOut.model_validate(r) for r in result.scalars().all()]


@router.patch("/requirements/{requirement_id}", response_model=RequirementOut)
async def update_requirement(
    requirement_id: uuid.UUID,
    body: RequirementUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Requirement).where(Requirement.id == requirement_id))
    req = result.scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=404, detail="Requirement not found")
    await _get_project_or_404(req.project_id, current_user.id, db)

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(req, field, value)
    await db.commit()
    await db.refresh(req)
    return RequirementOut.model_validate(req)


@router.delete("/requirements/{requirement_id}", response_model=MessageResponse)
async def delete_requirement(
    requirement_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Requirement).where(Requirement.id == requirement_id))
    req = result.scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=404, detail="Requirement not found")
    await _get_project_or_404(req.project_id, current_user.id, db)
    await db.delete(req)
    await db.commit()
    return MessageResponse(message="Requirement deleted successfully")


# ---------------------------------------------------------------------------
# Uploaded Documents
# ---------------------------------------------------------------------------


@router.get("/projects/{project_id}/documents", response_model=List[UploadedDocumentOut])
async def list_project_documents(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(
        select(UploadedDocument)
        .where(UploadedDocument.project_id == project_id)
        .order_by(UploadedDocument.created_at.desc())
    )
    return [UploadedDocumentOut.model_validate(doc) for doc in result.scalars().all()]


@router.delete("/documents/{document_id}", response_model=MessageResponse)
async def delete_project_document(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(UploadedDocument).where(UploadedDocument.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    await _get_project_or_404(doc.project_id, current_user.id, db)
    try:
        file_path = Path(settings.UPLOAD_DIR) / doc.filename
        if file_path.exists():
            file_path.unlink()
    except Exception as e:
        logger.warning(f"Could not delete physical file: {e}")
    await db.delete(doc)
    await db.commit()
    return MessageResponse(message="Document deleted successfully")


# ---------------------------------------------------------------------------
# Clarifications
# ---------------------------------------------------------------------------


@router.get("/projects/{project_id}/clarifications", response_model=List[ClarificationQuestionOut])
async def list_clarifications(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(
        select(ClarificationQuestion)
        .where(ClarificationQuestion.project_id == project_id)
        .order_by(ClarificationQuestion.order_index)
    )
    return [ClarificationQuestionOut.model_validate(q) for q in result.scalars().all()]


@router.post("/projects/{project_id}/clarifications/generate", response_model=List[ClarificationQuestionOut])
async def generate_clarifications_for_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)
    req_res = await db.execute(select(Requirement).where(Requirement.project_id == project_id))
    reqs = req_res.scalars().all()
    req_summary = "\n".join(f"{r.req_id}: {r.title} — {r.description}" for r in reqs) or "General project scope."

    clarification_result = await generate_clarification_questions(req_summary, [])

    old_q = await db.execute(
        select(ClarificationQuestion).where(ClarificationQuestion.project_id == project_id)
    )
    for q in old_q.scalars().all():
        await db.delete(q)

    created_questions = []
    for i, q_data in enumerate(clarification_result.get("questions", [])):
        q = ClarificationQuestion(
            project_id=project_id,
            question=q_data.get("question", ""),
            rationale=q_data.get("rationale"),
            suggested_answers=q_data.get("suggested_answers"),
            order_index=i,
            related_req_ids=q_data.get("related_req_ids"),
        )
        db.add(q)
        created_questions.append(q)

    await db.commit()
    for q in created_questions:
        await db.refresh(q)
    return [ClarificationQuestionOut.model_validate(q) for q in created_questions]


@router.post("/projects/{project_id}/clarifications/answer", response_model=MessageResponse)
async def answer_clarifications(
    project_id: uuid.UUID,
    body: ClarificationAnswerRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    for answer_data in body.answers:
        q_id = answer_data.get("question_id")
        if not q_id:
            continue
        result = await db.execute(
            select(ClarificationQuestion).where(ClarificationQuestion.id == uuid.UUID(str(q_id)))
        )
        q = result.scalar_one_or_none()
        if q and q.project_id == project_id:
            if answer_data.get("skipped"):
                q.status = ClarificationStatus.SKIPPED
            else:
                q.answer = answer_data.get("answer", "")
                q.status = ClarificationStatus.ANSWERED
                q.answered_at = datetime.now(timezone.utc)
    await db.commit()
    return MessageResponse(message="Answers saved")


@router.post("/clarifications/{question_id}/answer", response_model=ClarificationQuestionOut)
async def answer_single_clarification(
    question_id: uuid.UUID,
    body: SingleClarificationAnswer,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(ClarificationQuestion).where(ClarificationQuestion.id == question_id))
    q = result.scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=404, detail="Clarification question not found")
    await _get_project_or_404(q.project_id, current_user.id, db)

    q.answer = body.answer
    q.status = ClarificationStatus.ANSWERED
    q.answered_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(q)
    return ClarificationQuestionOut.model_validate(q)


@router.post("/projects/{project_id}/clarifications/apply-to-requirements", response_model=ClarificationApplyResponse)
async def apply_clarifications_to_requirements(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)

    # Fetch answered clarification questions
    q_result = await db.execute(
        select(ClarificationQuestion).where(
            ClarificationQuestion.project_id == project_id,
            ClarificationQuestion.status == ClarificationStatus.ANSWERED,
        )
    )
    answered_questions = q_result.scalars().all()

    req_result = await db.execute(
        select(Requirement).where(Requirement.project_id == project_id)
    )
    all_reqs = req_result.scalars().all()
    req_map = {r.req_id: r for r in all_reqs}

    updated_count = 0
    for q in answered_questions:
        related = q.related_req_ids or []
        for rid in related:
            if rid in req_map:
                req = req_map[rid]
                req.status = RequirementStatus.CLARIFIED
                clarification_note = f"[Clarified]: {q.question} -> {q.answer}"
                if req.notes:
                    if clarification_note not in req.notes:
                        req.notes = f"{req.notes}\n{clarification_note}"
                else:
                    req.notes = clarification_note
                updated_count += 1

    # Advance workflow stage to business_spec if still in requirements or clarification
    if project.workflow_stage in (WorkflowStage.REQUIREMENTS, WorkflowStage.CLARIFICATION):
        project.workflow_stage = WorkflowStage.BUSINESS_SPEC

    await db.commit()

    reloaded = await db.execute(
        select(Requirement).where(Requirement.project_id == project_id).order_by(Requirement.req_id)
    )
    return ClarificationApplyResponse(
        message=f"Applied {len(answered_questions)} clarification answers to {updated_count} requirements. Advanced to Business Specification stage.",
        updated_count=updated_count,
        requirements=[RequirementOut.model_validate(r) for r in reloaded.scalars().all()],
    )


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _safe_enum(enum_cls, value, default):
    try:
        return enum_cls(value)
    except (ValueError, KeyError):
        return default
