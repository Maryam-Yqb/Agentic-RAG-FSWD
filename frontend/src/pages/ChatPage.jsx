import React from "react";
import { useSearchParams } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import ChatWindow from "../components/ChatWindow.jsx";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
import * as api from "../api/client.js";

export default function ChatPage() {
  // the open chat lives in the URL, so it can be linked to and survives a reload
  const [params, setParams] = useSearchParams();
  const activeId = Number(params.get("c")) || null;
  const toast = useToast();
  const { data, reload, error } = useAsync(api.listConversations);

  const open = (id) => setParams(id ? { c: String(id) } : {});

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
    <div className="flex h-full flex-col md:flex-row">
      <Sidebar
        conversations={data ?? []}
        activeId={activeId}
        onSelect={open}
        onNewChat={() => open(null)}
        onRename={(id, title) => run(() => api.renameConversation(id, title), "Chat renamed")}
        onDelete={async (id) => {
          if ((await run(() => api.deleteConversation(id), "Chat deleted")) && id === activeId) open(null);
        }}
      />
      {error && <p role="alert" className="p-3 text-sm text-red-400">{error}</p>}
      <div className="flex min-h-0 min-w-0 flex-1">
        <ChatWindow conversationId={activeId} onConversationCreated={(id) => { open(id); reload(); }} />
      </div>
    </div>
  );
}
