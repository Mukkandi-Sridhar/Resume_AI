# RecruiterAI System Architecture

## Defaults and Clarifications

- Canonical section lifecycle uses `EMPTY -> COLLECTING -> DRAFTED -> REFINED -> FINAL`.
- If a prompt references `DRAFT`, it maps to `DRAFTED`.
- OAuth Google/GitHub endpoints are scaffolded. Default local behavior uses `/api/auth/dev-login` unless provider credentials and callback handlers are configured.
- AI provider default is Gemini (`gemini-2.0-flash`) with strict JSON output; deterministic fallbacks are always enabled.
- Persistence provider is Firebase Firestore; Redis is used for rate limiting and ephemeral cache.

## 1. System Architecture Diagram (Text)

```text
+-------------------------------------------------------------------+
| Presentation Layer (Next.js + Tailwind + Framer Motion + Zustand)|
|  - Left: Recruiter Interview Panel                                |
|  - Right: Live Resume Document                                    |
+-------------------+-----------------------------------------------+
                    | HTTPS (JWT cookie + CSRF header)
+-------------------v-----------------------------------------------+
| API Layer (FastAPI async, typed contracts)                        |
| /api/chat/message  /api/resume*  /api/score  /api/recruiter-scan |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Session Layer                                                     |
|  - OAuth/dev login -> JWT access + refresh                        |
|  - HTTP-only cookies + CSRF check + token rotation                |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Interview Engine                                                  |
|  1 Interview Agent -> 2 Extraction -> 3 Writer -> 4 Reviewer      |
|  Strict schema + deterministic fallback                           |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Resume State Engine                                               |
|  - Section order and lifecycle transitions                        |
|  - Backend-controlled state only                                  |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Scoring Engine                                                    |
|  - Rule based + AI blend (impact/clarity/ATS/seniority)          |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Persistence Layer                                                 |
|  Firebase Firestore + Redis                                       |
|  Immutable versions + cache + rate limits                         |
+-------------------+-----------------------------------------------+
                    |
+-------------------v-----------------------------------------------+
| Observability Layer                                               |
|  Structured logs, request id, latency, tokens, analytics events   |
+-------------------------------------------------------------------+
```

## 2. Folder Structure

```text
backend/
  app/
    api/
      deps.py
      routers/
        auth.py
        chat.py
        resume.py
        score.py
    core/
      config.py
      security.py
      logging.py
    db/
      base.py
      session.py
    middleware/
      request_context.py
      payload_limit.py
    models/
      entities.py
    schemas/
      auth.py
      chat.py
      resume.py
      score.py
    services/
      ai_client.py
      interview_engine.py
      resume_state_engine.py
      resume_service.py
      scoring_service.py
      sanitizer.py
      rate_limiter.py
      cache.py
      analytics_service.py
    main.py
  sql/schema.sql
frontend/
  app/
    layout.tsx
    page.tsx
    globals.css
  components/
    RecruiterInterviewPanel.tsx
    LiveResumeDocument.tsx
    TypingText.tsx
    FloatingScoreBadge.tsx
    CompletionBar.tsx
  stores/
    useAuthStore.ts
    useChatStore.ts
    useResumeStore.ts
    useScoreStore.ts
    useUIStore.ts
  lib/
    api.ts
    types.ts
docs/
  architecture.md
docker-compose.yml
```

## 3. Data Flow Explanation

1. Frontend bootstraps dev session and fetches `/api/resume`.
2. Frontend calls `POST /api/chat/message` with empty message to auto-start recruiter question.
3. User answers in left panel.
4. Backend runs 4-stage interview pipeline.
5. Backend updates only active resume section and creates immutable version snapshot.
6. Backend returns strict schema response + updated section state.
7. Frontend applies update immediately, highlights changed section, and types new text in live document.
8. Frontend requests `/api/score` and updates floating score badge.

## 4. Data Schema

Collections:
- `users`
- `sessions`
- `resumes`
- `resumes/{resume_id}/versions`
- `resumes/{resume_id}/messages`
- `scores`
- `analytics_events`

