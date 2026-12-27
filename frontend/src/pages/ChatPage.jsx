import React, { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import ChatWindow from "../components/ChatWindow.jsx";
import { ErrorMessage } from "../components/ui.jsx";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
import * as api from "../api/client.js";

export default function ChatPage() {
  // the open chat lives in the URL, so it can be linked to and survives a reload
  const [params, setParams] = useSearchParams();
  const activeId = Number(params.get("c")) || null;
  const initialQuestion = params.get("q") || "";
  const toast = useToast();
  const { data, reload, error } = useAsync(api.listConversations);

  const open = useCallback((id) => setParams(id ? { c: String(id) } : {}), [setParams]);

  const clearInitialQuestion = useCallback(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("q");
      return next;
    }, { replace: true });
  }, [setParams]);

  const run = async (action, message) => {
    try {
      await action();
      toast(message);
      reload();
      return true;
    } catch (e) {
      toast(e.message, "error");
      return false;
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <Sidebar
        conversations={data ?? []}
        activeId={activeId}
        onSelect={open}
        onNewChat={() => open(null)}
        onRename={(id, title) => run(() => api.renameConversation(id, title), "Chat renamed")}
        onPin={(id, pinned) => run(() => api.pinConversation(id, pinned), pinned ? "Chat pinned" : "Chat unpinned")}
        onDelete={async (id) => {
          if ((await run(() => api.deleteConversation(id), "Chat deleted")) && id === activeId) open(null);
        }}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {error && (
          <div className="shrink-0 p-3">
            <ErrorMessage message={error} onRetry={reload} />
          </div>
        )}
        <ChatWindow
          conversationId={activeId}
          initialQuestion={initialQuestion}
          onInitialQuestionConsumed={clearInitialQuestion}
          onConversationCreated={(id) => { open(id); reload(); }}
        />
      </div>
    </div>
  );
}
