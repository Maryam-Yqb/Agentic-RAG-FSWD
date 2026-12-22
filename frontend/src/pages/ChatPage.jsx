import React, { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar.jsx";
import ChatWindow from "../components/ChatWindow.jsx";
import * as api from "../api/client.js";

export default function ChatPage() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);

  const refresh = () => api.listConversations().then(setConversations);

  useEffect(() => { refresh(); }, []);

  const handleNewChat = () => setActiveId(null);

  const handleConversationCreated = (id) => {
    setActiveId(id);
    refresh();
  };

  const handleDelete = async (id) => {
    await api.deleteConversation(id);
    if (id === activeId) setActiveId(null);
    refresh();
  };

  return (
    <div className="flex h-screen">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={setActiveId}
        onNewChat={handleNewChat}
        onDelete={handleDelete}
      />
      <ChatWindow conversationId={activeId} onConversationCreated={handleConversationCreated} />
    </div>
  );
}
