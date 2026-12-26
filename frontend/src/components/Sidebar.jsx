import React, { useState } from "react";
import { field } from "./ui.jsx";

/** The list of chats: always visible on wide screens, a drop-down on phones. */
export default function Sidebar({ conversations, activeId, onSelect, onNewChat, onRename, onDelete }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [armed, setArmed] = useState(null);
  const [filter, setFilter] = useState("");

  const choose = (id) => {
    setOpen(false);
    onSelect(id);
  };

  const save = async (event) => {
    event.preventDefault();
    const title = editing.title.trim();
    if (!title) return;
    await onRename(editing.id, title);
    setEditing(null);
  };

  const shown = conversations.filter((c) => c.title.toLowerCase().includes(filter.toLowerCase()));

  return (
    <aside className="flex shrink-0 flex-col border-b border-neutral-800 bg-neutral-950 p-3 md:h-full md:w-64 md:border-b-0 md:border-r">
      <div className="flex gap-2">
        <button
          onClick={() => { setOpen(false); onNewChat(); }}
          className="flex-1 rounded-lg bg-indigo-600 py-2 text-sm font-medium hover:bg-indigo-500"
        >
          + New Chat
        </button>
        <button
          className="rounded-lg border border-neutral-700 px-3 text-sm md:hidden"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          Chats ({conversations.length})
        </button>
      </div>

      <div className={`${open ? "flex" : "hidden"} mt-3 max-h-64 min-h-0 flex-1 flex-col md:flex md:max-h-none`}>
        <input
          className={`${field} mb-2`}
          placeholder="Search chats"
          aria-label="Search chats"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <ul className="flex-1 space-y-1 overflow-y-auto">
          {shown.map((c) => (
            <li
              key={c.id}
              className={`group flex items-center gap-1 rounded-lg px-2 text-sm ${
                c.id === activeId ? "bg-neutral-800" : "hover:bg-neutral-900"
              }`}
            >
              {editing?.id === c.id ? (
                <form onSubmit={save} className="flex-1 py-1">
                  <input
                    autoFocus
                    className={field}
                    aria-label="Chat title"
                    maxLength={100}
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                  />
                </form>
              ) : (
                <>
                  <button onClick={() => choose(c.id)} className="min-w-0 flex-1 truncate py-2 text-left">
                    {c.title}
                  </button>
                  <button
                    onClick={() => setEditing({ id: c.id, title: c.title })}
                    aria-label={`Rename ${c.title}`}
                    className="px-1 text-neutral-500 hover:text-indigo-400 md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                  >
                    ✎
                  </button>
                  <button
                    onClick={() => (armed === c.id ? onDelete(c.id) : setArmed(c.id))}
                    onBlur={() => setArmed(null)}
                    aria-label={`${armed === c.id ? "Confirm delete" : "Delete"} ${c.title}`}
                    className={`px-1 hover:text-red-400 md:focus:opacity-100 md:group-hover:opacity-100 ${
                      armed === c.id ? "text-red-400" : "text-neutral-500 md:opacity-0"
                    }`}
                  >
                    {armed === c.id ? "Sure?" : "✕"}
                  </button>
                </>
              )}
            </li>
          ))}
          {shown.length === 0 && <li className="px-2 text-xs text-neutral-500">No chats.</li>}
        </ul>
      </div>
    </aside>
  );
}
