from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from .. import models, schemas, auth
from ..database import get_db

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.get("/", response_model=List[schemas.ConversationOut])
def list_conversations(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    return (
        db.query(models.Conversation)
        .filter(models.Conversation.user_id == user.id)
        .order_by(models.Conversation.created_at.desc())
        .all()
    )


@router.post("/", response_model=schemas.ConversationOut)
def create_conversation(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    convo = models.Conversation(user_id=user.id, title="New Chat")
    db.add(convo)
    db.commit()
    db.refresh(convo)
    return convo


@router.get("/{conversation_id}/messages", response_model=List[schemas.MessageOut])
def get_messages(conversation_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    convo = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id, models.Conversation.user_id == user.id
    ).first()
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return convo.messages


@router.delete("/{conversation_id}")
def delete_conversation(conversation_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    convo = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id, models.Conversation.user_id == user.id
    ).first()
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete(convo)
    db.commit()
    return {"ok": True}
