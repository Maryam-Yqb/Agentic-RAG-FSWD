import React from "react";
import Documents from "./Documents.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function Sidebar({ conversations, activeId, onSelect, onNewChat, onDelete }) {
  const { username, logout } = useAuth();

  return (
    <div className="flex h-full w-64 flex-col border-r border-neutral-800 bg-neutral-950 p-3">
      <button
        onClick={onNewChat}
        className="mb-3 rounded-lg bg-indigo-600 py-2 text-sm font-medium hover:bg-indigo-500"
      >
        + New Chat
      </button>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {conversations.map((c) => (
          <div
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm ${
              c.id === activeId ? "bg-neutral-800" : "hover:bg-neutral-900"
            }`}
          >
            <span className="truncate">{c.title}</span>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(c.id); }}
              className="hidden text-neutral-500 hover:text-red-400 group-hover:block"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <Documents />

      <div className="mt-3 flex items-center justify-between border-t border-neutral-800 pt-3 text-sm text-neutral-400">
        <span>{username}</span>
        <button onClick={logout} className="hover:text-red-400">Log out</button>
      </div>
    </div>
  );
}
