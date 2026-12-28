import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "./AuthContext.jsx";

const ConversationsContext = createContext(null);

function sortConversations(list) {
  return [...list].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.id - a.id;
  });
}

export function ConversationsProvider({ children }) {
  const { token } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(false);

  const reloadConversations = useCallback(async () => {
    if (!token) {
      setConversations([]);
      return [];
    }
    setLoading(true);
    try {
      const rows = await api.listConversations();
      const sorted = sortConversations(rows);
      setConversations(sorted);
      return sorted;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    reloadConversations();
  }, [reloadConversations]);

  const renameConversation = useCallback(async (id, title) => {
    const updated = await api.renameConversation(id, title);
    setConversations((prev) =>
      sortConversations(prev.map((c) => (c.id === id ? { ...c, ...updated } : c))),
    );
    return updated;
  }, []);

  const pinConversation = useCallback(async (id, pinned) => {
    const updated = await api.pinConversation(id, pinned);
    setConversations((prev) =>
      sortConversations(prev.map((c) => (c.id === id ? { ...c, ...updated } : c))),
    );
    return updated;
  }, []);

  const deleteConversation = useCallback(async (id) => {
    await api.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const deleteAllConversations = useCallback(async () => {
    await api.deleteAllChats();
    setConversations([]);
  }, []);

  return (
    <ConversationsContext.Provider
      value={{
        conversations,
        loading,
        reloadConversations,
        renameConversation,
        pinConversation,
        deleteConversation,
        deleteAllConversations,
      }}
    >
      {children}
    </ConversationsContext.Provider>
  );
}

export function useConversations() {
  return useContext(ConversationsContext);
}
