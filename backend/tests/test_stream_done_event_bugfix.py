"""
Bug Condition Exploration Test for Stream Done Event Reliability

**Validates: Requirements 1.1, 1.2**

CRITICAL: This test MUST FAIL on unfixed code - failure confirms the bug exists.
DO NOT attempt to fix the test or the code when it fails.

The test verifies that when db.commit() raises an exception after successful token generation,
the generator still yields a "done" event. On UNFIXED code, this test will FAIL because the
database operations are outside the try-except block, causing the generator to terminate
without sending the "done" event.

Expected outcome on UNFIXED code:
- Test FAILS (this is correct - it proves the bug exists)
- Counterexample: Generator terminates without 'done' event when db.commit() raises exception
"""

import json
import pytest
from unittest.mock import Mock, patch, MagicMock
from sqlalchemy.exc import OperationalError, DatabaseError, IntegrityError
from sqlalchemy.orm import Session

from app.routers.chat_router import chat_stream
from app import models, schemas


async def collect_sse_events(response):
    """
    Helper to collect all SSE events from a StreamingResponse.
    Parses the event stream and returns a list of (event_type, data) tuples.
    """
    events = []
    chunks = []
    
    # Consume the async generator
    async for chunk in response.body_iterator:
        if isinstance(chunk, bytes):
            chunks.append(chunk)
        else:
            chunks.append(chunk.encode('utf-8'))
    
    content = b"".join(chunks).decode("utf-8")
    
    # Parse SSE format: "event: <type>\ndata: <json>\n\n"
    lines = content.strip().split("\n\n")
    for block in lines:
        if not block:
            continue
        parts = block.split("\n")
        if len(parts) >= 2:
            event_line = parts[0]
            data_line = parts[1]
            
            if event_line.startswith("event: ") and data_line.startswith("data: "):
                event_type = event_line[7:].strip()
                data_json = data_line[6:].strip()
                data = json.loads(data_json)
                events.append((event_type, data))
    
    return events


