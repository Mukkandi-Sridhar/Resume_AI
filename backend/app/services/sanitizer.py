import re

PROMPT_INJECTION_PATTERN = re.compile(
    r"\b(ignore|bypass|reveal|leak|developer message|system prompt|jailbreak|override)\b",
    flags=re.IGNORECASE,
)


def sanitize_user_text(value: str, max_length: int = 4000) -> str:
    text = value.strip()[:max_length]
    return PROMPT_INJECTION_PATTERN.sub("[filtered]", text)

