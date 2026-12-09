"""Project CRUD endpoints."""
from __future__ import annotations

import math
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Project, ProjectStatus, User, AuditLog, AuditAction
from app.schemas import (
    MessageResponse,
    PaginationMeta,
    ProjectCreate,
    ProjectListResponse,
    ProjectOut,
    ProjectUpdate,
)
from app.utils.deps import get_current_user

router = APIRouter(prefix="/projects", tags=["projects"])


async def _get_project_or_404(project_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> Project:
    result = await db.execute(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.get("", response_model=ProjectListResponse)
async def list_projects(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[ProjectStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filters = [Project.owner_id == current_user.id]
    if status:
        filters.append(Project.status == status)
    else:
        filters.append(Project.status != ProjectStatus.DELETED)

    count_result = await db.execute(
        select(func.count()).select_from(Project).where(*filters)
    )
    total = count_result.scalar_one()

    result = await db.execute(
        select(Project)
        .where(*filters)
        .order_by(Project.updated_at.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    projects = result.scalars().all()
    return ProjectListResponse(
        projects=[ProjectOut.model_validate(p) for p in projects],
        meta=PaginationMeta(
            total=total,
            page=page,
            per_page=per_page,
            pages=max(1, math.ceil(total / per_page)),
        ),
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
async def create_project(
    body: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = Project(owner_id=current_user.id, **body.model_dump())
    db.add(project)
    db.add(
        AuditLog(
            user_id=current_user.id,
            project_id=project.id,
            action=AuditAction.CREATE,
            entity_type="project",
            entity_id=str(project.id),
            details={"name": project.name},
        )
    )
    await db.commit()
    await db.refresh(project)
    return ProjectOut.model_validate(project)


@router.get("/{project_id}", response_model=ProjectOut)
async def get_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return ProjectOut.model_validate(await _get_project_or_404(project_id, current_user.id, db))


@router.patch("/{project_id}", response_model=ProjectOut)
async def update_project(
    project_id: uuid.UUID,
    body: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    await db.commit()
    await db.refresh(project)
    return ProjectOut.model_validate(project)


@router.delete("/{project_id}", response_model=MessageResponse)
async def delete_project(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_project_or_404(project_id, current_user.id, db)
    project.status = ProjectStatus.DELETED
    await db.commit()
    return MessageResponse(message="Project deleted")
