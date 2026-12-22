"""Retrieve Documents box: ChromaDB vector search (not an LLM call).
BM25 keyword search runs alongside it; both feed the RRF re-ranker."""
import pickle
import chromadb
from sentence_transformers import SentenceTransformer
from ..config import settings
from .state import GraphState, Doc

_embedder = SentenceTransformer("all-MiniLM-L6-v2")
_chroma_client = chromadb.PersistentClient(path=settings.chroma_dir)
_collection = _chroma_client.get_or_create_collection("wikipedia_chunks")

# Check collection size on startup
try:
    collection_count = _collection.count()
    print(f"INFO: ChromaDB collection 'wikipedia_chunks' contains {collection_count} documents")
except Exception as e:
    print(f"ERROR: Failed to check ChromaDB collection: {e}")

try:
    with open(settings.bm25_index_path, "rb") as f:
        _bm25_data = pickle.load(f)
    _bm25 = _bm25_data["bm25"]
    _bm25_chunks = _bm25_data["chunks"]  # list[dict(id, text, source, doc_type)]
    print(f"INFO: BM25 index loaded with {len(_bm25_chunks)} chunks")
except FileNotFoundError:
    _bm25, _bm25_chunks = None, []
    print("WARNING: BM25 index file not found - BM25 search will be disabled")


def _vector_search(query: str, k: int = 8) -> list[Doc]:
    q_emb = _embedder.encode([query]).tolist()
    res = _collection.query(query_embeddings=q_emb, n_results=k)
    docs: list[Doc] = []
    if not res["ids"]:
        return docs
    for i, doc_id in enumerate(res["ids"][0]):
        meta = res["metadatas"][0][i]
        docs.append(Doc(
            id=doc_id,
            text=res["documents"][0][i],
            source=meta.get("source", "unknown"),
            doc_type=meta.get("doc_type", "txt"),
            score=1 - res["distances"][0][i],
        ))
    return docs


def _bm25_search(query: str, k: int = 8) -> list[Doc]:
    if _bm25 is None:
        return []
    tokenized = query.lower().split()
    scores = _bm25.get_scores(tokenized)
    ranked = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:k]
    docs: list[Doc] = []
    for idx in ranked:
        chunk = _bm25_chunks[idx]
        docs.append(Doc(
            id=chunk["id"],
            text=chunk["text"],
            source=chunk["source"],
            doc_type=chunk["doc_type"],
            score=float(scores[idx]),
        ))
    return docs


def retrieve_documents(state: GraphState) -> GraphState:
    query = state["rewritten_query"]
    vector_hits = _vector_search(query)
    bm25_hits = _bm25_search(query)
    
    print(f"DEBUG: Retrieved {len(vector_hits)} vector hits and {len(bm25_hits)} BM25 hits for query: '{query}'")
    if vector_hits:
        print(f"DEBUG: Top vector hit: {vector_hits[0]['source']} (score: {vector_hits[0]['score']:.3f})")
    if bm25_hits:
        print(f"DEBUG: Top BM25 hit: {bm25_hits[0]['source']} (score: {bm25_hits[0]['score']:.3f})")
    
    state["vector_hits"] = vector_hits
    state["bm25_hits"] = bm25_hits
    return state
