from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.common import AppBaseModel
from app.schemas.resume import ResumeDocument, ResumeSectionStates


class InterviewAction(StrEnum):
    ASK_QUESTION = "ask_question"
    UPDATE_RESUME = "update_resume"
    WARNING = "warning"


class AnalysisPayload(AppBaseModel):
    impact_score: float = 0.0
    clarity_score: float = 0.0
    missing_fields: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)

    @field_validator("impact_score", "clarity_score")
    @classmethod
    def clamp_scores(cls, value: float) -> float:
        return max(0.0, min(10.0, round(float(value), 2)))


class ChatMessageRequest(AppBaseModel):
    resume_id: UUID
    user_message: str = ""
    active_section: str | None = None
    local_updated_at: datetime | None = None
    client_version_number: int | None = None


class ChatMessageResponse(AppBaseModel):
    action: InterviewAction
    question: str
    updates: dict[str, Any]
    analysis: AnalysisPayload
    section_state: ResumeSectionStates
    resume: ResumeDocument
    version_number: int
    updated_section: str | None = None
    request_id: str


class ChatHistoryMessage(AppBaseModel):
    role: str
    content: str
    section: str | None = None
    created_at: datetime


class ChatHistoryResponse(AppBaseModel):
    resume_id: UUID
    messages: list[ChatHistoryMessage]

