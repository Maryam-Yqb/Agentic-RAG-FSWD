# Bugfix Requirements Document

## Introduction

After the first chat message, the UI gets stuck in "Generating answer..." state and the cursor doesn't return to the input field for the second query. The backend successfully generates the response stream but fails to send the final "done" event to the frontend when the database save operation encounters an error. This leaves the frontend in an indefinite loading state.

The root cause is that the database save operation (lines 72-79 in `app/routers/chat_router.py`) that persists the assistant's message and sends the "done" event is located OUTSIDE the try-except block. If the database commit fails for any reason (locks, connection issues, constraint violations), an exception is raised that kills the stream generator without sending the "done" event. The try-except block only protects the RAG pipeline and token streaming phase, leaving the critical cleanup phase unprotected.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the database commit operation fails after successful response generation (e.g., database lock timeout, connection lost, integrity constraint violation) THEN the stream generator raises an unhandled exception and terminates without yielding the "done" SSE event

1.2 WHEN the stream terminates without a "done" event THEN the frontend remains in the "Generating answer..." state indefinitely with the input field disabled

1.3 WHEN the database add or commit operation fails THEN the assistant's message is not persisted to the conversation history

### Expected Behavior (Correct)

2.1 WHEN the database commit operation fails after successful response generation THEN the system SHALL still yield a "done" SSE event with the conversation_id and citations to allow the frontend to reset its UI state

2.2 WHEN any exception occurs during the database save operation THEN the system SHALL log the error and send the "done" event with available data (conversation_id and citations from the successful generation phase)

2.3 WHEN the stream completes (whether database save succeeds or fails) THEN the system SHALL always yield a "done" event as the final SSE message to signal stream completion

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the RAG pipeline or token generation phase fails THEN the system SHALL CONTINUE TO yield an error message token and a "done" event as currently implemented in the existing exception handler (lines 65-68)

3.2 WHEN the database commit succeeds THEN the system SHALL CONTINUE TO save the assistant's message with full_text and citations to the conversation history exactly as before

3.3 WHEN all operations succeed (RAG pipeline, token generation, and database save) THEN the system SHALL CONTINUE TO yield the "done" event with the correct conversation_id and citations array exactly as before

3.4 WHEN the user sends a message THEN the system SHALL CONTINUE TO persist the user's message immediately (line 39-41) before starting the RAG pipeline
