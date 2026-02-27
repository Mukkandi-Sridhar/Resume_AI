# RecruiterAI

Production-style Interview-to-Resume platform scaffold.

## Stack

- Frontend: Next.js App Router, TypeScript, TailwindCSS, Zustand, Framer Motion
- Backend: FastAPI (async), Python 3.11+, Pydantic
- Data: Firebase Firestore
- Cache: Redis
- Auth: JWT + HTTP-only cookies + CSRF token (OAuth scaffolding included)
- AI: Gemini structured JSON pipeline (with deterministic fallback)
- Deploy: Docker + Docker Compose

## Key Behaviors Implemented

- Premium product flow:
  - Intro page (`/`) with primary CTA
  - Auth page (`/auth`) for Google Firebase login
  - Dashboard (`/dashboard`) for creating and resuming resumes
  - Workspace (`/workspace`) split interview + live document
- Workspace:
  - left pane (40%) recruiter interview chat
  - right pane (60%) live resume document
  - AI interview starts automatically
  - sections render only when content exists
  - real-time typing + section highlight
- Backend owns section state transitions (`EMPTY -> COLLECTING -> DRAFTED -> REFINED -> FINAL`).
- Every mutation creates immutable version snapshot.
- Optional SSE path available at `POST /api/chat/message/stream`.

## New API Surface

- `GET /api/profile`
- `PUT /api/profile`
- `POST /api/auth/firebase-login`
- `GET /api/resume/sessions`
- `GET /api/resume/templates`
- `POST /api/resume/template/apply`

## Start Local Stack

Set secrets in your shell before starting.

PowerShell:

```bash
$env:GEMINI_API_KEY="your-real-gemini-key"
$env:FIREBASE_SERVICE_ACCOUNT_JSON = Get-Content -Raw "C:\absolute\path\to\service-account.json"
$env:NEXT_PUBLIC_FIREBASE_API_KEY="your-firebase-web-api-key"
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
$env:NEXT_PUBLIC_FIREBASE_APP_ID="your-firebase-app-id"
```

Bash:

```bash
export GEMINI_API_KEY="your-real-gemini-key"
export FIREBASE_SERVICE_ACCOUNT_JSON="$(cat /absolute/path/to/service-account.json)"
export NEXT_PUBLIC_FIREBASE_API_KEY="your-firebase-web-api-key"
export NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
export NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
export NEXT_PUBLIC_FIREBASE_APP_ID="your-firebase-app-id"
```

```bash
docker compose up --build
```

Frontend: `http://localhost:3000`  
Backend: `http://localhost:8000`

## Architecture Doc

See [docs/architecture.md](docs/architecture.md) for:

- system diagram
- data flow
- DB schema
- auth sequence
- API contracts
- performance and security strategies
- deployment and tradeoffs

## Notes

- Google sign-in is handled on frontend via Firebase Auth, then exchanged at backend `/api/auth/firebase-login`.
- Local development fallback still supports `/api/auth/dev-login` when Firebase web env is not configured.
- Firestore credentials can be provided by:
  - `FIREBASE_SERVICE_ACCOUNT_PATH`
  - `FIREBASE_SERVICE_ACCOUNT_JSON`
  - or explicit fields (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
- AI low-cost mode is enabled by default (`AI_LOW_COST_MODE=true`) to reduce token usage.
