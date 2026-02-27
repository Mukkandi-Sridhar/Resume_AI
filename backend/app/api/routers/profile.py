from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user, require_csrf
from app.repositories.firebase_repository import firebase_repository
from app.schemas.auth import AuthUser
from app.schemas.profile import UserProfileResponse, UserProfileUpdateRequest

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _to_profile_response(user: dict) -> UserProfileResponse:
    return UserProfileResponse(
        id=user["id"],
        email=user.get("email", ""),
        full_name=user.get("full_name"),
        avatar_url=user.get("avatar_url"),
        headline=user.get("headline"),
        location=user.get("location"),
        years_experience=user.get("years_experience"),
        target_role=user.get("target_role"),
        created_at=user.get("created_at"),
        updated_at=user.get("updated_at"),
    )


@router.get("", response_model=UserProfileResponse)
async def get_profile(current_user: AuthUser = Depends(get_current_user)) -> UserProfileResponse:
    user = await firebase_repository.get_user(str(current_user.id))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return _to_profile_response(user)


@router.put("", response_model=UserProfileResponse, dependencies=[Depends(require_csrf)])
async def update_profile(
    payload: UserProfileUpdateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> UserProfileResponse:
    updates = {field: getattr(payload, field) for field in payload.model_fields_set}
    if updates:
        updates["updated_at"] = datetime.now(timezone.utc)
        user = await firebase_repository.update_user(str(current_user.id), updates)
    else:
        user = await firebase_repository.get_user(str(current_user.id))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return _to_profile_response(user)
