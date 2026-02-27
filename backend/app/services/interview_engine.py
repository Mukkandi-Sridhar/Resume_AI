import re
import uuid
from dataclasses import dataclass
from typing import Any

from app.core.config import get_settings
from app.schemas.chat import AnalysisPayload, InterviewAction
from app.services.ai_client import ai_client
from app.services.resume_state_engine import SECTION_ORDER, SectionQuality, next_missing_section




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
        user_profile: dict[str, Any] | None = None,
    ) -> InterviewResult:
        prof = user_profile or {}
        target_role = prof.get("target_role", "Not specified")
        years_exp = prof.get("years_experience", "Not specified")
        
        system_prompt = (
            "You are RecruiterAI, a professional ATS Resume Builder.\n"
            f"USER CONTEXT -> Target Role: {target_role} | Exp: {years_exp}\n"
            "INSTRUCTIONS:\n"
            "- If user greets ('hi'), use `ask_user_question` to ask for details for the Active Section.\n"
            "- If user gives partial info, use `ask_user_question` for missing parts.\n"
            "- If user gives enough info, use `update_resume_section` to save ATS-friendly JSON and ask the NEXT question.\n"
            "\nEXAMPLES:\n"
            "User: 'hi'\n"
            "AI Calls: ask_user_question(question='Hello! Can I get your email and phone number to start the Contact section?')\n"
            "\nUser: 'I worked at Google'\n"
            "AI Calls: ask_user_question(question='What was your title at Google and when did you work there?')\n"
            "\nUser: 'Software Engineer at Google from 2020-2022. Built a React app that increased retention 10%.'\n"
            "AI Calls: update_resume_section(section_name='experience', formatted_data='[{\"company\": \"Google\", \"title\": \"Software Engineer\", \"bullets\": [\"Built a React app that increased retention 10%.\"]}]', next_question='Great! Any other roles or should we move to Education?')\n"
        )
        
        tools = [
            {
                "name": "ask_user_question",
                "description": "Call this tool if you need to ask the user a question to gather more information.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "question": {
                            "type": "string",
                            "description": "The conversational question to ask the user."
                        }
                    },
                    "required": ["question"]
                }
            },
            {
                "name": "update_resume_section",
                "description": "Call this tool when you have enough information to format and save a resume section.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "section_name": {
                            "type": "string",
                            "description": "The name of the section being updated (e.g. contact, summary, experience, education)."
                        },
                        "formatted_data": {
                            "type": "string",
                            "description": "A JSON string containing the beautifully formatted, ATS-ready data for the section. (e.g. string for summary, list of objects for experience)"
                        },
                        "next_question": {
                            "type": "string",
                            "description": "The transitional question to ask the user to move on to the next section or gather more details."
                        }
                    },
                    "required": ["section_name", "formatted_data", "next_question"]
                }
            }
        ]
        
        messages = [
            {
                "role": "user",
                "parts": [{
                    "text": (
                        f"Active Section: {active_section}\n"
                        f"Current Section State: {section_state.get(active_section or '', 'EMPTY')}\n"
                        f"Current Resume Data: {str(resume_data)}\n\n"
                        f"User Message: {user_message}"
                    )
                }]
            }
        ]

        payload, tokens = await ai_client.generate_with_tools(
            system_prompt=system_prompt,
            messages=messages,
            tools=tools
        )
        
        if not payload:
            return InterviewResult(
                action=InterviewAction.ASK_QUESTION,
                question="I'm receiving too many requests right now (AI Rate Limit). Could you please wait a few seconds and try sending your message again?",
                updates={},
                analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                updated_section=None,
                quality=SectionQuality.NONE,
                tokens_used=tokens,
            )

        tool_name = payload.get("name")
        args = payload.get("args", {})
        
        if tool_name == "update_resume_section":
            section_name = args.get("section_name", active_section or "summary")
            next_question = args.get("next_question", "Great! What's next?")
            try:
                import json
                raw_data = args.get("formatted_data", "{}")
                parsed_data = json.loads(raw_data) if isinstance(raw_data, str) else raw_data
            except Exception:
                parsed_data = args.get("formatted_data")
                
            return InterviewResult(
                action=InterviewAction.UPDATE_RESUME,
                question=next_question,
                updates={section_name: parsed_data},
                analysis=AnalysisPayload(impact_score=8, clarity_score=8, missing_fields=[], warnings=[]),
                updated_section=section_name,
                quality=SectionQuality.STRUCTURED,
                tokens_used=tokens,
            )
        else:
            return InterviewResult(
                action=InterviewAction.ASK_QUESTION,
                question=args.get("question", "I'm not sure I caught that. Could you provide a bit more detail?"),
                updates={},
                analysis=AnalysisPayload(impact_score=0, clarity_score=0, missing_fields=[], warnings=[]),
                updated_section=None,
                quality=SectionQuality.NONE,
                tokens_used=tokens,
            )




interview_pipeline_service = InterviewPipelineService()
