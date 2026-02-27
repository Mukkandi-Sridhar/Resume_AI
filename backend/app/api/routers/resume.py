from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.api.deps import get_current_user, require_csrf
from app.schemas.auth import AuthUser
from app.schemas.common import VersionSnapshot
from app.schemas.resume import (
    ResumeResponse,
    ResumeSessionItem,
    ResumeSessionsResponse,
    ResumeUpdateRequest,
    ResumeUpdateResponse,
)
from app.services.resume_service import resume_service

router = APIRouter(prefix="/api/resume", tags=["resume"])


class ResumeUndoRequest(BaseModel):
    resume_id: UUID
    version_id: UUID | None = None


class ResumeUndoResponse(BaseModel):
    resume_id: UUID
    version_id: UUID
    version_number: int
    resume: dict
    section_state: dict


class ResumeVersionsResponse(BaseModel):
    resume_id: UUID
    versions: list[VersionSnapshot]


@router.get("", response_model=ResumeResponse)
async def get_resume(
    resume_id: UUID | None = Query(default=None),
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeResponse:
    from app.repositories.firebase_repository import firebase_repository
    user = await firebase_repository.get_user(str(current_user.id))
    target_role = user.get("target_role") if user else None
    years_experience = user.get("years_experience") if user else None

    resume = await resume_service.get_or_create_resume(
        str(current_user.id),
        str(resume_id) if resume_id else None,
        target_role=target_role,
        years_experience=years_experience,
    )
    resume_doc, section_state = resume_service.to_public_resume(resume)
    return ResumeResponse(
        resume_id=UUID(resume.id),
        version_number=resume.current_version_number,
        updated_at=resume.updated_at or datetime.now(timezone.utc),
        resume=resume_doc,
        section_state=section_state,
    )


@router.post("/update", response_model=ResumeUpdateResponse, dependencies=[Depends(require_csrf)])
async def update_resume(
    payload: ResumeUpdateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeUpdateResponse:
    resume = await resume_service.load_resume(str(current_user.id), str(payload.resume_id))
    updated, version = await resume_service.apply_manual_update(
        resume=resume,
        user_id=str(current_user.id),
        updates=payload.updates,
    )
    resume_doc, section_state = resume_service.to_public_resume(updated)
    return ResumeUpdateResponse(
        resume_id=UUID(updated.id),
        version_id=UUID(version.id),
        version_number=updated.current_version_number,
        resume=resume_doc,
        section_state=section_state,
    )


@router.post("/undo", response_model=ResumeUndoResponse, dependencies=[Depends(require_csrf)])
async def undo_resume(
    payload: ResumeUndoRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeUndoResponse:
    resume = await resume_service.load_resume(str(current_user.id), str(payload.resume_id))
    updated, version = await resume_service.undo(
        resume=resume,
        user_id=str(current_user.id),
        target_version_id=str(payload.version_id) if payload.version_id else None,
    )
    resume_doc, section_state = resume_service.to_public_resume(updated)
    return ResumeUndoResponse(
        resume_id=UUID(updated.id),
        version_id=UUID(version.id),
        version_number=updated.current_version_number,
        resume=resume_doc.model_dump(),
        section_state=section_state.model_dump(),
    )


@router.get("/versions", response_model=ResumeVersionsResponse)
async def get_versions(
    resume_id: UUID,
    limit: int = Query(default=20, ge=1, le=200),
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeVersionsResponse:
    versions = await resume_service.list_versions(str(current_user.id), str(resume_id), limit=limit)
    return ResumeVersionsResponse(
        resume_id=resume_id,
        versions=[
            VersionSnapshot(
                version_id=UUID(v.id),
                resume_id=UUID(v.resume_id),
                timestamp=v.created_at or datetime.now(timezone.utc),
                diff=v.diff,
                full_snapshot=v.full_snapshot,
            )
            for v in versions
        ],
    )


@router.get("/sessions", response_model=ResumeSessionsResponse)
async def get_resume_sessions(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeSessionsResponse:
    sessions = await resume_service.list_resume_sessions(str(current_user.id), limit=limit)
    return ResumeSessionsResponse(
        sessions=[
            ResumeSessionItem(
                resume_id=UUID(session.resume_id),
                title=session.title,
                target_role=session.target_role,
                version_number=session.version_number,
                updated_at=session.updated_at,
                created_at=session.created_at,
                section_state=session.section_states,
                completion_percent=session.completion_percent,
            )
            for session in sessions
        ]
    )
