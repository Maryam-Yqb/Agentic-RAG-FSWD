import json
import logging
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from .. import models, schemas, auth
from ..config import settings
from ..database import get_db
from ..rag.graph import rag_graph
from ..rag.generator import build_direct_messages, build_grounded_messages, build_citations, SAFE_RESPONSE_TEXT
from ..groq_client import stream_groq

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.post("/stream")
def chat_stream(payload: schemas.ChatRequest, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    # Load Conversation History box
    if payload.conversation_id:
        convo = db.query(models.Conversation).filter(
            models.Conversation.id == payload.conversation_id, models.Conversation.user_id == user.id
        ).first()
        if not convo:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        convo = models.Conversation(user_id=user.id, title=payload.message[:40])
        db.add(convo)
        db.commit()
        db.refresh(convo)

    history = [{"role": m.role, "content": m.content} for m in convo.messages]
    
    # Store conversation_id as a simple value to avoid DetachedInstanceError
    conversation_id = convo.id

    # persist the user's message immediately
    user_msg = models.Message(conversation_id=conversation_id, role="user", content=payload.message)
    db.add(user_msg)
    db.commit()

    def event_generator():
        state = {
            "original_query": payload.message,
            "history": history,
            "max_retries": settings.max_retries,
            "retry_count": 0,
        }

        try:
            yield _sse("status", {"step": "rewriting_query"})
            # Invoke with increased recursion_limit to handle retry loops
            result = rag_graph.invoke(state, config={"recursion_limit": 50})

            route = result.get("route")
            citations = []

            if route == "direct":
                yield _sse("status", {"step": "generating"})
                messages = build_direct_messages(result)
                full_text = ""
                for token in stream_groq(messages):
                    full_text += token
                    yield _sse("token", {"text": token})

            elif route == "grounded":
                yield _sse("status", {"step": "generating_grounded"})
                citations = build_citations(result)
                messages = build_grounded_messages(result)
                full_text = ""
                for token in stream_groq(messages):
                    full_text += token
                    yield _sse("token", {"text": token})

            else:  # safe response
                full_text = SAFE_RESPONSE_TEXT
                yield _sse("token", {"text": full_text})

        except Exception as e:
            # Surface any pipeline failure (bad model name, Groq API error,
            # etc.) to the frontend instead of hanging forever on a status
            # label with no further events.
            yield _sse("token", {"text": f"\n\n⚠️ Something went wrong: {e}"})
            yield _sse("done", {"conversation_id": conversation_id, "citations": []})
            return

        # Save Query and Response -> Conversation Memory box
        try:
            assistant_msg = models.Message(
                conversation_id=conversation_id,
                role="assistant",
                content=full_text,
                citations=json.dumps(citations) if citations else None,
            )
            db.add(assistant_msg)
            db.commit()
        except Exception as db_error:
            # Log the error but don't let it prevent stream completion
            logging.error(f"Failed to save assistant message to database: {db_error}")
            db.rollback()  # Clean up the failed transaction

        # Always send done event regardless of database operation success
        yield _sse("done", {"conversation_id": conversation_id, "citations": citations})

    return StreamingResponse(event_generator(), media_type="text/event-stream")