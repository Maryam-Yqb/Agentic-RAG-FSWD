import React, { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import * as api from "../api/client.js";
import ChatWindow from "../components/ChatWindow.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";

export default function ChatPage() {
  // the open chat lives in the URL, so it can be linked to and survives a reload
  const [params, setParams] = useSearchParams();
  const activeId = Number(params.get("c")) || null;
  const initialQuestion = params.get("q") || "";
  const initialDocId = Number(params.get("doc")) || null;
  const newCourseId = Number(params.get("course")) || null;
  const { conversations, reloadConversations } = useConversations();
  const activeConversation = conversations.find((c) => c.id === activeId);

  const open = useCallback((id) => setParams(id ? { c: String(id) } : {}), [setParams]);

  const clearInitialQuestion = useCallback(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("q");
      return next;
    }, { replace: true });
  }, [setParams]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ChatWindow
          conversationId={activeId}
          conversationTitle={activeConversation?.title || "Conversation"}
          initialQuestion={initialQuestion}
          initialDocId={initialDocId}
          isShared={Boolean(activeConversation?.share_token)}
          courseId={activeId ? activeConversation?.course_id ?? null : newCourseId}
          onCourseChange={async (courseId) => {
            if (!activeId) {
              setParams(courseId ? { course: String(courseId) } : {});
              return;
            }
            await api.setConversationCourse(activeId, courseId);
            await reloadConversations();
          }}
          onInitialQuestionConsumed={clearInitialQuestion}
          onConversationCreated={(id) => {
            open(id);
            reloadConversations?.();
          }}
        />
      </div>
    </div>
  );
}
