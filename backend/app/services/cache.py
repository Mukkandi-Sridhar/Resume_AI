import json
import logging
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class CacheClient:
    def __init__(self) -> None:
        settings = get_settings()
        self._redis = Redis.from_url(settings.redis_url, decode_responses=True)

    async def get_json(self, key: str) -> dict[str, Any] | None:
        try:
            raw = await self._redis.get(key)
            return json.loads(raw) if raw else None
        except (RedisError, json.JSONDecodeError):
            logger.warning("cache_get_failed", extra={"extra_data": {"key": key}})
            return None

    async def set_json(self, key: str, value: dict[str, Any], ttl_seconds: int) -> None:
        try:
            await self._redis.set(key, json.dumps(value), ex=ttl_seconds)
        except RedisError:
            logger.warning("cache_set_failed", extra={"extra_data": {"key": key}})

    async def incr_with_ttl(self, key: str, ttl_seconds: int) -> int:
        try:
            value = await self._redis.incr(key)
            if value == 1:
                await self._redis.expire(key, ttl_seconds)
            return int(value)
        except RedisError:
            logger.warning("cache_incr_failed", extra={"extra_data": {"key": key}})
            return 1


cache_client = CacheClient()

