from typing import Any
from datetime import datetime, timezone

from app.repositories.firebase_repository import firebase_repository


class AnalyticsService:
    async def track(
        self,
        *,
        event_name: str,
        request_id: str,
        user_id: str | None,
        resume_id: str | None = None,
        latency_ms: int | None = None,
        tokens_used: int | None = None,
        payload: dict[str, Any] | None = None,
    ) -> None:
        await firebase_repository.create_analytics_event(
            {
                "user_id": user_id,
                "resume_id": resume_id,
                "request_id": request_id,
                "event_name": event_name,
                "latency_ms": latency_ms,
                "tokens_used": tokens_used,
                "payload": payload or {},
                "created_at": datetime.now(timezone.utc),
            }
        )


analytics_service = AnalyticsService()
