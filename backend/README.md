# Agentic RAG over Wikipedia — Backend (FastAPI + LangGraph + Groq)

Implements your pipeline diagram exactly:

User Query → Load History → Query Rewriter (LLM1) → Orchestrator (LLM2: needs RAG?)
  ├─ No  → Main LLM Call (direct) → Return
  └─ Yes → Retrieve (ChromaDB) → Re-rank (RRF) → Evaluator (LLM3)
             ├─ sufficient → Main LLM Call (grounded, w/ citations) → Return
             └─ insufficient → Retry limit check
                    ├─ retries left → Increment retry → Query Rewriter (LLM, feedback) → back to Retrieve
                    └─ no retries   → Safe Response → Return
→ Save Query+Response (Conversation Memory / SQLite)

No Swagger: `docs_url`, `redoc_url`, `openapi_url` are disabled in `app/main.py`.
The React app in `../frontend` is the only UI.

## 1. Setup

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then paste your GROQ_API_KEY into .env
```

For image/PDF OCR during ingestion, also install (Ubuntu/Debian):
```bash
sudo apt-get install tesseract-ocr poppler-utils
```

Get a free Groq API key at https://console.groq.com/keys — pick a model such as
`llama-3.1-70b-versatile` or `llama-3.1-8b-instant` for `GROQ_MODEL` in `.env`.

## 2. Build the knowledge base (Wikipedia, multiple formats)

```bash
cd ingestion
python fetch_wikipedia.py       # pulls articles from Wikipedia's API (edit TOPICS to expand)
python make_multiformat.py      # converts a mix into .pdf/.docx/.pptx/images, rest stay .txt
python ingest.py                # extracts (unstructured) -> chunks -> embeds -> ChromaDB + BM25
```

## 3. Run the API

```bash
cd ..
uvicorn app.main:app --reload --port 8000
```

## Endpoints (consumed by the React frontend, no Swagger UI)
- `POST /api/auth/signup`, `POST /api/auth/login`
- `GET/POST /api/conversations`, `GET /api/conversations/{id}/messages`
- `POST /api/chat/stream` — SSE stream of the full agentic pipeline

## Notes
- Retry limit is `MAX_RETRIES` in `.env` (default 3), matching your diagram's retry loop.
- Re-ranking uses Reciprocal Rank Fusion (RRF) over ChromaDB vector hits + BM25 hits.
- Citations returned with every grounded answer show which source file backed it.
