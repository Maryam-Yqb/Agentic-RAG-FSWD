"""Thin wrapper around the Groq API used by every LLM call in the pipeline."""
from groq import Groq
from .config import settings

_client = Groq(api_key=settings.groq_api_key)


def call_groq(messages: list[dict], temperature: float = 0.2, model: str | None = None, json_mode: bool = False) -> str:
    """Non-streaming call. Used for query rewriting, orchestration, and evaluation
    (structured/fast decisions where we want the full text before proceeding)."""
    kwargs = {}
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    resp = _client.chat.completions.create(
        model=model or settings.groq_model,
        messages=messages,
        temperature=temperature,
        **kwargs,
    )
    return resp.choices[0].message.content


def stream_groq(messages: list[dict], temperature: float = 0.4, model: str | None = None):
    """Streaming generator. Used for the final Main LLM Call so the frontend can
    render tokens as they arrive."""
    stream = _client.chat.completions.create(
        model=model or settings.groq_model,
        messages=messages,
        temperature=temperature,
        stream=True,
    )
    for chunk in stream:
        delta = chunk.choices[0].delta.content
        if delta:
            yield delta