Firestore recommended indexes:
- `sessions(user_id, revoked_at)`
- `resumes/{resume_id}/versions(user_id, version_number desc)`
- `resumes/{resume_id}/messages(user_id, created_at asc)`

Immutable version record:

```json
{
  "version_id": "uuid",
  "resume_id": "uuid",
  "timestamp": "2026-02-26T00:00:00Z",
  "diff": {},
  "full_snapshot": {}
}
```

## 5. Auth Sequence

1. OAuth (or local dev login) issues access + refresh JWT.
2. Access and refresh JWT stored in HTTP-only cookies.
3. CSRF token is embedded in JWT claim and sent by frontend in `x-csrf-token`.
4. Middleware validates JWT and CSRF for mutating endpoints.
5. Refresh endpoint rotates refresh token and CSRF token.
6. Session collection stores hashed refresh token and revocation status.

## 6. State Diagrams

Section lifecycle:

```text
EMPTY --(user gives first partial answer)--> COLLECTING
COLLECTING --(structured content exists)--> DRAFTED
DRAFTED --(quality improvements)--> REFINED
REFINED --(final polishing)--> FINAL
```

Interview flow:

```text
Ask one question -> receive answer -> extract structured facts ->
update one section -> advance section state -> ask next missing question
```

## 7. API Contracts

- `POST /api/chat/message`
  - Request: `resume_id`, `user_message`, `active_section`, `client_version_number`, `local_updated_at`
  - Response:
    - `action: ask_question|update_resume|warning`
    - `question`
    - `updates`
    - `analysis`
    - `section_state`
    - `resume`
    - `version_number`
    - `updated_section`

- `POST /api/chat/message/stream`
  - SSE stream with `ack` and `result` events for low-latency progressive UI updates.

- `GET /api/resume`
  - Returns canonical resume and section state.

- `POST /api/resume/update`
  - Manual section patch + version snapshot.

- `POST /api/resume/undo`
  - Restores previous snapshot and writes new version snapshot.

- `GET /api/resume/versions`
  - Returns immutable version history.

- `GET /api/score`
  - Returns structured impact/clarity/ATS/seniority scores.

- `POST /api/recruiter-scan`
  - Alias to score endpoint.

## 8. Performance Strategy

- UI perception: optimistic user message render, immediate typing indicators, and incremental typed resume updates.
- Token efficiency: backend sends only active section context and latest answer to AI stages.
- Redis:
  - `session:{id}` for fast session lookups (extension point).
  - `resume_state:{id}` for hot resume reads (extension point).
  - `rate:*` keys for per-user request limiting.
- Request batching: scoring is triggered after resume update response to avoid multiple intermediate writes.
- Local persistence: Zustand stores persist draft chat, resume state, active question, and panel layout.
- Conflict rule: server wins unless local state has newer timestamp.

## 9. Deployment Strategy

- Stateless backend with FastAPI in Docker.
- Next.js frontend in Docker.
- Firebase Firestore and Redis as managed/containerized services.
- `docker-compose.yml` included for local full-stack deployment.
- Horizontal scaling:
  - Backend scales behind load balancer.
  - Redis centralizes rate-limits/session cache.
  - Firestore handles immutable append-heavy versioning documents.

## 10. Engineering Tradeoffs

- Chosen deterministic fallbacks for every AI stage to guarantee uptime and strict behavior when model calls fail.
- OAuth endpoints are scaffolded but intentionally explicit about being non-production until provider exchange is wired.
- Strict backend-controlled section state improves correctness, at cost of slightly more backend complexity.
- Immutable snapshots increase storage usage but make undo/audit/collision resolution reliable.
- Live-document mode avoids placeholders for premium UX and realistic writing feel, but requires typed-animation rendering complexity.

## Build Order (Mandatory)

1. Phase 1: Core backend + schema
2. Phase 2: AI pipeline
3. Phase 3: Split UI
4. Phase 4: Live updates
5. Phase 5: Versioning
6. Phase 6: Scoring engine
7. Phase 7: Performance optimization
8. Phase 8: Security hardening
