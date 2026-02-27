import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from jose import JWTError, jwt

from app.core.config import Settings


TokenType = Literal["access", "refresh"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def create_token(
    settings: Settings,
    token_type: TokenType,
    subject: str,
    session_id: str,
    csrf_token: str,
) -> tuple[str, datetime]:
    ttl = settings.jwt_access_ttl_seconds if token_type == "access" else settings.jwt_refresh_ttl_seconds
    expires_at = _now() + timedelta(seconds=ttl)
    secret = settings.jwt_access_secret if token_type == "access" else settings.jwt_refresh_secret

    payload: dict[str, Any] = {
        "sub": subject,
        "sid": session_id,
        "csrf": csrf_token,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "typ": token_type,
        "iat": int(_now().timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256"), expires_at


def decode_token(settings: Settings, token: str, token_type: TokenType) -> dict[str, Any]:
    secret = settings.jwt_access_secret if token_type == "access" else settings.jwt_refresh_secret
    try:
        return jwt.decode(
            token,
            secret,
            audience=settings.jwt_audience,
            issuer=settings.jwt_issuer,
            algorithms=["HS256"],
            options={"require_sub": True, "require_exp": True},
        )
    except JWTError as exc:
        raise ValueError("Invalid token") from exc

