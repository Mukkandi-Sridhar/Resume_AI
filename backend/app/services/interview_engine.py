import json
from dataclasses import dataclass
from typing import Any

from app.core.config import get_settings
from app.schemas.chat import AnalysisPayload, InterviewAction
from app.services.ai_client import ai_client
from app.services.resume_state_engine import SECTION_ORDER, SectionQuality, next_missing_section


import json
from dataclasses import dataclass
from typing import Any

from app.core.config import get_settings
from app.schemas.chat import AnalysisPayload, InterviewAction
from app.services.ai_client import ai_client
from app.services.resume_state_engine import SECTION_ORDER, SectionQuality, next_missing_section

AUTONOMOUS_RECRUITER_PROMPT = """ROLE:
You are an expert, friendly recruiter helping the user build their resume step-by-step.
Your goal is to gather information naturally through conversation and build out the user's resume.

CURRENT RESUME STATE:
{resume_state}

ACTIVE SECTION FOCUS (if any):
{active_section}

RULES:
1. You have full autonomy. Read the chat history and the current resume state.
2. If there are missing details, ask ONE clear, focused question at a time to gather the next piece of information. Accept partial answers.
3. If the user provides information, call the `update_resume_section` tool to update the specific section. Do NOT write paragraphs yet for fields like experience; extract the raw facts (company, role, dates, bullets). 
4. If you need to ask a question, call the `ask_user_question` tool.
5. Never repeat greetings.
6. Only use the provided tools. You must call either `update_resume_section` or `ask_user_question` in your response.
7. If the user says something off-topic, gently steer them back to the resume building process using `ask_user_question`.
8. Do NOT call `update_resume_section` with blank or empty data just to acknowledge. Only use it when the user provides facts.

When calling `update_resume_section`, you must provide:
- `section`: The specific section you are updating (e.g. "contact", "summary", "experience", "projects", "education", "skills").
- `updates`: An array of updates. Each update must have a `field` (string) and a `value` (string, list, or object). If updating a list (like experience), provide the new item as a dictionary in `value` and leave `field` empty.
- `next_question`: The follow-up question you want to ask the user after updating.

Be encouraging and friendly!
"""

TOOLS = [
    {
        "name": "ask_user_question",
        "description": "Ask the user a single, focused question to gather information for their resume. Use this when you do not have enough information to make an update.",
        "parameters": {
            "type": "object",
            "properties": {
                "question": {
                    "type": "string",
                    "description": "The friendly question string to send to the user."
                }
            },
            "required": ["question"]
        }
    },
    {
        "name": "update_resume_section",
        "description": "Update a specific section of the user's resume based on facts they have provided in the latest message. This will append or modify fields in the json state.",
        "parameters": {
            "type": "object",
            "properties": {
                "section": {
                    "type": "string",
                    "description": "The section name to update.",
                    "enum": ["contact", "summary", "experience", "projects", "education", "certifications", "involvement", "skills"]
                },
                "updates": {
                    "type": "array",
                    "description": "Array of specific field updates. If setting the summary, field='summary'. If pushing a new experience, field=''",
                    "items": {
                        "type": "object",
                        "properties": {
                            "field": {
                                "type": "string",
                                "description": "The sub-field name (e.g., 'full_name', 'email'). Leave blank if pushing an entire object to an array like experience."
                            },
                            "value": {
                                "description": "The value to set or append. Can be string or object."
                            }
                        }
                    }
                },
                "next_question": {
                    "type": "string",
                    "description": "A follow-up question to ask after confirming the update. Keep it short and friendly."
                }
            },
            "required": ["section", "updates", "next_question"]
        }
    }
]


@dataclass
class InterviewResult:
    action: InterviewAction
    question: str
    updates: dict[str, Any]
    analysis: AnalysisPayload
    updated_section: str | None
    quality: SectionQuality
    tokens_used: int


