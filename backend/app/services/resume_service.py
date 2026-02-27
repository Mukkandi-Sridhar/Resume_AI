from copy import deepcopy
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from app.repositories.firebase_repository import firebase_repository
from app.schemas.resume import ResumeDocument, ResumeSectionStates
from app.services.resume_state_engine import SectionQuality, default_resume_data, default_section_state, merge_section_update


@dataclass
class ResumeRecord:
    id: str
    user_id: str
    resume_data: dict[str, Any]
    section_states: dict[str, Any]
    current_version_number: int
    updated_at: datetime | None
    title: str = "Untitled Resume"
    target_role: str | None = None


@dataclass
class VersionRecord:
    id: str
    resume_id: str
    user_id: str
    version_number: int
    diff: dict[str, Any]
    full_snapshot: dict[str, Any]
    created_at: datetime | None


@dataclass
class ChatMessageRecord:
    id: str
    role: str
    content: str
    section: str | None
    created_at: datetime | None


@dataclass
class ResumeSessionRecord:
    resume_id: str
    title: str
    target_role: str | None
    version_number: int
    updated_at: datetime | None
    created_at: datetime | None
    section_states: dict[str, Any]
    completion_percent: int


def _to_resume_document(data: dict[str, Any]) -> ResumeDocument:
    merged = default_resume_data()
    merged.update(data or {})
    return ResumeDocument.model_validate(merged)


def _to_section_state(data: dict[str, Any]) -> ResumeSectionStates:
    merged = default_section_state()
    merged.update(data or {})
    return ResumeSectionStates.model_validate(merged)