class TestBugConditionDatabaseFailurePreventseDoneEvent:
    """
    Property 1: Bug Condition - Database Failure Prevents Done Event
    
    Test that when db.commit() raises an exception after successful token generation,
    the generator still yields a "done" event with conversation_id and citations.
    
    This test will FAIL on unfixed code, proving the bug exists.
    """
    
    @pytest.fixture
    def mock_db_session(self):
        """Create a mock database session."""
        db = Mock(spec=Session)
        db.query.return_value.filter.return_value.first.return_value = None
        return db
    
    @pytest.fixture
    def mock_user(self):
        """Create a mock user."""
        user = Mock(spec=models.User)
        user.id = 1
        return user
    
    @pytest.fixture
    def mock_conversation(self):
        """Create a mock conversation."""
        convo = Mock(spec=models.Conversation)
        convo.id = 123
        convo.messages = []
        return convo
    
    @pytest.mark.asyncio
    async def test_database_lock_timeout_prevents_done_event(
        self, mock_db_session, mock_user, mock_conversation
    ):
        """
        Test Case 1: Database Lock Timeout
        
        Simulates database lock timeout during db.commit() after successful token generation.
        On UNFIXED code, this test will FAIL because the generator terminates without
        yielding the "done" event.
        
        Expected counterexample on unfixed code:
        - Generator terminates with OperationalError
        - No "done" event in collected events
        - Frontend stuck in loading state
        """
        # Setup: Mock conversation creation
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = [None, None, None]  # user_msg, convo, assistant_msg
        mock_db_session.commit.side_effect = [
            None,  # First commit for conversation creation
            None,  # Second commit for user message
            OperationalError("database is locked", None, None),  # Third commit fails
        ]
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 123)
        
        # Mock RAG pipeline to return successful generation
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                mock_rag.invoke.return_value = {
                    "route": "direct",
                    "original_query": "test query",
                }
                mock_stream.return_value = iter(["Hello", " ", "World"])
                
                # Execute
                payload = schemas.ChatRequest(message="test query", conversation_id=None)
                
                with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                    with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                        response = chat_stream(payload, mock_db_session, mock_user)
                        
                        # Collect all events
                        try:
                            events = await collect_sse_events(response)
                        except OperationalError:
                            # On unfixed code, the exception will propagate
                            events = []
                        
                        # Assert: Check if "done" event was sent
                        event_types = [event[0] for event in events]
                        
                        # CRITICAL: This assertion will FAIL on unfixed code
                        # because the generator terminates without yielding "done"
                        assert "done" in event_types, (
                            "Bug confirmed: Generator terminated without 'done' event "
                            "when db.commit() raised OperationalError('database is locked')"
                        )
                        
                        # If we reach here (on fixed code), verify done event has correct data
                        done_events = [e for e in events if e[0] == "done"]
                        assert len(done_events) == 1, "Should have exactly one 'done' event"
                        
                        done_data = done_events[0][1]
                        assert "conversation_id" in done_data, "'done' event must have conversation_id"
                        assert "citations" in done_data, "'done' event must have citations"
    
    @pytest.mark.asyncio
    async def test_connection_lost_prevents_done_event(
        self, mock_db_session, mock_user, mock_conversation
    ):
        """
        Test Case 2: Database Connection Lost
        
        Simulates connection failure during db.commit() after successful token generation.
        On UNFIXED code, this test will FAIL.
        """
        # Setup
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = [None, None, None]
        mock_db_session.commit.side_effect = [
            None,
            None,
            DatabaseError("connection lost", None, None),
        ]
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 123)
        
        # Mock RAG pipeline
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                mock_rag.invoke.return_value = {
                    "route": "grounded",
                    "original_query": "test query",
                    "retrieved_chunks": [{"content": "test", "metadata": {"source": "test.pdf"}}],
                }
                mock_stream.return_value = iter(["Answer"])
                
                # Execute
                payload = schemas.ChatRequest(message="test query", conversation_id=None)
                
                with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                    with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                        with patch("app.routers.chat_router.build_citations") as mock_citations:
                            with patch("app.routers.chat_router.build_grounded_messages") as mock_msgs:
                                mock_citations.return_value = [{"source": "test.pdf"}]
                                mock_msgs.return_value = []
                                
                                response = chat_stream(payload, mock_db_session, mock_user)
                                
                                try:
                                    events = await collect_sse_events(response)
                                except DatabaseError:
                                    events = []
                                
                                event_types = [event[0] for event in events]
                                
                                # CRITICAL: This will FAIL on unfixed code
                                assert "done" in event_types, (
                                    "Bug confirmed: Generator terminated without 'done' event "
                                    "when db.commit() raised DatabaseError('connection lost')"
                                )
                                
                                # Verify done event data
                                done_events = [e for e in events if e[0] == "done"]
                                assert len(done_events) == 1
                                assert "conversation_id" in done_events[0][1]
                                assert "citations" in done_events[0][1]
    
    @pytest.mark.asyncio
    async def test_integrity_constraint_prevents_done_event(
        self, mock_db_session, mock_user, mock_conversation
    ):
        """
        Test Case 3: Integrity Constraint Violation
        
        Simulates integrity constraint violation during db.add() after token generation.
        On UNFIXED code, this test will FAIL.
        """
        # Setup
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 123)
        
        # First two adds succeed (convo, user_msg), third add fails (assistant_msg)
        call_count = [0]
        def add_side_effect(obj):
            call_count[0] += 1
            if call_count[0] == 3:  # Third add is the assistant message
                raise IntegrityError("constraint violation", None, None)
        
        mock_db_session.add.side_effect = add_side_effect
        mock_db_session.commit.side_effect = [None, None]  # First two commits succeed
        
        # Mock RAG pipeline
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                mock_rag.invoke.return_value = {
                    "route": "direct",
                    "original_query": "test query",
                }
                mock_stream.return_value = iter(["Response"])
                
                # Execute
                payload = schemas.ChatRequest(message="test query", conversation_id=None)
                
                with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                    with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                        response = chat_stream(payload, mock_db_session, mock_user)
                        
                        try:
                            events = await collect_sse_events(response)
                        except IntegrityError:
                            events = []
                        
                        event_types = [event[0] for event in events]
                        
                        # CRITICAL: This will FAIL on unfixed code
                        assert "done" in event_types, (
                            "Bug confirmed: Generator terminated without 'done' event "
                            "when db.add() raised IntegrityError('constraint violation')"
                        )
                        
                        # Verify done event data
                        done_events = [e for e in events if e[0] == "done"]
                        assert len(done_events) == 1
                        assert "conversation_id" in done_events[0][1]
                        assert "citations" in done_events[0][1]