class InterviewPipelineService:
    def __init__(self) -> None:
        self.settings = get_settings()

    async def run(
        self,
        *,
        user_message: str,
        active_section: str | None,
        resume_data: dict[str, Any],
        section_state: dict[str, str],
        chat_history: list[dict[str, Any]],
        is_first_message: bool = False,
        user_profile: dict[str, Any] | None = None,
    ) -> InterviewResult:
        
        target_section = active_section or next_missing_section(resume_data, section_state)

        # Prepare system prompt
        system_prompt = AUTONOMOUS_RECRUITER_PROMPT.format(
            resume_state=json.dumps(resume_data, indent=2),
            active_section=target_section or "Any"
        )
        
        # We assume chat_history already includes the latest user_message. 
        # So we just pass chat_history directly as the messages.
        if not chat_history:
             chat_history = [{"role": "user", "content": user_message or "Hello"}]

        # Call LLM with native tool calling
        tool_call, tokens_used = await ai_client.generate_with_tools(
            system_prompt=system_prompt,
            messages=chat_history,
            tools=TOOLS,
            temperature=0.2,
            max_tokens=600,
        )

        if not tool_call:
            return InterviewResult(
                action=InterviewAction.ASK_QUESTION,
                question="I'm receiving too many requests right now. Could you please wait a few seconds and try sending your message again?",
                updates={},
                analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                updated_section=None,
                quality=SectionQuality.NONE,
                tokens_used=tokens_used,
            )

        name = tool_call.get("name")
        args = tool_call.get("args", {})

        if name == "ask_user_question":
            question = args.get("question", "Could you tell me a bit more?")
            return InterviewResult(
                action=InterviewAction.ASK_QUESTION,
                question=question,
                updates={},
                analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                updated_section=target_section,
                quality=SectionQuality.NONE,
                tokens_used=tokens_used,
            )
            
        elif name == "update_resume_section":
            updated_section = args.get("section", target_section) or target_section
            updates_array = args.get("updates", [])
            next_question = args.get("next_question", "")

            # If the LLM called update but didn't actually provide updates, treat it as a question
            if not updates_array:
                return InterviewResult(
                    action=InterviewAction.ASK_QUESTION,
                    question=next_question or "I need a bit more detail to update that.",
                    updates={},
                    analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                    updated_section=updated_section,
                    quality=SectionQuality.NONE,
                    tokens_used=tokens_used,
                )

            # Apply updates
            state_update_val = updates_array
            existing_val = resume_data.get(updated_section)

            if isinstance(existing_val, list):
                obj_to_append = {}
                for update in updates_array:
                    field = update.get("field")
                    val = update.get("value")
                    if field and val:
                         obj_to_append[field] = val
                    elif not field and isinstance(val, dict):
                         obj_to_append.update(val)
                         
                if obj_to_append:
                    state_update_val = existing_val + [obj_to_append]
                else:
                    state_update_val = existing_val
                    
            elif isinstance(existing_val, dict):
                new_dict = dict(existing_val)
                for update in updates_array:
                    field = update.get("field")
                    val = update.get("value")
                    if field == "name": field = "full_name" # Aliasing
                    if field:
                         new_dict[field] = val
                    elif not field and isinstance(val, dict):
                         new_dict.update(val)
                state_update_val = new_dict
            else:
                # String properties
                texts = [str(u.get("value", "")) for u in updates_array if u.get("value")]
                if texts:
                    state_update_val = "\n".join(texts)
                else:
                    state_update_val = existing_val

            return InterviewResult(
                action=InterviewAction.UPDATE_RESUME,
                question=next_question or f"Perfect 👍 Added to your {updated_section}.",
                updates={updated_section: state_update_val},
                analysis=AnalysisPayload(impact_score=8, clarity_score=8, missing_fields=[], warnings=[]),
                updated_section=updated_section,
                quality=SectionQuality.STRUCTURED,
                tokens_used=tokens_used,
            )
            
        else:
            # Fallback if the LLM hallucinated a tool
            return InterviewResult(
                action=InterviewAction.ASK_QUESTION,
                question="I didn't quite catch that. Could you rephrase?",
                updates={},
                analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                updated_section=target_section,
                quality=SectionQuality.NONE,
                tokens_used=tokens_used,
            )

interview_pipeline_service = InterviewPipelineService()