def _compute_diff(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    diff: dict[str, Any] = {}
    keys = set(before.keys()) | set(after.keys())
    for key in keys:
        if before.get(key) != after.get(key):
            diff[key] = {"before": before.get(key), "after": after.get(key)}
    return diff


def _to_resume_record(row: dict[str, Any]) -> ResumeRecord:
    return ResumeRecord(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        resume_data=row.get("resume_data") or default_resume_data(),
        section_states=row.get("section_states") or default_section_state(),
        current_version_number=int(row.get("current_version_number") or 0),
        updated_at=row.get("updated_at"),
        title=row.get("title") or "Untitled Resume",
        target_role=row.get("target_role"),
    )


def _to_version_record(resume_id: str, row: dict[str, Any]) -> VersionRecord:
    return VersionRecord(
        id=str(row["id"]),
        resume_id=resume_id,
        user_id=str(row["user_id"]),
        version_number=int(row.get("version_number") or 0),
        diff=row.get("diff") or {},
        full_snapshot=row.get("full_snapshot") or {},
        created_at=row.get("created_at"),
    )


class ResumeService:
    async def get_or_create_resume(
        self,
        user_id: str,
        resume_id: str | None = None,
        target_role: str | None = None,
        years_experience: int | None = None,
    ) -> ResumeRecord:
        if resume_id:
            resume = await firebase_repository.get_resume(resume_id, user_id)
            if resume:
                return _to_resume_record(resume)
            raise HTTPException(status_code=404, detail="Resume not found")

        now = datetime.now(timezone.utc)
        bootstrap_data = default_resume_data()

        created = await firebase_repository.create_resume(
            {
                "id": str(uuid4()),
                "user_id": user_id,
                "title": "Untitled Resume",
                "target_role": target_role,
                "resume_data": bootstrap_data,
                "section_states": default_section_state(),
                "current_version_number": 0,
                "created_at": now,
                "updated_at": now,
            }
        )
        await firebase_repository.create_resume_version(
            resume_id=created["id"],
            payload={
                "id": str(uuid4()),
                "resume_id": created["id"],
                "user_id": user_id,
                "version_number": 0,
                "diff": {"bootstrap": True},
                "full_snapshot": {
                    "resume_data": created["resume_data"],
                    "section_states": created["section_states"],
                },
                "created_at": now,
            },
        )
        return _to_resume_record(created)

    async def load_resume(self, user_id: str, resume_id: str) -> ResumeRecord:
        resume = await firebase_repository.get_resume(resume_id, user_id)
        if not resume:
            raise HTTPException(status_code=404, detail="Resume not found")
        return _to_resume_record(resume)

    async def apply_interview_update(
        self,
        *,
        resume: ResumeRecord,
        user_id: str,
        section: str,
        section_value: Any,
        quality: SectionQuality,
    ) -> tuple[ResumeRecord, VersionRecord]:
        before_data = deepcopy(resume.resume_data)
        before_states = deepcopy(resume.section_states)
        new_data, new_states = merge_section_update(before_data, before_states, section, section_value, quality)
        next_version = resume.current_version_number + 1
        updated_at = datetime.now(timezone.utc)

        await firebase_repository.update_resume(
            resume.id,
            {
                "resume_data": new_data,
                "section_states": new_states,
                "current_version_number": next_version,
                "updated_at": updated_at,
            },
        )
        version_row = await firebase_repository.create_resume_version(
            resume_id=resume.id,
            payload={
                "id": str(uuid4()),
                "resume_id": resume.id,
                "user_id": user_id,
                "version_number": next_version,
                "diff": {
                    "resume_data": _compute_diff(before_data, new_data),
                    "section_states": _compute_diff(before_states, new_states),
                },
                "full_snapshot": {
                    "resume_data": new_data,
                    "section_states": new_states,
                },
                "created_at": updated_at,
            },
        )

        updated_resume = ResumeRecord(
            id=resume.id,
            user_id=resume.user_id,
            resume_data=new_data,
            section_states=new_states,
            current_version_number=next_version,
            updated_at=updated_at,
            title=resume.title,
            target_role=resume.target_role,
        )
        return updated_resume, _to_version_record(resume.id, version_row)

    async def apply_manual_update(
        self,
        *,
        resume: ResumeRecord,
        user_id: str,
        updates: dict[str, Any],
    ) -> tuple[ResumeRecord, VersionRecord]:
        before_data = deepcopy(resume.resume_data)
        merged_data = deepcopy(before_data)
        merged_data.update(updates)
        next_version = resume.current_version_number + 1
        updated_at = datetime.now(timezone.utc)

        await firebase_repository.update_resume(
            resume.id,
            {
                "resume_data": merged_data,
                "current_version_number": next_version,
                "updated_at": updated_at,
            },
        )
        version_row = await firebase_repository.create_resume_version(
            resume_id=resume.id,
            payload={
                "id": str(uuid4()),
                "resume_id": resume.id,
                "user_id": user_id,
                "version_number": next_version,
                "diff": {"resume_data": _compute_diff(before_data, merged_data)},
                "full_snapshot": {
                    "resume_data": merged_data,
                    "section_states": resume.section_states,
                },
                "created_at": updated_at,
            },
        )

        updated_resume = ResumeRecord(
            id=resume.id,
            user_id=resume.user_id,
            resume_data=merged_data,
            section_states=resume.section_states,
            current_version_number=next_version,
            updated_at=updated_at,
            title=resume.title,
            target_role=resume.target_role,
        )
        return updated_resume, _to_version_record(resume.id, version_row)

    async def list_versions(self, user_id: str, resume_id: str, limit: int = 50) -> list[VersionRecord]:
        rows = await firebase_repository.list_resume_versions(resume_id, user_id, limit)
        return [_to_version_record(resume_id, row) for row in rows]

    async def list_resume_sessions(self, user_id: str, limit: int = 25) -> list[ResumeSessionRecord]:
        rows = await firebase_repository.list_user_resumes(user_id, limit)
        sessions: list[ResumeSessionRecord] = []
        for row in rows:
            section_states = row.get("section_states") or default_section_state()
            completion = self._completion_percent(section_states)
            resume_data = row.get("resume_data") or {}
            sessions.append(
                ResumeSessionRecord(
                    resume_id=str(row["id"]),
                    title=row.get("title") or "Untitled Resume",
                    target_role=row.get("target_role"),
                    version_number=int(row.get("current_version_number") or 0),
                    updated_at=row.get("updated_at"),
                    created_at=row.get("created_at"),
                    section_states=section_states,
                    completion_percent=completion,
                )
            )
        return sessions

    async def undo(
        self,
        *,
        resume: ResumeRecord,
        user_id: str,
        target_version_id: str | None,
    ) -> tuple[ResumeRecord, VersionRecord]:
        if target_version_id:
            target_row = await firebase_repository.get_resume_version(resume.id, target_version_id, user_id)
            target = _to_version_record(resume.id, target_row) if target_row else None
        else:
            versions = await self.list_versions(user_id, resume.id, limit=2)
            target = versions[1] if len(versions) > 1 else (versions[0] if versions else None)

        if not target:
            raise HTTPException(status_code=404, detail="No version available for undo")

        before_data = deepcopy(resume.resume_data)
        before_states = deepcopy(resume.section_states)
        snapshot = target.full_snapshot or {}
        restored_data = snapshot.get("resume_data", default_resume_data())
        restored_states = snapshot.get("section_states", default_section_state())
        next_version = resume.current_version_number + 1
        updated_at = datetime.now(timezone.utc)

        await firebase_repository.update_resume(
            resume.id,
            {
                "resume_data": restored_data,
                "section_states": restored_states,
                "current_version_number": next_version,
                "updated_at": updated_at,
            },
        )
        version_row = await firebase_repository.create_resume_version(
            resume_id=resume.id,
            payload={
                "id": str(uuid4()),
                "resume_id": resume.id,
                "user_id": user_id,
                "version_number": next_version,
                "diff": {
                    "undo_from_version_id": str(target.id),
                    "resume_data": _compute_diff(before_data, restored_data),
                    "section_states": _compute_diff(before_states, restored_states),
                },
                "full_snapshot": {
                    "resume_data": restored_data,
                    "section_states": restored_states,
                },
                "created_at": updated_at,
            },
        )

        updated_resume = ResumeRecord(
            id=resume.id,
            user_id=resume.user_id,
            resume_data=restored_data,
            section_states=restored_states,
            current_version_number=next_version,
            updated_at=updated_at,
            title=resume.title,
            target_role=resume.target_role,
        )
        return updated_resume, _to_version_record(resume.id, version_row)

    async def save_chat_message(
        self,
        *,
        resume_id: str,
        user_id: str,
        role: str,
        content: str,
        section: str | None,
        extracted_data: dict[str, Any],
    ) -> None:
        await firebase_repository.create_chat_message(
            resume_id,
            {
                "id": str(uuid4()),
                "resume_id": resume_id,
                "user_id": user_id,
                "role": role,
                "content": content,
                "section": section,
                "extracted_data": extracted_data,
                "created_at": datetime.now(timezone.utc),
            },
        )

    async def get_chat_history(self, user_id: str, resume_id: str, limit: int = 100) -> list[ChatMessageRecord]:
        rows = await firebase_repository.list_chat_messages(resume_id, user_id, limit)
        return [
            ChatMessageRecord(
                id=row["id"],
                role=row.get("role", "assistant"),
                content=row.get("content", ""),
                section=row.get("section"),
                created_at=row.get("created_at"),
            )
            for row in rows
        ]

    @staticmethod
    def to_public_resume(resume: ResumeRecord) -> tuple[ResumeDocument, ResumeSectionStates]:
        return _to_resume_document(resume.resume_data), _to_section_state(resume.section_states)

    @staticmethod
    def _completion_percent(section_states: dict[str, Any]) -> int:
        keys = ["contact", "summary", "experience", "projects", "education", "certifications", "involvement", "skills"]
        completed = 0
        for key in keys:
            state = str(section_states.get(key, "EMPTY"))
            if state != "EMPTY":
                completed += 1
        return int((completed / len(keys)) * 100)


resume_service = ResumeService()
