"""LLM Call 1 (initial rewrite) and the retry-loop rewriter
(Query Rewriter box reused with evaluator feedback)."""
from ..groq_client import call_groq
from .state import GraphState


def _history_to_text(history: list[dict]) -> str:
    if not history:
        return "(no prior conversation)"
    lines = []
    for turn in history[-6:]:
        lines.append(f"{turn['role']}: {turn['content']}")
    return "\n".join(lines)


def rewrite_query(state: GraphState) -> GraphState:
    """LLM Call 1: rewrite the user's query using conversation context so it is
    self-contained (resolves pronouns, prior topic references, etc.)."""
    prompt = f"""You rewrite a user's latest message into a standalone, self-contained
question, using the conversation history for context (resolve "it", "that", "he/she",
follow-ups, etc). If the message is already standalone, return it unchanged.
Return ONLY the rewritten question, nothing else.

Conversation history:
{_history_to_text(state.get("history", []))}

Latest user message: {state["original_query"]}
"""
    rewritten = call_groq([{"role": "user", "content": prompt}], temperature=0.0).strip()
    state["rewritten_query"] = rewritten or state["original_query"]
    state["retry_count"] = 0
    return state


def improve_query_with_feedback(state: GraphState) -> GraphState:
    """Query Rewriter LLM Call (retry branch): improve the query using the
    Document Relevance Evaluator's feedback about why retrieval was insufficient."""
    prompt = f"""The previous search query below did not retrieve sufficient/relevant
documents. Improve it using the evaluator's feedback so it retrieves better results.
Return ONLY the improved search query, nothing else.

Original user question: {state["original_query"]}
Previous search query: {state["rewritten_query"]}
Evaluator feedback: {state.get("evaluator_feedback", "")}
"""
    improved = call_groq([{"role": "user", "content": prompt}], temperature=0.3).strip()
    state["rewritten_query"] = improved or state["rewritten_query"]
    return state
