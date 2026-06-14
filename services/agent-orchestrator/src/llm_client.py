"""
Multi-provider LLM client for NexaMind agents.

Set LLM_PROVIDER in .env.local to choose:
  anthropic  — Claude claude-sonnet-4-6 (default, $5 free credits on signup)
  gemini     — Google Gemini 1.5 Flash (completely FREE tier, 15 rpm)
  groq       — Groq Llama / Mixtral  (completely FREE tier, fast)
  openrouter — OpenRouter (many free models, $1 free credits)
"""

from __future__ import annotations
import os
import json
import logging
from typing import Any

logger = logging.getLogger(__name__)


# ── Unified response shape ─────────────────────────────────────────────────────

class LLMResponse:
    def __init__(self, text: str, model: str, provider: str):
        self.text = text
        self.model = model
        self.provider = provider


# ── Base ───────────────────────────────────────────────────────────────────────

class BaseLLMClient:
    async def complete(self, system: str, user: str, max_tokens: int = 2048) -> LLMResponse:
        raise NotImplementedError


# ── Anthropic (Claude) ─────────────────────────────────────────────────────────

class AnthropicClient(BaseLLMClient):
    def __init__(self, api_key: str, model: str = "claude-sonnet-4-6"):
        import anthropic
        self._client = anthropic.AsyncAnthropic(api_key=api_key)
        self.model = model

    async def complete(self, system: str, user: str, max_tokens: int = 2048) -> LLMResponse:
        msg = await self._client.messages.create(
            model=self.model,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": user}],
        )
        return LLMResponse(
            text=msg.content[0].text,
            model=self.model,
            provider="anthropic",
        )


# ── Google Gemini (FREE tier available) ───────────────────────────────────────

class GeminiClient(BaseLLMClient):
    """
    Free tier: 15 requests/min, 1M tokens/day — plenty for testing.
    Get key: https://aistudio.google.com/app/apikey (no credit card)
    """
    def __init__(self, api_key: str, model: str = "gemini-1.5-flash"):
        self.api_key = api_key
        self.model = model

    async def complete(self, system: str, user: str, max_tokens: int = 2048) -> LLMResponse:
        import httpx
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        payload = {
            "contents": [{"role": "user", "parts": [{"text": f"{system}\n\n{user}"}]}],
            "generationConfig": {"maxOutputTokens": max_tokens, "temperature": 0.3},
        }
        async with httpx.AsyncClient(timeout=60) as http:
            resp = await http.post(url, params={"key": self.api_key}, json=payload)
            resp.raise_for_status()
            data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return LLMResponse(text=text, model=self.model, provider="gemini")


# ── Groq (FREE tier — very fast) ──────────────────────────────────────────────

class GroqClient(BaseLLMClient):
    """
    Free tier: 14,400 requests/day, 30 req/min.
    Get key: https://console.groq.com (no credit card)
    Models: llama-3.3-70b-versatile, mixtral-8x7b-32768, gemma2-9b-it
    """
    def __init__(self, api_key: str, model: str = "llama-3.3-70b-versatile"):
        self.api_key = api_key
        self.model = model

    async def complete(self, system: str, user: str, max_tokens: int = 2048) -> LLMResponse:
        import httpx
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "max_tokens": max_tokens,
            "temperature": 0.3,
        }
        async with httpx.AsyncClient(timeout=60) as http:
            resp = await http.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json=payload,
            )
            resp.raise_for_status()
        text = resp.json()["choices"][0]["message"]["content"]
        return LLMResponse(text=text, model=self.model, provider="groq")


# ── OpenRouter (FREE models available) ────────────────────────────────────────

class OpenRouterClient(BaseLLMClient):
    """
    $1 free credits on signup. Many free models (marked :free on their site).
    Free models: google/gemma-2-9b-it:free, meta-llama/llama-3.1-8b-instruct:free
    Get key: https://openrouter.ai/keys
    """
    def __init__(self, api_key: str, model: str = "google/gemma-2-9b-it:free"):
        self.api_key = api_key
        self.model = model

    async def complete(self, system: str, user: str, max_tokens: int = 2048) -> LLMResponse:
        import httpx
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "max_tokens": max_tokens,
        }
        async with httpx.AsyncClient(timeout=60) as http:
            resp = await http.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "HTTP-Referer": "https://nexamind.io",
                    "X-Title": "NexaMind",
                },
                json=payload,
            )
            resp.raise_for_status()
        text = resp.json()["choices"][0]["message"]["content"]
        return LLMResponse(text=text, model=self.model, provider="openrouter")


# ── Factory ────────────────────────────────────────────────────────────────────

def create_llm_client() -> BaseLLMClient:
    """
    Create the right LLM client based on LLM_PROVIDER config.
    Falls back to reading from environment if config not loaded.
    """
    try:
        from .config import settings
        provider = settings.llm_provider.lower()
        model_override = settings.llm_model
        anthropic_key  = settings.anthropic_api_key
        gemini_key     = settings.gemini_api_key
        groq_key       = settings.groq_api_key
        openrouter_key = settings.openrouter_api_key
    except Exception:
        provider       = os.getenv("LLM_PROVIDER", "anthropic").lower()
        model_override = os.getenv("LLM_MODEL")
        anthropic_key  = os.getenv("ANTHROPIC_API_KEY")
        gemini_key     = os.getenv("GEMINI_API_KEY")
        groq_key       = os.getenv("GROQ_API_KEY")
        openrouter_key = os.getenv("OPENROUTER_API_KEY")

    if provider == "gemini":
        if not gemini_key:
            raise ValueError("GEMINI_API_KEY not set. Free key: https://aistudio.google.com/app/apikey")
        model = model_override or "gemini-1.5-flash"
        logger.info(f"🆓 Using Google Gemini ({model}) — free tier")
        return GeminiClient(api_key=gemini_key, model=model)

    elif provider == "groq":
        if not groq_key:
            raise ValueError("GROQ_API_KEY not set. Free key: https://console.groq.com")
        model = model_override or "llama-3.3-70b-versatile"
        logger.info(f"🆓 Using Groq ({model}) — free tier")
        return GroqClient(api_key=groq_key, model=model)

    elif provider == "openrouter":
        if not openrouter_key:
            raise ValueError("OPENROUTER_API_KEY not set. Key: https://openrouter.ai/keys")
        model = model_override or "google/gemma-2-9b-it:free"
        logger.info(f"Using OpenRouter ({model})")
        return OpenRouterClient(api_key=openrouter_key, model=model)

    else:  # anthropic (default)
        if not anthropic_key:
            raise ValueError(
                "No API key configured!\n"
                "  Option 1 (Anthropic, $5 free): set ANTHROPIC_API_KEY in .env.local\n"
                "  Option 2 (Gemini, FREE):       set LLM_PROVIDER=gemini + GEMINI_API_KEY\n"
                "  Option 3 (Groq, FREE):         set LLM_PROVIDER=groq   + GROQ_API_KEY\n"
            )
        model = model_override or "claude-sonnet-4-6"
        logger.info(f"Using Anthropic Claude ({model})")
        return AnthropicClient(api_key=anthropic_key, model=model)
