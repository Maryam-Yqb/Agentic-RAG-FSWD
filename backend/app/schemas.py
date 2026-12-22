from pydantic import BaseModel
from typing import Optional, List
import datetime

class SignupRequest(BaseModel):
    username: str
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str

class ConversationOut(BaseModel):
    id: int
    title: str
    created_at: datetime.datetime
    class Config:
        from_attributes = True

class MessageOut(BaseModel):
    id: int
    role: str
    content: str
    citations: Optional[str] = None
    created_at: datetime.datetime
    class Config:
        from_attributes = True

class ChatRequest(BaseModel):
    conversation_id: Optional[int] = None
    message: str
