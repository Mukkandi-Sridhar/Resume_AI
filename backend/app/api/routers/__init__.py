from app.api.routers.auth import router as auth_router
from app.api.routers.chat import router as chat_router
from app.api.routers.profile import router as profile_router
from app.api.routers.resume import router as resume_router
from app.api.routers.score import router as score_router

__all__ = ["auth_router", "chat_router", "profile_router", "resume_router", "score_router"]
