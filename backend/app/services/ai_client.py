import json
import logging
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class AIClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_url = "https://api.openai.com/v1"

    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_tokens: int = 280,
    ) -> tuple[dict[str, Any] | None, int]:
        """
        Returns parsed JSON payload and estimated token count.
        If OpenAI key is missing or response is invalid, returns (None, 0).
        """
        if not self.settings.openai_api_key:
            return None, 0

        endpoint = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.settings.openai_api_key}",
            "Content-Type": "application/json"
        }
        
        compact_system_prompt = system_prompt.strip()[:1200]
        compact_user_prompt = user_prompt.strip()[:2400]
        
        body = {
            "model": self.settings.openai_model,
            "messages": [
                {"role": "system", "content": compact_system_prompt},
                {"role": "user", "content": compact_user_prompt}
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"}
        }

        for attempt in range(3):
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.post(endpoint, headers=headers, json=body)
            if response.status_code in {429, 503} and attempt < 2:
                import asyncio
                await asyncio.sleep(2 ** attempt)
                continue
            if response.status_code >= 400:
                logger.warning(
                    "ai_request_failed",
                    extra={"extra_data": {"status_code": response.status_code, "body": response.text[:400]}},
                )
                return None, 0
            
            data = response.json()
            payload = self._extract_json(data)
            usage = int(data.get("usage", {}).get("total_tokens", 0))
            return payload, usage
        return None, 0

    async def generate_with_tools(
        self,
        *,
        system_prompt: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        temperature: float = 0.2,
        max_tokens: int = 400,
    ) -> tuple[dict[str, Any] | None, int]:
        """
        Uses OpenAI's native function calling functionality.
        `tools` should follow the OpenAI JSON Schema format.
        `messages` should be a list of {'role': 'user'|'assistant', 'content': ...}
        """
        if not self.settings.openai_api_key:
            return None, 0

        endpoint = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.settings.openai_api_key}",
            "Content-Type": "application/json"
        }

        # Convert simple internal role objects into OpenAI-compatible messages if needed
        formatted_messages = [{"role": "system", "content": system_prompt.strip()[:2000]}]
        for m in messages:
            role = m.get("role", "user")
            role = "assistant" if role == "model" else role
            
            if "content" in m:
                text = m["content"]
            else:
                text = m.get("parts", [{"text": ""}])[0].get("text", "")
                
            formatted_messages.append({"role": role, "content": text})

        # Format tools specifically for OpenAI 
        openai_tools = [{"type": "function", "function": t} for t in tools]

        body = {
            "model": self.settings.openai_model,
            "messages": formatted_messages,
            "tools": openai_tools,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }

        for attempt in range(3):
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.post(endpoint, headers=headers, json=body)
            if response.status_code in {429, 503} and attempt < 2:
                import asyncio
                await asyncio.sleep(2 ** attempt)
                continue
            if response.status_code >= 400:
                logger.warning(
                    "ai_tool_call_failed",
                    extra={"extra_data": {"status_code": response.status_code, "body": response.text[:400]}},
                )
                return None, 0
                
            data = response.json()
            usage = int(data.get("usage", {}).get("total_tokens", 0))
            
            choices = data.get("choices", [])
            if not choices:
                return None, usage
                
            message = choices[0].get("message", {})
            
            # Check for tool blocks
            if "tool_calls" in message and message["tool_calls"]:
                tool_call = message["tool_calls"][0]
                function_data = tool_call.get("function", {})
                name = function_data.get("name")
                args_str = function_data.get("arguments", "{}")
                try:
                    args = json.loads(args_str)
                except Exception:
                    args = {}
                return {"name": name, "args": args}, usage
                
            # Fallback text
            text = message.get("content", "")
            if text:
                return {"name": "ask_user_question", "args": {"question": text}}, usage
                
            return None, usage
        return None, 0

    @staticmethod
    def _extract_json(response_json: dict[str, Any]) -> dict[str, Any] | None:
        choices = response_json.get("choices", [])
        if not choices:
            return None
        message = choices[0].get("message", {})
        text = message.get("content", "")
        if not isinstance(text, str):
            return None
        clean = text.strip()
        if clean.startswith("```"):
            clean = clean.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
        try:
            parsed = json.loads(clean)
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


ai_client = AIClient()
