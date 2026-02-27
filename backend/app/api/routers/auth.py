import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from firebase_admin import auth as firebase_auth

from app.api.deps import get_current_user, require_csrf
from app.core.config import get_settings
from app.core.security import create_token, decode_token, generate_csrf_token, hash_token
from app.repositories.firebase_repository import firebase_repository
from app.schemas.auth import AuthUser, TokenPairResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


class DevLoginRequest(BaseModel):
    email: EmailStr
    full_name: str | None = Field(default=None, max_length=200)


class FirebaseLoginRequest(BaseModel):
    id_token: str = Field(min_length=10)


def _set_auth_cookies(
    response: Response,
    *,
    access_token: str,
    refresh_token: str,
    settings,
) -> None:
    response.set_cookie(
        key="ra_access_token",
        value=access_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.jwt_access_ttl_seconds,
    )
    response.set_cookie(
        key="ra_refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.jwt_refresh_ttl_seconds,
    )


@router.post("/dev-login", response_model=TokenPairResponse)
async def dev_login(
    payload: DevLoginRequest,
    response: Response,
    request: Request,
) -> TokenPairResponse:
    settings = get_settings()
    if settings.app_env == "production":
        raise HTTPException(status_code=404, detail="Endpoint not available")

    user = await firebase_repository.get_user_by_email(payload.email)
    if not user:
        user = await firebase_repository.create_user(payload.email, payload.full_name)

    csrf_token = generate_csrf_token()
    session_id = str(uuid.uuid4())
    refresh_token_plain, refresh_exp = create_token(
        settings=settings,
        token_type="refresh",
        subject=str(user["id"]),
        session_id=session_id,
        csrf_token=csrf_token,
    )
    access_token_plain, access_exp = create_token(
        settings=settings,
        token_type="access",
        subject=str(user["id"]),
        session_id=session_id,
        csrf_token=csrf_token,
    )

    await firebase_repository.create_session(
        {
            "id": session_id,
            "user_id": str(user["id"]),
            "refresh_token_hash": hash_token(refresh_token_plain),
            "csrf_token": csrf_token,
            "ip_address": request.client.host if request.client else None,
            "user_agent": request.headers.get("user-agent"),
            "expires_at": refresh_exp,
            "revoked_at": None,
            "created_at": datetime.now(timezone.utc),
        }
    )

    _set_auth_cookies(response, access_token=access_token_plain, refresh_token=refresh_token_plain, settings=settings)
    return TokenPairResponse(
        access_token_expires_at=access_exp,
        refresh_token_expires_at=refresh_exp,
        csrf_token=csrf_token,
        user=AuthUser(id=user["id"], email=user["email"], full_name=user.get("full_name")),
    )


