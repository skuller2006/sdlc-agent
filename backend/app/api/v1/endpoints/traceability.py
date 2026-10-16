"""Traceability, change impact, validation, and export endpoints."""
from __future__ import annotations

import csv
import io
import json
import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.impact_agent import analyze_change_impact
from app.database import get_db
from app.models import (
    ChangeImpactReport,
    DocumentType,
    Project,
    Requirement,
    SpecificationDocument,
    TraceabilityLink,
    User,
)
from app.schemas import (
    AnalyzeImpactRequest,
    ChangeImpactReportOut,
    MessageResponse,
    TraceabilityLinkOut,
    ValidationResult,
)
from app.utils.deps import get_current_user
from app.utils.doc_utils import tiptap_to_text

router = APIRouter(tags=["traceability"])


async def _get_project_or_404(project_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> Project:
    result = await db.execute(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


# ---------------------------------------------------------------------------
# Traceability
# ---------------------------------------------------------------------------


@router.get("/projects/{project_id}/traceability", response_model=List[TraceabilityLinkOut])
async def get_traceability(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(
        select(TraceabilityLink).where(TraceabilityLink.project_id == project_id)
    )
    links = result.scalars().all()

    # Auto-generate traceability from requirements if none exist yet
    if not links:
        req_result = await db.execute(
            select(Requirement).where(Requirement.project_id == project_id).order_by(Requirement.req_id)
        )
        requirements = req_result.scalars().all()
        for i, req in enumerate(requirements, start=1):
            link = TraceabilityLink(
                project_id=project_id,
                requirement_id=req.id,
                req_identifier=req.req_id,
                business_ref=f"BR-{i:03d}",
                technical_ref=None,
                test_case_ref=None,
                acceptance_criteria=req.acceptance_criteria,
                coverage_status="partial" if req.acceptance_criteria else "none",
            )
            db.add(link)
        await db.commit()
        result2 = await db.execute(
            select(TraceabilityLink).where(TraceabilityLink.project_id == project_id)
        )
        links = result2.scalars().all()

    return [TraceabilityLinkOut.model_validate(l) for l in links]


@router.get("/projects/{project_id}/traceability/export")
async def export_traceability_csv(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)
    result = await db.execute(
        select(TraceabilityLink).where(TraceabilityLink.project_id == project_id)
    )
    links = result.scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Requirement ID", "Business Ref", "Technical Ref", "Test Case Ref",
        "Acceptance Criteria", "Coverage Status", "Notes"
    ])
    for link in links:
        writer.writerow([
            link.req_identifier or "",
            link.business_ref or "",
            link.technical_ref or "",
            link.test_case_ref or "",
            (link.acceptance_criteria or "").replace("\n", " "),
            link.coverage_status,
            link.notes or "",
        ])

    output.seek(0)
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode()),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="traceability_{project.name}.csv"'},
    )


