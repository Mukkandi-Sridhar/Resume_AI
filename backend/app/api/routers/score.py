from datetime import datetime, timezone
from time import perf_counter

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.deps import get_current_user
from app.repositories.firebase_repository import firebase_repository
from app.schemas.auth import AuthUser
from app.schemas.score import ResumeScoreResponse
from app.services.analytics_service import analytics_service
from app.services.scoring_service import scoring_service

router = APIRouter(tags=["score"])


@router.get("/api/score", response_model=ResumeScoreResponse)
async def get_score(
    resume_id: str,
    request: Request,
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeScoreResponse:
    started = perf_counter()
    resume = await firebase_repository.get_resume(resume_id=resume_id, user_id=str(current_user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    scored = scoring_service.score_resume(str(resume_id), resume.get("resume_data") or {})
    await firebase_repository.create_score(
        {
            "resume_id": str(resume_id),
            "user_id": str(current_user.id),
            "impact": scored.overall.impact,
            "clarity": scored.overall.clarity,
            "ats": scored.overall.ats,
            "seniority": scored.overall.seniority,
            "section_scores": {k: v.model_dump() for k, v in scored.section_scores.items()},
            "created_at": datetime.now(timezone.utc),
        }
    )
    await analytics_service.track(
        event_name="score_generated",
        request_id=request.state.request_id,
        user_id=str(current_user.id),
        resume_id=str(resume_id),
        latency_ms=int((perf_counter() - started) * 1000),
        tokens_used=0,
        payload={
            "overall_ats": scored.overall.ats,
            "overall_impact": scored.overall.impact,
            "overall_clarity": scored.overall.clarity,
        },
    )
    return scored


@router.post("/api/recruiter-scan", response_model=ResumeScoreResponse)
async def recruiter_scan(
    resume_id: str,
    request: Request,
    current_user: AuthUser = Depends(get_current_user),
) -> ResumeScoreResponse:
    return await get_score(resume_id=resume_id, request=request, current_user=current_user)

