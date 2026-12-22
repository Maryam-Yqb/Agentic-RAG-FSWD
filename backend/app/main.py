from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from .routers import auth_router, conversation_router, chat_router

Base.metadata.create_all(bind=engine)

# docs_url/redoc_url/openapi_url disabled on purpose — this ships a real React
# chat UI, not the Swagger/OpenAPI docs page.
app = FastAPI(title="Agentic RAG (Wikipedia)", docs_url=None, redoc_url=None, openapi_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(conversation_router.router)
app.include_router(chat_router.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
