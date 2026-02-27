import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi.concurrency import run_in_threadpool
from firebase_admin import firestore

from app.firebase.client import get_firestore_client


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class FirebaseRepository:
    def __init__(self) -> None:
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_firestore_client()
        return self._db

    async def get_user(self, user_id: str) -> dict[str, Any] | None:
        return await run_in_threadpool(self._get_user_sync, user_id)

    def _get_user_sync(self, user_id: str) -> dict[str, Any] | None:
        doc = self.db.collection("users").document(user_id).get()
        if not doc.exists:
            return None
        data = doc.to_dict() or {}
        data["id"] = doc.id
        return data

    async def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        return await run_in_threadpool(self._get_user_by_email_sync, email)

    def _get_user_by_email_sync(self, email: str) -> dict[str, Any] | None:
        docs = self.db.collection("users").where("email", "==", email).limit(1).stream()
        for doc in docs:
            data = doc.to_dict() or {}
            data["id"] = doc.id
            return data
        return None

    async def create_user(self, email: str, full_name: str | None, avatar_url: str | None = None) -> dict[str, Any]:
        return await run_in_threadpool(self._create_user_sync, email, full_name, avatar_url)

    def _create_user_sync(self, email: str, full_name: str | None, avatar_url: str | None) -> dict[str, Any]:
        user_id = str(uuid.uuid4())
        payload = {
            "email": email,
            "full_name": full_name,
            "avatar_url": avatar_url,
            "created_at": utc_now(),
            "updated_at": utc_now(),
        }
        self.db.collection("users").document(user_id).set(payload)
        payload["id"] = user_id
        return payload

    async def update_user(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        return await run_in_threadpool(self._update_user_sync, user_id, updates)

    def _update_user_sync(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        ref = self.db.collection("users").document(user_id)
        existing = ref.get()
        if not existing.exists:
            return None
        ref.set(updates, merge=True)
        doc = ref.get()
        data = doc.to_dict() or {}
        data["id"] = doc.id
        return data

    async def create_session(self, payload: dict[str, Any]) -> None:
        await run_in_threadpool(self._create_session_sync, payload)

    def _create_session_sync(self, payload: dict[str, Any]) -> None:
        session_id = payload["id"]
        self.db.collection("sessions").document(session_id).set(payload)

    async def get_session(self, session_id: str, user_id: str | None = None) -> dict[str, Any] | None:
        return await run_in_threadpool(self._get_session_sync, session_id, user_id)

    def _get_session_sync(self, session_id: str, user_id: str | None = None) -> dict[str, Any] | None:
        doc = self.db.collection("sessions").document(session_id).get()
        if not doc.exists:
            return None
        data = doc.to_dict() or {}
        data["id"] = doc.id
        if user_id and data.get("user_id") != user_id:
            return None
        return data

    async def update_session(self, session_id: str, updates: dict[str, Any]) -> None:
        await run_in_threadpool(self._update_session_sync, session_id, updates)

    def _update_session_sync(self, session_id: str, updates: dict[str, Any]) -> None:
        self.db.collection("sessions").document(session_id).set(updates, merge=True)

    async def revoke_session(self, session_id: str) -> None:
        await self.update_session(session_id, {"revoked_at": utc_now()})

    async def get_resume(self, resume_id: str, user_id: str) -> dict[str, Any] | None:
        return await run_in_threadpool(self._get_resume_sync, resume_id, user_id)

    def _get_resume_sync(self, resume_id: str, user_id: str) -> dict[str, Any] | None:
        doc = self.db.collection("resumes").document(resume_id).get()
        if not doc.exists:
            return None
        data = doc.to_dict() or {}
        if data.get("user_id") != user_id:
            return None
        data["id"] = doc.id
        return data

    async def create_resume(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await run_in_threadpool(self._create_resume_sync, payload)

    def _create_resume_sync(self, payload: dict[str, Any]) -> dict[str, Any]:
        resume_id = payload.get("id") or str(uuid.uuid4())
        payload = {**payload, "id": resume_id}
        self.db.collection("resumes").document(resume_id).set(payload)
        return payload

    async def list_user_resumes(self, user_id: str, limit: int) -> list[dict[str, Any]]:
        return await run_in_threadpool(self._list_user_resumes_sync, user_id, limit)

    def _list_user_resumes_sync(self, user_id: str, limit: int) -> list[dict[str, Any]]:
        query = self.db.collection("resumes").where("user_id", "==", user_id)
        rows: list[dict[str, Any]] = []
        for doc in query.stream():
            data = doc.to_dict() or {}
            data["id"] = doc.id
            rows.append(data)
        def sort_key(item: dict[str, Any]) -> float:
            dt = item.get("updated_at") or item.get("created_at")
            if isinstance(dt, datetime):
                return dt.timestamp()
            return 0.0

        rows.sort(key=sort_key, reverse=True)
        return rows[:limit]

    async def update_resume(self, resume_id: str, updates: dict[str, Any]) -> None:
        await run_in_threadpool(self._update_resume_sync, resume_id, updates)

    def _update_resume_sync(self, resume_id: str, updates: dict[str, Any]) -> None:
        self.db.collection("resumes").document(resume_id).set(updates, merge=True)

    async def create_resume_version(self, resume_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await run_in_threadpool(self._create_resume_version_sync, resume_id, payload)

    def _create_resume_version_sync(self, resume_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        version_id = payload.get("id") or str(uuid.uuid4())
        version_payload = {**payload, "id": version_id}
        self.db.collection("resumes").document(resume_id).collection("versions").document(version_id).set(version_payload)
        return version_payload

    async def get_resume_version(self, resume_id: str, version_id: str, user_id: str) -> dict[str, Any] | None:
        return await run_in_threadpool(self._get_resume_version_sync, resume_id, version_id, user_id)

    def _get_resume_version_sync(self, resume_id: str, version_id: str, user_id: str) -> dict[str, Any] | None:
        doc = self.db.collection("resumes").document(resume_id).collection("versions").document(version_id).get()
        if not doc.exists:
            return None
        data = doc.to_dict() or {}
        if data.get("user_id") != user_id:
            return None
        data["id"] = doc.id
        return data

    async def list_resume_versions(self, resume_id: str, user_id: str, limit: int) -> list[dict[str, Any]]:
        return await run_in_threadpool(self._list_resume_versions_sync, resume_id, user_id, limit)

    def _list_resume_versions_sync(self, resume_id: str, user_id: str, limit: int) -> list[dict[str, Any]]:
        query = (
            self.db.collection("resumes")
            .document(resume_id)
            .collection("versions")
            .order_by("version_number", direction=firestore.Query.DESCENDING)
            .limit(max(limit * 2, limit))
        )
        rows: list[dict[str, Any]] = []
        for doc in query.stream():
            data = doc.to_dict() or {}
            if data.get("user_id") != user_id:
                continue
            data["id"] = doc.id
            rows.append(data)
            if len(rows) >= limit:
                break
        return rows

    async def create_chat_message(self, resume_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await run_in_threadpool(self._create_chat_message_sync, resume_id, payload)

    def _create_chat_message_sync(self, resume_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        message_id = payload.get("id") or str(uuid.uuid4())
        message_payload = {**payload, "id": message_id}
        self.db.collection("resumes").document(resume_id).collection("messages").document(message_id).set(message_payload)
        return message_payload

    async def list_chat_messages(self, resume_id: str, user_id: str, limit: int) -> list[dict[str, Any]]:
        return await run_in_threadpool(self._list_chat_messages_sync, resume_id, user_id, limit)

    def _list_chat_messages_sync(self, resume_id: str, user_id: str, limit: int) -> list[dict[str, Any]]:
        query = (
            self.db.collection("resumes")
            .document(resume_id)
            .collection("messages")
            .order_by("created_at", direction=firestore.Query.ASCENDING)
            .limit(max(limit * 2, limit))
        )
        rows: list[dict[str, Any]] = []
        for doc in query.stream():
            data = doc.to_dict() or {}
            if data.get("user_id") != user_id:
                continue
            data["id"] = doc.id
            rows.append(data)
            if len(rows) >= limit:
                break
        return rows

    async def create_score(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await run_in_threadpool(self._create_score_sync, payload)

    def _create_score_sync(self, payload: dict[str, Any]) -> dict[str, Any]:
        score_id = payload.get("id") or str(uuid.uuid4())
        score_payload = {**payload, "id": score_id}
        self.db.collection("scores").document(score_id).set(score_payload)
        return score_payload

    async def create_analytics_event(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await run_in_threadpool(self._create_analytics_event_sync, payload)

    def _create_analytics_event_sync(self, payload: dict[str, Any]) -> dict[str, Any]:
        event_id = payload.get("id") or str(uuid.uuid4())
        event_payload = {**payload, "id": event_id}
        self.db.collection("analytics_events").document(event_id).set(event_payload)
        return event_payload


firebase_repository = FirebaseRepository()
