"""Re-rank Documents box: Reciprocal Rank Fusion (RRF) — not an LLM call.
Combines the vector-search ranking and BM25 ranking into one fused ranking."""
from .state import GraphState, Doc

RRF_K = 60  # standard RRF constant


def _rrf_fuse(rankings: list[list[Doc]], top_n: int = 6) -> list[Doc]:
    scores: dict[str, float] = {}
    doc_lookup: dict[str, Doc] = {}

    for ranking in rankings:
        for rank, doc in enumerate(ranking):
            scores[doc["id"]] = scores.get(doc["id"], 0.0) + 1.0 / (RRF_K + rank + 1)
            doc_lookup[doc["id"]] = doc

    fused_ids = sorted(scores.keys(), key=lambda i: scores[i], reverse=True)[:top_n]
    return [dict(doc_lookup[i], score=scores[i]) for i in fused_ids]


def rerank_documents(state: GraphState) -> GraphState:
    fused = _rrf_fuse([state.get("vector_hits", []), state.get("bm25_hits", [])])
    state["reranked_docs"] = fused
    return state
