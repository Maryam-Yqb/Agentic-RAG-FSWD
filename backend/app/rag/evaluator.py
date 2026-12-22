"""LLM Call 3: Document Relevance Evaluator - checks whether the re-ranked
documents are relevant and sufficient for BOTH the original query and the
rewritten query. Also implements the Retry Limit Check (application logic)."""
import json
from ..groq_client import call_groq
from ..config import settings
from .state import GraphState


def _docs_to_text(docs: list[dict]) -> str:
    if not docs:
        return "(no documents retrieved)"
    parts = []
    for i, d in enumerate(docs):
        snippet = d["text"][:500]
        parts.append(f"[{i+1}] source={d['source']} ({d['doc_type']}): {snippet}")
    return "\n\n".join(parts)


def evaluate_relevance(state: GraphState) -> GraphState:
    docs = state.get("reranked_docs", [])
    print(f"DEBUG: Evaluating {len(docs)} reranked documents")
    
    prompt = f"""You are a strict relevance judge for a RAG system. Given the
original question, the rewritten search query, and the retrieved document
snippets, decide if the documents are relevant AND sufficient to answer the
question fully.

Original question: {state["original_query"]}
Rewritten query: {state["rewritten_query"]}

Retrieved documents:
{_docs_to_text(docs)}

Respond ONLY with JSON:
{{"sufficient": true/false, "feedback": "if not sufficient, explain briefly what
is missing or how the search query should change; else empty string"}}"""

    raw = call_groq([{"role": "user", "content": prompt}], temperature=0.0, json_mode=True)
    try:
        parsed = json.loads(raw)
        state["is_relevant"] = bool(parsed.get("sufficient", False))
        state["evaluator_feedback"] = parsed.get("feedback", "")
        print(f"DEBUG: Evaluator result - sufficient: {state['is_relevant']}, feedback: {state['evaluator_feedback']}")
    except Exception as e:
        print(f"DEBUG: Evaluator parsing failed: {e}")
        state["is_relevant"] = len(docs) > 0
        state["evaluator_feedback"] = ""
    return state


def route_after_evaluator(state: GraphState) -> str:
    if state.get("is_relevant"):
        return "generate_grounded"
    return "retry_check"


def route_after_retry_check(state: GraphState) -> str:
    """Retry Limit Check diamond: pure routing, no state mutation."""
    max_retries = state.get("max_retries", settings.max_retries)
    current_retry = state.get("retry_count", 0)
    print(f"DEBUG: Retry check - current: {current_retry}, max: {max_retries}")
    if current_retry < max_retries:
        return "increment_retry"
    return "safe_response"


def increment_retry_count(state: GraphState) -> GraphState:
    """Increment Retry Count box (Yes branch only), runs before the
    Query Rewriter improves the query and we loop back to retrieval."""
    current_count = state.get("retry_count", 0)
    state["retry_count"] = current_count + 1
    print(f"DEBUG: Incremented retry_count from {current_count} to {state['retry_count']}")
    return state
