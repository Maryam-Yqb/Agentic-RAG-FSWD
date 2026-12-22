"""LLM Call 2: Orchestrator - decides whether the query requires RAG (retrieval)
or can be answered directly (chit-chat, math, general reasoning, follow-up
clarification that doesn't need new facts)."""
import json
from ..groq_client import call_groq
from .state import GraphState


def decide_requires_rag(state: GraphState) -> GraphState:
    prompt = f"""Decide whether answering the question below requires looking up
factual/encyclopedic information from a knowledge base (RAG), or whether it can be
answered directly (greetings, opinions, math, general reasoning, or something already
fully answered earlier in the conversation).

Question: {state["rewritten_query"]}

Respond ONLY with JSON: {{"requires_rag": true}} or {{"requires_rag": false}}"""

    raw = call_groq(
        [{"role": "user", "content": prompt}],
        temperature=0.0,
        json_mode=True,
    )
    try:
        parsed = json.loads(raw)
        state["requires_rag"] = bool(parsed.get("requires_rag", True))
    except Exception:
        state["requires_rag"] = True
    return state


def route_after_orchestrator(state: GraphState) -> str:
    return "retrieve" if state.get("requires_rag") else "direct_answer"
