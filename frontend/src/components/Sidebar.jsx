import React, { useEffect, useState } from "react";
import { EditIcon, MoreVerticalIcon, PinIcon, TrashIcon } from "./Icons.jsx";
import { button, field, secondaryButton } from "./ui.jsx";

/** The list of chats: always visible on wide screens, a drop-down on phones. */
export default function Sidebar({ conversations, activeId, onSelect, onNewChat, onRename, onPin, onDelete }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [menuId, setMenuId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (menuId === null) return undefined;
    const close = () => {
      setMenuId(null);
      setConfirmDeleteId(null);
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  const choose = (id) => {
    setOpen(false);
    setMenuId(null);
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
          className={`${button} flex-1`}
        >
          + New Chat
        </button>
        <button
          className={`${secondaryButton} md:hidden`}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          Chats ({conversations.length})
        </button>
      </div>

      <div className={`${open ? "flex" : "hidden"} mt-3 max-h-64 min-h-0 flex-1 flex-col md:flex md:max-h-none`}>
        <input
          className={`${field} mb-2.5`}
          placeholder="Search chats"
          aria-label="Search chats"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <ul className="flex-1 space-y-1 overflow-y-auto">
          {shown.map((c) => (
            <li
              key={c.id}
              className={`group relative flex items-center gap-1 rounded-lg px-2.5 text-sm transition-colors ${
                c.id === activeId
                  ? "bg-indigo-600/15 text-indigo-200 ring-1 ring-inset ring-indigo-500/30"
                  : "text-neutral-300 hover:bg-neutral-900"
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
                  <button
                    onClick={() => choose(c.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 py-2 text-left"
                  >
                    {c.pinned && (
                      <PinIcon size={13} className="shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate">{c.title}</span>
                  </button>

                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      aria-label={`Actions for ${c.title}`}
                      aria-expanded={menuId === c.id}
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setMenuId((prev) => (prev === c.id ? null : c.id));
                      }}
                      className={`rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 ${
                        menuId === c.id ? "bg-neutral-800 text-neutral-100" : "md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                      }`}
                    >
                      <MoreVerticalIcon size={15} />
                    </button>

                    {menuId === c.id && (
                      <div
                        role="menu"
                        className="absolute right-0 top-8 z-30 w-40 rounded-xl border border-neutral-800 bg-neutral-900 p-1 shadow-xl shadow-black/50"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            setEditing({ id: c.id, title: c.title });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800"
                        >
                          <EditIcon size={14} />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            onPin(c.id, !c.pinned);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800"
                        >
                          <PinIcon size={14} />
                          <span>{c.pinned ? "Unpin" : "Pin"}</span>
                        </button>
                        {confirmDeleteId === c.id ? (
                          <div className="mt-0.5 space-y-1 border-t border-neutral-800 pt-1">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuId(null);
                                setConfirmDeleteId(null);
                                onDelete(c.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg bg-red-950/70 px-2.5 py-1.5 text-left text-xs font-medium text-red-300 hover:bg-red-900/60"
                            >
                              <TrashIcon size={14} />
                              <span>Confirm delete</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="w-full rounded-lg px-2.5 py-1 text-left text-xs text-neutral-400 hover:bg-neutral-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setConfirmDeleteId(c.id)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-red-400 hover:bg-neutral-800"
                          >
                            <TrashIcon size={14} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
          {shown.length === 0 && <li className="px-2 py-2 text-xs text-neutral-500">No chats found.</li>}
        </ul>
      </div>
    </aside>
  );
}
