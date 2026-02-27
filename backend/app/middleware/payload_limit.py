from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class PayloadLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, max_payload_bytes: int) -> None:
        super().__init__(app)
        self.max_payload_bytes = max_payload_bytes

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        content_length = request.headers.get("content-length")
        if content_length is not None and int(content_length) > self.max_payload_bytes:
            return JSONResponse(
                status_code=413,
                content={"error": "Payload too large", "max_payload_bytes": self.max_payload_bytes},
            )
        return await call_next(request)

