from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.schemas.common import AppBaseModel


class UserProfileResponse(AppBaseModel):
    id: UUID
    email: str
    full_name: str | None = None
    avatar_url: str | None = None
    headline: str | None = None
    location: str | None = None
    years_experience: int | None = None
    target_role: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class UserProfileUpdateRequest(AppBaseModel):
    full_name: str | None = Field(default=None, max_length=200)
    headline: str | None = Field(default=None, max_length=220)
    location: str | None = Field(default=None, max_length=120)
    years_experience: int | None = Field(default=None, ge=0, le=60)
    target_role: str | None = Field(default=None, max_length=120)
