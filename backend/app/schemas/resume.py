from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import Field

from app.schemas.common import AppBaseModel


class SectionStateEnum(StrEnum):
    EMPTY = "EMPTY"
    COLLECTING = "COLLECTING"
    DRAFTED = "DRAFTED"
    REFINED = "REFINED"
    FINAL = "FINAL"


class ProjectEntry(AppBaseModel):
    id: str
    name: str
    problem: str = ""
    solution: str = ""
    tech_stack: list[str] = Field(default_factory=list)
    impact_metrics: list[str] = Field(default_factory=list)
    role: str = ""
    bullets: list[str] = Field(default_factory=list)


class ExperienceEntry(AppBaseModel):
    id: str
    company: str
    title: str
    start_date: str = ""
    end_date: str = ""
    location: str = ""
    bullets: list[str] = Field(default_factory=list)


class EducationEntry(AppBaseModel):
    id: str
    institution: str
    degree: str
    field: str = ""
    start_date: str = ""
    end_date: str = ""
    details: list[str] = Field(default_factory=list)


class CertificationEntry(AppBaseModel):
    id: str
    name: str
    issuer: str = ""
    year: str = ""


class InvolvementEntry(AppBaseModel):
    id: str
    role: str
    organization: str
    bullets: list[str] = Field(default_factory=list)


class ContactInfo(AppBaseModel):
    full_name: str = ""
    email: str = ""
    linkedin: str = ""
    github: str = ""
    location: str = ""


class ResumeMetadata(AppBaseModel):
    target_role: str | None = None
    years_experience: int | None = None
    location: str | None = None
    phone: str | None = None
    email: str | None = None
    template_id: str | None = None
    extras: dict[str, Any] = Field(default_factory=dict)


class ResumeDocument(AppBaseModel):
    contact: ContactInfo = Field(default_factory=ContactInfo)
    summary: str = ""
    experience: list[ExperienceEntry] = Field(default_factory=list)
    projects: list[ProjectEntry] = Field(default_factory=list)
    education: list[EducationEntry] = Field(default_factory=list)
    certifications: list[CertificationEntry] = Field(default_factory=list)
    involvement: list[InvolvementEntry] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    metadata: ResumeMetadata = Field(default_factory=ResumeMetadata)


class ResumeSectionStates(AppBaseModel):
    contact: SectionStateEnum = SectionStateEnum.EMPTY
    summary: SectionStateEnum = SectionStateEnum.EMPTY
    experience: SectionStateEnum = SectionStateEnum.EMPTY
    projects: SectionStateEnum = SectionStateEnum.EMPTY
    education: SectionStateEnum = SectionStateEnum.EMPTY
    certifications: SectionStateEnum = SectionStateEnum.EMPTY
    involvement: SectionStateEnum = SectionStateEnum.EMPTY
    skills: SectionStateEnum = SectionStateEnum.EMPTY


class ResumeResponse(AppBaseModel):
    resume_id: UUID
    version_number: int
    updated_at: datetime | None = None
    resume: ResumeDocument
    section_state: ResumeSectionStates


class ResumeUpdateRequest(AppBaseModel):
    resume_id: UUID
    updates: dict[str, Any]


class ResumeUpdateResponse(AppBaseModel):
    resume_id: UUID
    version_id: UUID
    version_number: int
    resume: ResumeDocument
    section_state: ResumeSectionStates


class ResumeSessionItem(AppBaseModel):
    resume_id: UUID
    title: str
    target_role: str | None = None
    version_number: int
    updated_at: datetime | None = None
    created_at: datetime | None = None
    section_state: ResumeSectionStates
    completion_percent: int = 0


class ResumeSessionsResponse(AppBaseModel):
    sessions: list[ResumeSessionItem]
