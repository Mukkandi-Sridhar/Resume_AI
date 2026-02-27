from fastapi import HTTPException

from app.services.cache import cache_client


class RateLimiter:
    def __init__(self, limit_per_minute: int) -> None:
        self.limit_per_minute = limit_per_minute

    async def enforce(self, scope_key: str) -> None:
        current = await cache_client.incr_with_ttl(scope_key, ttl_seconds=60)
        if current > self.limit_per_minute:
            raise HTTPException(status_code=429, detail="Rate limit exceeded")

