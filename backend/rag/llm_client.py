import json
import logging
import requests
from typing import Optional

from backend.config import (
    LLM_PROVIDER,
    LLM_MODEL,
    LLM_API_KEY,
    LLM_ENDPOINT
)

logger = logging.getLogger(__name__)

class LLMClient:
    """
    Configurable LLM provider adapter supporting:
    - 'local': OpenAI-compatible endpoint (vLLM, Ollama, LM Studio)
    - 'openai': OpenAI Official API
    - 'gemini': Google Gemini REST API
    - 'ollama': Ollama native/v1 endpoint
    - Fallback: Extractive telemetry answer synthesis
    """

    def __init__(
        self,
        provider: str = LLM_PROVIDER,
        model: str = LLM_MODEL,
        api_key: str = LLM_API_KEY,
        endpoint: str = LLM_ENDPOINT
    ):
        self.provider = provider.lower()
        self.model = model
        self.api_key = api_key
        self.endpoint = endpoint.rstrip("/") if endpoint else "http://localhost:8000/v1"

    def generate(self, system_prompt: str, user_prompt: str) -> Optional[str]:
        if self.provider == "gemini" and self.api_key:
            res = self._call_gemini(system_prompt, user_prompt)
            if res:
                return res
        elif self.provider == "openai" and self.api_key:
            res = self._call_openai(system_prompt, user_prompt)
            if res:
                return res
        elif self.provider == "local" or self.provider == "ollama":
            res = self._call_openai_compatible(system_prompt, user_prompt)
            if res:
                return res
            # Fallback to Gemini if local vLLM/Ollama is not running but Gemini API key is configured
            if self.api_key:
                gemini_res = self._call_gemini(system_prompt, user_prompt)
                if gemini_res:
                    return gemini_res
        
        # Fallback to Gemini if API key is present
        if self.api_key:
            gemini_res = self._call_gemini(system_prompt, user_prompt)
            if gemini_res:
                return gemini_res

        # Fallback to local endpoint if reachable
        return self._call_openai_compatible(system_prompt, user_prompt)

    def _call_openai_compatible(self, system_prompt: str, user_prompt: str) -> Optional[str]:
        url = f"{self.endpoint}/chat/completions"
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": 0.2,
            "max_tokens": 1024
        }
        try:
            resp = requests.post(url, json=payload, headers=headers, timeout=3.0)
            if resp.ok:
                data = resp.json()
                return data["choices"][0]["message"]["content"]
        except Exception:
            pass
        return None

    def _call_gemini(self, system_prompt: str, user_prompt: str) -> Optional[str]:
        gemini_model = self.model if "gemini" in self.model.lower() else "gemini-2.5-flash"
        if "1.5" in gemini_model:
            gemini_model = "gemini-2.5-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent?key={self.api_key}"
        payload = {
            "contents": [
                {"role": "user", "parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}
            ]
        }
        try:
            resp = requests.post(url, json=payload, timeout=30.0)
            if resp.ok:
                data = resp.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
        except Exception as e:
            logger.error(f"Gemini API call failed: {e}")
        return None

    def _call_openai(self, system_prompt: str, user_prompt: str) -> Optional[str]:
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": 0.2
        }
        try:
            resp = requests.post(url, json=payload, headers=headers, timeout=3.0)
            if resp.ok:
                return resp.json()["choices"][0]["message"]["content"]
        except Exception:
            pass
        return None
