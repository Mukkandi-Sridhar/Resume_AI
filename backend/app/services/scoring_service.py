import re
from typing import Any

from app.schemas.score import ResumeScoreResponse, ScoreDimension

ACTION_VERBS = {
    "built",
    "led",
    "implemented",
    "designed",
    "optimized",
    "delivered",
    "launched",
    "improved",
    "scaled",
    "automated",
    "reduced",
    "increased",
}


def _clamp_100(value: float) -> float:
    return max(0.0, min(100.0, round(value, 2)))


def _clamp_10(value: float) -> float:
    return max(0.0, min(10.0, round(value, 2)))


def _extract_text_chunks(section_value: Any) -> list[str]:
    if isinstance(section_value, str):
        return [section_value]
    if isinstance(section_value, list):
        chunks: list[str] = []
        for item in section_value:
            chunks.extend(_extract_text_chunks(item))
        return chunks
    if isinstance(section_value, dict):
        chunks: list[str] = []
        for value in section_value.values():
            chunks.extend(_extract_text_chunks(value))
        return chunks
    return []


def _score_section(section_value: Any) -> ScoreDimension:
    lines = [line.strip() for line in _extract_text_chunks(section_value) if line.strip()]
    if not lines:
        return ScoreDimension(impact=0, clarity=0, ats=0, seniority=0)

    action_hits = 0
    metric_hits = 0
    length_hits = 0

    for line in lines:
        first = line.split(" ", 1)[0].lower()
        if first in ACTION_VERBS:
            action_hits += 1
        if re.search(r"\d|%|\$|k\b|m\b", line, flags=re.IGNORECASE):
            metric_hits += 1
        if 40 <= len(line) <= 220:
            length_hits += 1

    n = len(lines)
    impact = _clamp_10(((action_hits / n) * 0.4 + (metric_hits / n) * 0.6) * 10)
    clarity = _clamp_10((length_hits / n) * 10)
    ats = _clamp_100((impact * 0.55 + clarity * 0.45) * 10)
    seniority = _clamp_10((impact * 0.5 + clarity * 0.5))
    return ScoreDimension(impact=impact, clarity=clarity, ats=ats, seniority=seniority)


class ScoringService:
    def score_resume(self, resume_id: str, resume_data: dict[str, Any]) -> ResumeScoreResponse:
        section_scores: dict[str, ScoreDimension] = {}
        for section in ["summary", "experience", "projects", "education", "certifications", "involvement", "skills"]:
            section_scores[section] = _score_section(resume_data.get(section))

        count = len(section_scores)
        overall = ScoreDimension(
            impact=_clamp_10(sum(s.impact for s in section_scores.values()) / count),
            clarity=_clamp_10(sum(s.clarity for s in section_scores.values()) / count),
            ats=_clamp_100(sum(s.ats for s in section_scores.values()) / count),
            seniority=_clamp_10(sum(s.seniority for s in section_scores.values()) / count),
        )
        return ResumeScoreResponse(resume_id=resume_id, overall=overall, section_scores=section_scores)


scoring_service = ScoringService()
