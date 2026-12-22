# Agentic RAG over Wikipedia

Full-stack agentic RAG system implementing the pipeline diagram you provided:
Query Rewriter → Orchestrator → hybrid retrieval (ChromaDB + BM25) → RRF re-rank
→ Relevance Evaluator → self-correcting retry loop → grounded/direct/safe answer
→ conversation memory. LLM calls use **Groq**. Frontend is **React** (real chat UI,
auth, sidebar history, SSE streaming) — no Swagger docs page.

- `backend/` — FastAPI + LangGraph + Groq + ChromaDB/BM25. See `backend/README.md`.
- `frontend/` — React (Vite) chat app.

## Quick start

```bash
# 1. Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # add your GROQ_API_KEY
cd ingestion && python fetch_wikipedia.py && python make_multiformat.py && python ingest.py && cd ..
uvicorn app.main:app --reload --port 8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173, sign up, and start chatting.
