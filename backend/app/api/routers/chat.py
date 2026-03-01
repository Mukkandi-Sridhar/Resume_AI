import json
from datetime import datetime, timezone
from time import perf_counter
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from app.api.deps import get_current_user, require_csrf
from app.core.config import get_settings
from app.schemas.auth import AuthUser
from app.schemas.chat import ChatHistoryMessage, ChatHistoryResponse, ChatMessageRequest, ChatMessageResponse, InterviewAction
from app.services.analytics_service import analytics_service
from app.services.interview_engine import interview_pipeline_service
from app.services.rate_limiter import RateLimiter
from app.services.resume_service import resume_service
from app.services.sanitizer import sanitize_user_text

router = APIRouter(prefix="/api/chat", tags=["chat"])


async def _process_chat_message(
    payload: ChatMessageRequest,
    request: Request,
    current_user: AuthUser,
) -> ChatMessageResponse:
    from app.repositories.firebase_repository import firebase_repository
    settings = get_settings()
    request_id = request.state.request_id
    started = perf_counter()
    user_id = str(current_user.id)
    resume_id = str(payload.resume_id)

    limiter = RateLimiter(settings.rate_limit_chat_per_minute)
    await limiter.enforce(f"rate:chat:{user_id}")

    resume = await resume_service.get_or_create_resume(user_id, resume_id)

    chat_history_records = await resume_service.get_chat_history(user_id, resume_id, limit=20)
    # The repository returns ascending order normally, check list_chat_messages_sync.
    # We want chronological order (oldest -> newest).
    # Convert ChatMessageRecord to dicts for the LLM
    chat_history = [
        {"role": msg.role, "content": msg.content} 
        for msg in chat_history_records
    ]
    is_first_message = len(chat_history) == 0

    clean_message = sanitize_user_text(payload.user_message)
    if clean_message:
        await resume_service.save_chat_message(
            resume_id=resume.id,
            user_id=user_id,
            role="user",
            content=clean_message,
            section=payload.active_section,
            extracted_data={},
        )
        # Append latest user message to history for LLM context
        chat_history.append({"role": "user", "content": clean_message})

    user_profile = await firebase_repository.get_user(user_id)

    result = await interview_pipeline_service.run(
        user_message=clean_message,
        active_section=payload.active_section,
        resume_data=resume.resume_data,
        section_state=resume.section_states,
        chat_history=chat_history,
        is_first_message=is_first_message,
        user_profile=user_profile,
    )

    version_number = resume.current_version_number
    if result.updated_section and result.updates.get(result.updated_section) is not None:
        updated_resume, _ = await resume_service.apply_interview_update(
            resume=resume,
            user_id=user_id,
            section=result.updated_section,
            section_value=result.updates[result.updated_section],
            quality=result.quality,
        )
        resume = updated_resume
        version_number = resume.current_version_number

    resume_doc, section_state = resume_service.to_public_resume(resume)
    assistant_message = result.question
    if result.action == InterviewAction.UPDATE_RESUME and result.updated_section:
        assistant_message = result.question

    await resume_service.save_chat_message(
        resume_id=resume.id,
        user_id=user_id,
        role="assistant",
        content=assistant_message,
        section=result.updated_section or payload.active_section,
        extracted_data={
            "action": result.action.value,
            "analysis": result.analysis.model_dump(),
            "updates": result.updates,
        },
    )

    response_payload = ChatMessageResponse(
        action=result.action,
        question=assistant_message,
        updates=result.updates,
        analysis=result.analysis,
        section_state=section_state,
        resume=resume_doc,
        version_number=version_number,
        updated_section=result.updated_section,
        request_id=request_id,
    )

    latency_ms = int((perf_counter() - started) * 1000)
    await analytics_service.track(
        event_name="chat_message",
        request_id=request_id,
        user_id=user_id,
        resume_id=resume.id,
        latency_ms=latency_ms,
        tokens_used=result.tokens_used,
        payload={
            "action": result.action.value,
            "updated_section": result.updated_section,
            "version_number": version_number,
        },
    )
    return response_payload


@router.post("/message", response_model=ChatMessageResponse, dependencies=[Depends(require_csrf)])
async def chat_message(
    payload: ChatMessageRequest,
    request: Request,
    current_user: AuthUser = Depends(get_current_user),
) -> ChatMessageResponse:
    return await _process_chat_message(payload=payload, request=request, current_user=current_user)


@router.post("/message/test", response_model=ChatMessageResponse)
async def chat_message_test(
    payload: ChatMessageRequest,
    request: Request,
    current_user: AuthUser = Depends(get_current_user),
) -> ChatMessageResponse:
    # Bypass CSRF for local python test script
    return await _process_chat_message(payload=payload, request=request, current_user=current_user)


@router.post("/message/stream", dependencies=[Depends(require_csrf)])
async def chat_message_stream(
    payload: ChatMessageRequest,
    request: Request,
    current_user: AuthUser = Depends(get_current_user),
) -> StreamingResponse:
    async def event_generator():
        ack = {"status": "processing", "request_id": request.state.request_id}
        yield f"event: ack\ndata: {json.dumps(ack)}\n\n"
        result = await _process_chat_message(payload=payload, request=request, current_user=current_user)
        yield f"event: result\ndata: {json.dumps(result.model_dump())}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/history", response_model=ChatHistoryResponse)
async def chat_history(
    resume_id: UUID,
    current_user: AuthUser = Depends(get_current_user),
) -> ChatHistoryResponse:
    messages = await resume_service.get_chat_history(str(current_user.id), str(resume_id))
    return ChatHistoryResponse(
        resume_id=resume_id,
        messages=[
            ChatHistoryMessage(
                role=message.role,
                content=message.content,
                section=message.section,
                created_at=message.created_at or datetime.now(timezone.utc),
            )
            for message in messages
        ],
    )

