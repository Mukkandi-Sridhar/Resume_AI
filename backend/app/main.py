import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routers import auth_router, chat_router, profile_router, resume_router, score_router
from app.core.config import get_settings
from app.core.logging import configure_logging, log_event
from app.firebase.client import get_firestore_client
from app.middleware.payload_limit import PayloadLimitMiddleware
from app.middleware.request_context import RequestContextMiddleware

settings = get_settings()
configure_logging(settings.app_debug)
logger = logging.getLogger(__name__)

app = FastAPI(title=settings.app_name, debug=settings.app_debug, version="1.0.0")

primary_frontend_origin = str(settings.frontend_origin).rstrip("/")
cors_origins = [primary_frontend_origin]
if "localhost" in primary_frontend_origin:
    cors_origins.append(primary_frontend_origin.replace("localhost", "127.0.0.1"))
elif "127.0.0.1" in primary_frontend_origin:
    cors_origins.append(primary_frontend_origin.replace("127.0.0.1", "localhost"))
cors_origins = list(dict.fromkeys(cors_origins))

app.add_middleware(RequestContextMiddleware)
app.add_middleware(PayloadLimitMiddleware, max_payload_bytes=settings.max_payload_bytes)
cors_kwargs: dict[str, Any] = {
    "allow_origins": cors_origins,
    "allow_credentials": True,
    "allow_methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    "allow_headers": ["*"],
}

# In dev, allow any localhost/127.0.0.1 port so the frontend can move ports without CORS failures.
if settings.app_env != "production":
    cors_kwargs["allow_origin_regex"] = r"https?://(localhost|127\.0\.0\.1)(:\d+)?$"

app.add_middleware(CORSMiddleware, **cors_kwargs)

app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(profile_router)
app.include_router(resume_router)
app.include_router(score_router)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"status": "ok", "service": settings.app_name}


@app.get("/health/firebase")
async def health_firebase() -> dict[str, str]:
    client = get_firestore_client()
    _ = client.collection("health").document("ping")
    return {"status": "ok"}


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    request_id = getattr(request.state, "request_id", "unknown")
    log_event(
        logger,
        logging.WARNING,
        "validation_error",
        request_id=request_id,
        errors=exc.errors(),
        path=request.url.path,
    )
    return JSONResponse(status_code=422, content={"error": "Validation failed", "details": exc.errors()})


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", "unknown")
    log_event(
        logger,
        logging.ERROR,
        "unhandled_error",
        request_id=request_id,
        path=request.url.path,
        error=str(exc),
    )
    error_message = "Internal server error"
    if settings.app_env != "production" and isinstance(exc, RuntimeError):
        error_message = str(exc)

    return JSONResponse(
        status_code=500,
        content={
            "error": error_message,
            "request_id": request_id,
        },
    )
