import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import { ChatIcon, CloseIcon, PinIcon, SearchIcon } from "./Icons.jsx";
import { Loading } from "./ui.jsx";

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Gemini-style popup for searching recent chats with dates and live filtering. */
export default function SearchChatsModal({ open, onClose }) {
  const [query, setQuery] = useState("");
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setLoading(true);
    setError("");
    api.listConversations()
      .then((rows) => setChats(rows))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = chats.filter((c) =>
    c.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const selectChat = (id) => {
    onClose();
    navigate(`/chat?c=${id}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search chats"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-neutral-800 px-4 py-3.5">
          <SearchIcon size={18} className="shrink-0 text-indigo-400" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search recent chats..."
            aria-label="Search recent chats"
            className="min-w-0 flex-1 bg-transparent text-sm text-neutral-100 placeholder:text-neutral-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {loading && (
            <div className="px-3 py-4">
              <Loading />
            </div>
          )}
          {error && (
            <p role="alert" className="px-3 py-4 text-sm text-red-400">
              {error}
            </p>
          )}
          {!loading && !error && filtered.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-neutral-500">
              {query.trim() ? "No matching chats found." : "No chats yet."}
            </p>
          )}
          {!loading && !error && filtered.length > 0 && (
            <>
              <p className="px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                {query.trim() ? "Matching chats" : "Recent chats"}
              </p>
              <ul className="space-y-0.5">
                {filtered.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => selectChat(c.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-neutral-800/80"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="shrink-0 text-indigo-400">
                          {c.pinned ? <PinIcon size={16} /> : <ChatIcon size={16} />}
                        </span>
                        <span className="truncate text-sm font-medium text-neutral-100">
                          {c.title}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs text-neutral-500">
                        {formatDate(c.created_at)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
