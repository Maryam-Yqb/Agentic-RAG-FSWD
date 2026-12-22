"""Main LLM Call box (both branches):
- direct_answer: no RAG needed, answer from prompt + conversation history
- grounded_answer: RAG branch, answer using original+rewritten query, retrieved
  docs, and conversation history, with source citations
- safe_response: not enough relevant info was found (fallback, not an LLM call
  by default — kept deterministic and fast)
"""
from ..groq_client import stream_groq
from .state import GraphState
from .query_rewriter import _history_to_text


def build_direct_messages(state: GraphState) -> list[dict]:
    system = "You are a helpful, knowledgeable assistant. Answer using the conversation history and your own knowledge."
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": f"Conversation history:\n{_history_to_text(state.get('history', []))}\n\nQuestion: {state['original_query']}"},
    ]


def build_grounded_messages(state: GraphState) -> list[dict]:
    docs = state.get("reranked_docs", [])
    context = "\n\n".join(
        f"[Source {i+1}: {d['source']}]\n{d['text']}" for i, d in enumerate(docs)
    )
    system = (
        "You are a helpful assistant that answers ONLY using the provided sources. "
        "Cite sources inline using [Source N] matching the numbering given. "
        "If the sources don't fully cover something, say so instead of guessing."
    )
    user = f"""Conversation history:
{_history_to_text(state.get('history', []))}

Original question: {state['original_query']}
Rewritten/search query: {state['rewritten_query']}

Sources:
{context}

Answer the original question, citing sources as [Source N]."""
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def build_citations(state: GraphState) -> list[dict]:
    return [
        {
            "index": i + 1,
            "source": d["source"],
            "doc_type": d["doc_type"],
            "text": d.get("text", "")[:500],  # Include first 500 chars of source text
            "file_path": d.get("file_path", "")  # Include file path for document viewing
        }
        for i, d in enumerate(state.get("reranked_docs", []))
    ]


SAFE_RESPONSE_TEXT = (
    "I couldn't find enough relevant information in the knowledge base to answer "
    "that confidently. Could you rephrase the question or add more detail?"
)
