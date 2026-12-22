from typing import TypedDict, List, Dict, Optional


class Doc(TypedDict):
    id: str
    text: str
    source: str      # e.g. "Photosynthesis.pdf"
    doc_type: str     # pdf | docx | pptx | image | txt
    score: float


class GraphState(TypedDict, total=False):
    original_query: str
    history: List[Dict[str, str]]      # [{role, content}, ...]
    rewritten_query: str
    requires_rag: bool
    vector_hits: List[Doc]
    bm25_hits: List[Doc]
    reranked_docs: List[Doc]
    is_relevant: bool
    evaluator_feedback: str
    retry_count: int
    max_retries: int
    final_answer: str
    citations: List[Dict]
    route: str   # internal marker used for streaming/debug events
