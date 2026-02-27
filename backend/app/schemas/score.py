from uuid import UUID

from app.schemas.common import AppBaseModel


class ScoreDimension(AppBaseModel):
    impact: float
    clarity: float
    ats: float
    seniority: float


class ResumeScoreResponse(AppBaseModel):
    resume_id: UUID
    overall: ScoreDimension
    section_scores: dict[str, ScoreDimension]

