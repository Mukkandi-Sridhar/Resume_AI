from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AppBaseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ApiError(AppBaseModel):
    error: str
    details: dict[str, Any] | None = None


class VersionSnapshot(AppBaseModel):
    version_id: UUID
    resume_id: UUID
    timestamp: datetime
    diff: dict[str, Any]
    full_snapshot: dict[str, Any]

