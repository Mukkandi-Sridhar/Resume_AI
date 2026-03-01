from copy import deepcopy
from enum import StrEnum
from typing import Any

from app.schemas.resume import ResumeSectionStates, SectionStateEnum

SECTION_ORDER = [
    "contact",
    "summary",
    "experience",
    "projects",
    "education",
    "certifications",
    "involvement",
    "skills",
]


class SectionQuality(StrEnum):
    NONE = "none"
    PARTIAL = "partial"
    STRUCTURED = "structured"
    IMPROVED = "improved"


def default_resume_data() -> dict[str, Any]:
    return {
        "contact": {
            "full_name": "",
            "email": "",
            "linkedin": "",
            "github": "",
            "location": "",
        },
        "summary": "",
        "experience": [],
        "projects": [],
        "education": [],
        "certifications": [],
        "involvement": [],
        "skills": [],
        "metadata": {},
    }


def default_section_state() -> dict[str, str]:
    return ResumeSectionStates().model_dump()


def next_missing_section(resume_data: dict[str, Any], section_state: dict[str, str]) -> str:
    for section in SECTION_ORDER:
        state = section_state.get(section, SectionStateEnum.EMPTY.value)
        value = resume_data.get(section)
        if state == SectionStateEnum.EMPTY.value or _is_empty_value(value):
            return section
    for section in SECTION_ORDER:
        if section_state.get(section) in {SectionStateEnum.COLLECTING.value, SectionStateEnum.DRAFTED.value}:
            return section
    return "summary"


def transition_state(current: str, quality: SectionQuality) -> str:
    if quality == SectionQuality.NONE:
        return current
    if quality == SectionQuality.PARTIAL:
        if current == SectionStateEnum.EMPTY.value:
            return SectionStateEnum.COLLECTING.value
        return current
    if quality == SectionQuality.STRUCTURED:
        if current == SectionStateEnum.EMPTY.value:
            return SectionStateEnum.COLLECTING.value
        if current == SectionStateEnum.COLLECTING.value:
            return SectionStateEnum.DRAFTED.value
        return current
    if quality == SectionQuality.IMPROVED:
        if current == SectionStateEnum.DRAFTED.value:
            return SectionStateEnum.REFINED.value
        if current == SectionStateEnum.REFINED.value:
            return SectionStateEnum.FINAL.value
        if current == SectionStateEnum.EMPTY.value:
            return SectionStateEnum.COLLECTING.value
    return current


def merge_section_update(
    resume_data: dict[str, Any],
    section_state: dict[str, str],
    section: str,
    section_value: Any,
    quality: SectionQuality,
) -> tuple[dict[str, Any], dict[str, str]]:
    data_copy = deepcopy(resume_data)
    state_copy = deepcopy(section_state)
    data_copy[section] = section_value
    state_copy[section] = transition_state(state_copy.get(section, SectionStateEnum.EMPTY.value), quality)
    return data_copy, state_copy


def _is_empty_value(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    if isinstance(value, list):
        return len(value) == 0
    if isinstance(value, dict):
        # A dictionary is empty if all its string values are empty
        return all(_is_empty_value(v) for v in value.values())
    return False