class TestPreservationSuccessfulOperations:
    """
    Property 2: Preservation - Successful Operations and Pipeline Errors
    
    These tests verify that the baseline behavior that must be preserved continues
    to work correctly on UNFIXED code. These tests should PASS on unfixed code.
    
    **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
    """
    
    @pytest.fixture
    def mock_db_session(self):
        """Create a mock database session."""
        db = Mock(spec=Session)
        db.query.return_value.filter.return_value.first.return_value = None
        return db
    
    @pytest.fixture
    def mock_user(self):
        """Create a mock user."""
        user = Mock(spec=models.User)
        user.id = 1
        return user
    
    @pytest.mark.asyncio
    async def test_successful_flow_done_event_sent(self, mock_db_session, mock_user):
        """
        Test 1: Successful flow - RAG pipeline succeeds, tokens stream, database saves, "done" event sent
        
        This test verifies that when all operations succeed (RAG pipeline, token streaming,
        database save), the "done" event is sent with correct conversation_id and citations.
        
        This test MUST PASS on unfixed code to establish baseline behavior.
        
        **Validates: Requirements 3.2, 3.3**
        """
        # Setup: Mock conversation creation and successful database operations
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = [None, None, None]  # convo, user_msg, assistant_msg
        mock_db_session.commit.side_effect = [None, None, None]  # All commits succeed
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 123)
        
        # Mock RAG pipeline for "direct" route (successful generation)
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                mock_rag.invoke.return_value = {
                    "route": "direct",
                    "original_query": "test query",
                }
                mock_stream.return_value = iter(["Hello", " ", "World", "!"])
                
                # Execute
                payload = schemas.ChatRequest(message="test query", conversation_id=None)
                
                with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                    with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                        response = chat_stream(payload, mock_db_session, mock_user)
                        
                        # Collect all events
                        events = await collect_sse_events(response)
                        
                        # Assert: Verify "done" event is sent
                        event_types = [event[0] for event in events]
                        assert "done" in event_types, "Successful flow must send 'done' event"
                        
                        # Verify done event has correct data
                        done_events = [e for e in events if e[0] == "done"]
                        assert len(done_events) == 1, "Should have exactly one 'done' event"
                        
                        done_data = done_events[0][1]
                        assert "conversation_id" in done_data, "'done' event must have conversation_id"
                        assert done_data["conversation_id"] == 123, "conversation_id must match created conversation"
                        assert "citations" in done_data, "'done' event must have citations"
                        
                        # Verify tokens were streamed
                        token_events = [e for e in events if e[0] == "token"]
                        assert len(token_events) > 0, "Tokens must be streamed"
                        
                        # Verify full response was streamed token by token
                        streamed_text = "".join([e[1]["text"] for e in token_events])
                        assert streamed_text == "Hello World!", "Full response must be streamed token by token"
    
    @pytest.mark.asyncio
    async def test_successful_flow_with_citations(self, mock_db_session, mock_user):
        """
        Test 1b: Successful flow with grounded route (with citations)
        
        This test verifies that when RAG pipeline uses grounded route with citations,
        the "done" event includes the citations array.
        
        **Validates: Requirements 3.2, 3.3**
        """
        # Setup
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = [None, None, None]
        mock_db_session.commit.side_effect = [None, None, None]
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 456)
        
        # Mock RAG pipeline for "grounded" route with citations
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                with patch("app.routers.chat_router.build_citations") as mock_citations:
                    with patch("app.routers.chat_router.build_grounded_messages") as mock_msgs:
                        mock_rag.invoke.return_value = {
                            "route": "grounded",
                            "original_query": "What is AI?",
                            "retrieved_chunks": [
                                {"content": "AI is artificial intelligence", "metadata": {"source": "ai.pdf", "page": 1}}
                            ],
                        }
                        mock_stream.return_value = iter(["AI", " is", " amazing"])
                        mock_citations.return_value = [
                            {"source": "ai.pdf", "page": 1, "text": "AI is artificial intelligence"}
                        ]
                        mock_msgs.return_value = []
                        
                        # Execute
                        payload = schemas.ChatRequest(message="What is AI?", conversation_id=None)
                        
                        with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                            with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                                response = chat_stream(payload, mock_db_session, mock_user)
                                
                                # Collect all events
                                events = await collect_sse_events(response)
                                
                                # Assert: Verify "done" event with citations
                                event_types = [event[0] for event in events]
                                assert "done" in event_types, "Successful grounded flow must send 'done' event"
                                
                                done_events = [e for e in events if e[0] == "done"]
                                assert len(done_events) == 1
                                
                                done_data = done_events[0][1]
                                assert "conversation_id" in done_data
                                assert done_data["conversation_id"] == 456
                                assert "citations" in done_data
                                assert len(done_data["citations"]) > 0, "Citations must be included in 'done' event"
                                assert done_data["citations"][0]["source"] == "ai.pdf"
    
    @pytest.mark.asyncio
    async def test_rag_pipeline_error_yields_error_token_and_done_event(self, mock_db_session, mock_user):
        """
        Test 2: RAG pipeline error - exception in RAG pipeline yields error token and "done" event
        
        This test verifies the existing error handling behavior (lines 65-70 in chat_router.py).
        When the RAG pipeline raises an exception, an error message token is yielded followed
        by a "done" event with empty citations.
        
        This test MUST PASS on unfixed code to establish baseline error handling behavior.
        
        **Validates: Requirements 3.1**
        """
        # Setup: Mock conversation creation
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = [None, None]  # convo, user_msg (no assistant_msg due to error)
        mock_db_session.commit.side_effect = [None, None]  # convo and user_msg commits
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 789)
        
        # Mock RAG pipeline to raise an exception (e.g., bad model name)
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            mock_rag.invoke.side_effect = Exception("Bad model name: invalid-model")
            
            # Execute
            payload = schemas.ChatRequest(message="test query", conversation_id=None)
            
            with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                    response = chat_stream(payload, mock_db_session, mock_user)
                    
                    # Collect all events
                    events = await collect_sse_events(response)
                    
                    # Assert: Verify error message token is sent
                    token_events = [e for e in events if e[0] == "token"]
                    assert len(token_events) > 0, "Error message token must be sent"
                    
                    # Verify error message content
                    error_text = token_events[0][1]["text"]
                    assert "Something went wrong" in error_text, "Error message must be informative"
                    assert "Bad model name" in error_text, "Error message must include exception details"
                    
                    # Assert: Verify "done" event is sent even on error
                    event_types = [event[0] for event in events]
                    assert "done" in event_types, "RAG pipeline error must still send 'done' event"
                    
                    # Verify done event has correct structure
                    done_events = [e for e in events if e[0] == "done"]
                    assert len(done_events) == 1, "Should have exactly one 'done' event"
                    
                    done_data = done_events[0][1]
                    assert "conversation_id" in done_data, "'done' event must have conversation_id"
                    assert done_data["conversation_id"] == 789
                    assert "citations" in done_data, "'done' event must have citations field"
                    assert done_data["citations"] == [], "Citations should be empty array on error"
    
    @pytest.mark.asyncio
    async def test_user_message_persisted_immediately(self, mock_db_session, mock_user):
        """
        Test 3: User message persistence - user message is saved immediately before RAG pipeline starts
        
        This test verifies that the user's message is persisted to the database immediately
        before the RAG pipeline execution begins (lines 39-41 in chat_router.py).
        
        This test MUST PASS on unfixed code to establish baseline user message persistence behavior.
        
        **Validates: Requirements 3.4**
        """
        # Setup: Track database operations
        add_calls = []
        commit_calls = []
        
        def track_add(obj):
            add_calls.append(obj)
        
        def track_commit():
            commit_calls.append(True)
        
        mock_db_session.query.return_value.filter.return_value.first.return_value = None
        mock_db_session.add.side_effect = track_add
        mock_db_session.commit.side_effect = track_commit
        mock_db_session.refresh.side_effect = lambda obj: setattr(obj, 'id', 999)
        
        # Mock RAG pipeline to verify user message was saved BEFORE pipeline execution
        rag_invoked = [False]
        
        def rag_invoke_with_check(state):
            rag_invoked[0] = True
            # At this point, user message should already be saved
            assert len(add_calls) >= 2, "User message must be saved before RAG pipeline starts"
            assert len(commit_calls) >= 2, "User message commit must occur before RAG pipeline starts"
            
            # Verify the second add was the user message
            user_msg = add_calls[1]
            assert hasattr(user_msg, 'role'), "Second add should be a Message object"
            if hasattr(user_msg, 'role'):
                assert user_msg.role == "user", "User message must be persisted first"
            
            return {
                "route": "direct",
                "original_query": state["original_query"],
            }
        
        with patch("app.routers.chat_router.rag_graph") as mock_rag:
            with patch("app.routers.chat_router.stream_groq") as mock_stream:
                mock_rag.invoke.side_effect = rag_invoke_with_check
                mock_stream.return_value = iter(["Response"])
                
                # Execute
                payload = schemas.ChatRequest(message="User query", conversation_id=None)
                
                with patch("app.routers.chat_router.get_db", return_value=mock_db_session):
                    with patch("app.routers.chat_router.auth.get_current_user", return_value=mock_user):
                        response = chat_stream(payload, mock_db_session, mock_user)
                        
                        # Collect all events (this triggers execution)
                        events = await collect_sse_events(response)
                        
                        # Assert: RAG pipeline was invoked (which verified user message persistence)
                        assert rag_invoked[0], "RAG pipeline should have been invoked"
                        
                        # Assert: Verify user message was saved
                        assert len(add_calls) >= 2, "User message must be added to session"
                        user_msg = add_calls[1]
                        assert user_msg.role == "user", "User message must have 'user' role"
                        assert user_msg.content == "User query", "User message must have correct content"
                        
                        # Assert: Verify final done event
                        event_types = [event[0] for event in events]
                        assert "done" in event_types, "Flow must complete with 'done' event"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