@router.post("/firebase-login", response_model=TokenPairResponse)
async def firebase_login(
    payload: FirebaseLoginRequest,
    response: Response,
    request: Request,
) -> TokenPairResponse:
    settings = get_settings()
    
    # Ensure Firebase App is initialized before verify_id_token is called
    from app.firebase.client import get_firestore_client
    get_firestore_client()
    
    try:
        decoded = firebase_auth.verify_id_token(payload.id_token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid Firebase ID token") from exc

    email = str(decoded.get("email", "")).strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Firebase token missing email")
    full_name = decoded.get("name")

    user = await firebase_repository.get_user_by_email(email)
    if not user:
        user = await firebase_repository.create_user(email, full_name)

    csrf_token = generate_csrf_token()
    session_id = str(uuid.uuid4())
    refresh_token_plain, refresh_exp = create_token(
        settings=settings,
        token_type="refresh",
        subject=str(user["id"]),
        session_id=session_id,
        csrf_token=csrf_token,
    )
    access_token_plain, access_exp = create_token(
        settings=settings,
        token_type="access",
        subject=str(user["id"]),
        session_id=session_id,
        csrf_token=csrf_token,
    )

    await firebase_repository.create_session(
        {
            "id": session_id,
            "user_id": str(user["id"]),
            "refresh_token_hash": hash_token(refresh_token_plain),
            "csrf_token": csrf_token,
            "ip_address": request.client.host if request.client else None,
            "user_agent": request.headers.get("user-agent"),
            "expires_at": refresh_exp,
            "revoked_at": None,
            "created_at": datetime.now(timezone.utc),
        }
    )

    _set_auth_cookies(response, access_token=access_token_plain, refresh_token=refresh_token_plain, settings=settings)
    return TokenPairResponse(
        access_token_expires_at=access_exp,
        refresh_token_expires_at=refresh_exp,
        csrf_token=csrf_token,
        user=AuthUser(id=user["id"], email=user["email"], full_name=user.get("full_name")),
    )


@router.get("/me", response_model=AuthUser)
async def me(current_user: AuthUser = Depends(get_current_user)) -> AuthUser:
    return current_user


@router.post("/refresh", response_model=TokenPairResponse, dependencies=[Depends(require_csrf)])
async def refresh(
    response: Response,
    request: Request,
) -> TokenPairResponse:
    settings = get_settings()
    refresh_token = request.cookies.get("ra_refresh_token")
    if not refresh_token:
        raise HTTPException(status_code=401, detail="Missing refresh token")

    try:
        payload = decode_token(settings, refresh_token, "refresh")
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid refresh token") from exc
    user_id = payload.get("sub")
    session_id = payload.get("sid")
    csrf_token = payload.get("csrf")
    if not user_id or not session_id or not csrf_token:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    user_id = str(user_id)
    session_id = str(session_id)

    session = await firebase_repository.get_session(session_id=session_id, user_id=user_id)
    if not session or session.get("refresh_token_hash") != hash_token(refresh_token):
        raise HTTPException(status_code=401, detail="Refresh token invalid")

    expires_at = session.get("expires_at")
    if isinstance(expires_at, datetime) and expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Refresh token expired")

    new_csrf = generate_csrf_token()
    new_refresh, refresh_exp = create_token(
        settings=settings,
        token_type="refresh",
        subject=user_id,
        session_id=session_id,
        csrf_token=new_csrf,
    )
    new_access, access_exp = create_token(
        settings=settings,
        token_type="access",
        subject=user_id,
        session_id=session_id,
        csrf_token=new_csrf,
    )

    await firebase_repository.update_session(
        session_id=session_id,
        updates={
            "refresh_token_hash": hash_token(new_refresh),
            "csrf_token": new_csrf,
            "expires_at": refresh_exp,
            "updated_at": datetime.now(timezone.utc),
        },
    )

    user = await firebase_repository.get_user(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    _set_auth_cookies(response, access_token=new_access, refresh_token=new_refresh, settings=settings)
    return TokenPairResponse(
        access_token_expires_at=access_exp,
        refresh_token_expires_at=refresh_exp,
        csrf_token=new_csrf,
        user=AuthUser(id=user["id"], email=user["email"], full_name=user.get("full_name")),
    )


@router.post("/logout", dependencies=[Depends(require_csrf)])
async def logout(
    response: Response,
    request: Request,
) -> dict[str, str]:
    settings = get_settings()
    refresh_token = request.cookies.get("ra_refresh_token")
    if refresh_token:
        try:
            payload = decode_token(settings, refresh_token, "refresh")
            session_id = payload.get("sid")
            user_id = payload.get("sub")
            if session_id and user_id:
                session = await firebase_repository.get_session(session_id=str(session_id), user_id=str(user_id))
                if session:
                    await firebase_repository.revoke_session(str(session_id))
        except Exception:
            pass

    response.delete_cookie("ra_access_token")
    response.delete_cookie("ra_refresh_token")
    return {"status": "ok"}


@router.get("/oauth/{provider}/start")
async def oauth_start(provider: str) -> dict[str, str]:
    raise HTTPException(
        status_code=501,
        detail=(
            f"OAuth provider '{provider}' endpoint is scaffolded but not wired. "
            "Default in this repo is /api/auth/dev-login for local development."
        ),
    )


@router.get("/oauth/{provider}/callback")
async def oauth_callback(provider: str) -> dict[str, str]:
    raise HTTPException(
        status_code=501,
        detail=(
            f"OAuth callback for '{provider}' is scaffolded but not wired. "
            "Provide provider credentials and callback exchange implementation before production."
        ),
    )