# ---------------------------------------------------------------------------
# Change Impact Analysis
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/analyze-impact", response_model=ChangeImpactReportOut)
async def analyze_impact(
    project_id: uuid.UUID,
    body: AnalyzeImpactRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)

    req_result = await db.execute(select(Requirement).where(Requirement.id == body.requirement_id))
    req = req_result.scalar_one_or_none()
    if not req or req.project_id != project_id:
        raise HTTPException(status_code=404, detail="Requirement not found")

    # Get context from existing specs
    biz_doc = await _find_doc(project_id, DocumentType.BUSINESS_SPEC, db)
    tech_doc = await _find_doc(project_id, DocumentType.TECHNICAL_SPEC, db)

    biz_summary = (biz_doc.content_text or "")[:3000] if biz_doc else "No business spec yet."
    tech_summary = (tech_doc.content_text or "")[:3000] if tech_doc else "No technical spec yet."

    ai_result = await analyze_change_impact(
        original_requirement=body.original_value or req.description,
        updated_requirement=body.new_value or body.change_description,
        change_description=body.change_description,
        business_spec_summary=biz_summary,
        technical_spec_summary=tech_summary,
    )

    report = ChangeImpactReport(
        project_id=project_id,
        changed_requirement_id=body.requirement_id,
        change_description=body.change_description,
        original_value=body.original_value,
        new_value=body.new_value,
        impact_analysis=ai_result,
        status="pending_review",
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return ChangeImpactReportOut.model_validate(report)


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------


@router.post("/projects/{project_id}/validate", response_model=ValidationResult)
async def validate_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_project_or_404(project_id, current_user.id, db)

    issues = []
    warnings = []
    info = []

    # Check requirements
    req_result = await db.execute(
        select(Requirement).where(Requirement.project_id == project_id)
    )
    requirements = req_result.scalars().all()
    if not requirements:
        issues.append({"type": "missing_requirements", "message": "No requirements found. Run requirement analysis."})

    # Check for duplicate req_ids
    req_ids = [r.req_id for r in requirements]
    duplicates = {r for r in req_ids if req_ids.count(r) > 1}
    for dup in duplicates:
        issues.append({"type": "duplicate_req_id", "message": f"Duplicate requirement ID: {dup}"})

    # Check for missing acceptance criteria
    missing_ac = [r.req_id for r in requirements if not r.acceptance_criteria]
    if missing_ac:
        warnings.append({"type": "missing_acceptance_criteria", "message": f"Requirements without acceptance criteria: {', '.join(missing_ac)}"})

    # Check business spec
    biz_doc = await _find_doc(project_id, DocumentType.BUSINESS_SPEC, db)
    if not biz_doc:
        warnings.append({"type": "no_business_spec", "message": "Business specification not yet generated."})

    # Check tech spec consistency
    tech_doc = await _find_doc(project_id, DocumentType.TECHNICAL_SPEC, db)
    if biz_doc and biz_doc.status.value == "approved" and not tech_doc:
        info.append("Business spec approved. Technical specification can now be generated.")

    if biz_doc and biz_doc.status.value != "approved" and tech_doc:
        warnings.append({"type": "tech_spec_without_approval", "message": "Technical spec exists but business spec is not approved."})

    return ValidationResult(
        valid=len(issues) == 0,
        issues=issues,
        warnings=warnings,
        info=info,
    )


# ---------------------------------------------------------------------------
# Export (PDF / DOCX)
# ---------------------------------------------------------------------------


@router.post("/documents/{document_id}/export")
async def export_document(
    document_id: uuid.UUID,
    format: str = "pdf",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.utils.deps import get_current_user

    result = await db.execute(
        select(SpecificationDocument).where(SpecificationDocument.id == document_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    await _get_project_or_404(doc.project_id, current_user.id, db)

    plain_text = doc.content_text or tiptap_to_text(doc.content) or "Empty document."
    doc_title = doc.title or "Specification Document"

    if format == "docx":
        return _export_docx(doc_title, plain_text, doc)
    else:
        return _export_pdf(doc_title, plain_text, doc)


def _export_pdf(title: str, text: str, doc: SpecificationDocument) -> StreamingResponse:
    try:
        from weasyprint import HTML  # type: ignore

        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
  body {{ font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }}
  h1 {{ color: #1a1a2e; border-bottom: 2px solid #4f46e5; padding-bottom: 8px; }}
  h2 {{ color: #2d2d5e; margin-top: 24px; }}
  p {{ margin: 8px 0; }}
  .meta {{ color: #666; font-size: 0.9em; margin-bottom: 24px; }}
</style>
</head>
<body>
<h1>{title}</h1>
<div class="meta">
  Version: {doc.current_version} | Status: {doc.status.value} | Generated: {doc.updated_at}
</div>
{_text_to_html(text)}
</body>
</html>"""
        pdf_bytes = HTML(string=html_content).write_pdf()
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{title}.pdf"'},
        )
    except ImportError:
        # Fallback: return plain text as PDF placeholder
        content = f"PDF EXPORT — {title}\n\nVersion: {doc.current_version}\nStatus: {doc.status.value}\n\n{text}"
        return StreamingResponse(
            io.BytesIO(content.encode()),
            media_type="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{title}.txt"'},
        )


def _export_docx(title: str, text: str, doc: SpecificationDocument) -> StreamingResponse:
    try:
        import docx
        from docx.shared import Pt

        document = docx.Document()
        document.add_heading(title, 0)
        document.add_paragraph(
            f"Version: {doc.current_version} | Status: {doc.status.value}"
        )
        document.add_paragraph("")
        for line in text.split("\n"):
            line = line.strip()
            if not line:
                continue
            if line.startswith("# "):
                document.add_heading(line[2:], 1)
            elif line.startswith("## "):
                document.add_heading(line[3:], 2)
            elif line.startswith("### "):
                document.add_heading(line[4:], 3)
            elif line.startswith("• "):
                document.add_paragraph(line[2:], style="List Bullet")
            else:
                document.add_paragraph(line)

        buf = io.BytesIO()
        document.save(buf)
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{title}.docx"'},
        )
    except ImportError:
        raise HTTPException(status_code=500, detail="python-docx not installed. Cannot export DOCX.")


def _text_to_html(text: str) -> str:
    import html as html_module

    lines = text.split("\n")
    out = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        escaped = html_module.escape(line)
        if line.startswith("# "):
            out.append(f"<h1>{html_module.escape(line[2:])}</h1>")
        elif line.startswith("## "):
            out.append(f"<h2>{html_module.escape(line[3:])}</h2>")
        elif line.startswith("### "):
            out.append(f"<h3>{html_module.escape(line[4:])}</h3>")
        else:
            out.append(f"<p>{escaped}</p>")
    return "\n".join(out)


async def _find_doc(project_id, doc_type, db):
    result = await db.execute(
        select(SpecificationDocument).where(
            SpecificationDocument.project_id == project_id,
            SpecificationDocument.doc_type == doc_type,
        )
    )
    return result.scalar_one_or_none()
