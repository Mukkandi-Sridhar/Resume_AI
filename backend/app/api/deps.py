from datetime import datetime, timezone

from fastapi import Header, HTTPException, Request

from app.core.config import get_settings
from app.core.security import decode_token
from app.repositories.firebase_repository import firebase_repository
from app.schemas.auth import AuthUser


async def get_current_user(
    request: Request,
) -> AuthUser:
    settings = get_settings()
    token = request.cookies.get("ra_access_token")
    if not token and settings.app_env != "production":
        dev_email = request.headers.get("x-dev-login-email")
        if dev_email:
            user = await firebase_repository.get_user_by_email(dev_email.strip().lower())
            if not user:
                user = await firebase_repository.create_user(
                    dev_email.strip().lower(),
                    request.headers.get("x-dev-login-name"),
                )
            request.state.user_id = str(user["id"])
            return AuthUser(id=user["id"], email=user["email"], full_name=user.get("full_name"))

    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")

    try:
        payload = decode_token(settings, token, "access")
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid access token") from exc
    user_id = payload.get("sub")
    session_id = payload.get("sid")
    if not user_id or not session_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    session = await firebase_repository.get_session(session_id=str(session_id), user_id=str(user_id))
    if not session or session.get("revoked_at") is not None:
        raise HTTPException(status_code=401, detail="Session expired")
    expires_at = session.get("expires_at")
    if isinstance(expires_at, datetime) and expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user = await firebase_repository.get_user(str(user_id))
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    request.state.user_id = str(user["id"])
    return AuthUser(id=user["id"], email=user["email"], full_name=user.get("full_name"))


async def require_csrf(
    request: Request,
    x_csrf_token: str | None = Header(default=None),
) -> None:
    token = request.cookies.get("ra_access_token")
    settings = get_settings()
    if not token and settings.app_env != "production":
        dev_email = request.headers.get("x-dev-login-email")
        if dev_email:
            return
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        payload = decode_token(settings, token, "access")
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid access token") from exc
    expected = payload.get("csrf")
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and (not x_csrf_token or x_csrf_token != expected):
        raise HTTPException(status_code=403, detail="Invalid CSRF token")
