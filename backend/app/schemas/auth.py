from datetime import datetime
from uuid import UUID

from app.schemas.common import AppBaseModel


class AuthUser(AppBaseModel):
    id: UUID
    email: str
    full_name: str | None = None


class TokenPairResponse(AppBaseModel):
    access_token_expires_at: datetime
    refresh_token_expires_at: datetime
    csrf_token: str
    user: AuthUser

