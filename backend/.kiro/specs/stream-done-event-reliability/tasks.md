# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Database Failure Prevents Done Event
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: For deterministic bugs, scope the property to the concrete failing case(s) to ensure reproducibility
  - Test that when `db.commit()` raises an exception after successful token generation, the generator still yields a "done" event
  - Create test scenarios for different database exceptions:
    - `OperationalError("database is locked")` - simulates database lock timeout
    - `DatabaseError("connection lost")` - simulates connection failure
    - `IntegrityError("constraint violation")` - simulates constraint violation
  - Mock the database session's `commit()` method to raise these exceptions
  - Collect all SSE events from the generator
  - Assert that the last event has type "done" (from Bug Condition in design)
  - Assert that the "done" event contains conversation_id and citations from successful generation
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists)
  - Document counterexamples found: "Generator terminates without 'done' event when db.commit() raises exception"
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Successful Operations and Pipeline Errors
  - **IMPORTANT**: Follow observation-first methodology
  - Observe behavior on UNFIXED code for non-buggy inputs:
    - When all operations succeed, verify "done" event is sent with correct conversation_id and citations
    - When RAG pipeline fails (e.g., bad model name), verify error token and "done" event are sent
    - When token streaming completes successfully, verify full response is streamed token by token
  - Write property-based tests capturing observed behavior patterns from Preservation Requirements:
    - Test 1: Successful flow - RAG pipeline succeeds, tokens stream, database saves, "done" event sent
    - Test 2: RAG pipeline error - exception in RAG pipeline yields error token and "done" event (lines 65-70 behavior)
    - Test 3: User message persistence - user message is saved immediately before RAG pipeline starts
  - Property-based testing generates many test cases for stronger guarantees
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 3. Fix for database failure preventing done event

  - [x] 3.1 Implement the fix in chat_router.py
    - Open `app/routers/chat_router.py`
    - Locate the database save operations (currently lines 72-79)
    - Wrap the database operations in a try-except block:
      ```python
      try:
          assistant_msg = models.Message(
              conversation_id=convo.id,
              role="assistant",
              content=full_text,
              citations=json.dumps(citations) if citations else None,
          )
          db.add(assistant_msg)
          db.commit()
      except Exception as db_error:
          # Log the error but don't let it prevent stream completion
          import logging
          logging.error(f"Failed to save assistant message to database: {db_error}")
          db.rollback()  # Clean up the failed transaction
      ```
    - Move the "done" event yield OUTSIDE the try-except so it ALWAYS executes:
      ```python
      # Always send done event regardless of database operation success
      yield _sse("done", {"conversation_id": convo.id, "citations": citations})
      ```
    - Ensure `conversation_id` and `citations` variables are available from the successful generation phase
    - _Bug_Condition: isBugCondition(state) where state.db_commit_fails = True from design_
    - _Expected_Behavior: Done event is always sent with conversation_id and citations from design_
    - _Preservation: Preservation Requirements from design - successful operations and RAG errors unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Database Failure Handling
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - Verify that when database operations fail, the "done" event is still sent
    - Verify that conversation_id and citations are correctly included in the "done" event
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - _Requirements: Expected Behavior Properties from design_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - No Regressions
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - Verify successful operation flow still works correctly
    - Verify RAG pipeline error handling (lines 65-70) still works correctly
    - Verify user message persistence still works correctly
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after fix (no regressions)

- [x] 4. Checkpoint - Ensure all tests pass
  - Run the complete test suite
  - Verify bug condition test passes (done event always sent)
  - Verify preservation tests pass (no regressions in existing behavior)
  - Verify error logging is working correctly for database failures
  - Ensure all tests pass, ask the user if questions arise.
