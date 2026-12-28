import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  AuditLogIcon,
  BookmarkIcon,
  BrandIcon,
  ChatIcon,
  ChevronDownIcon,
  CloseIcon,
  DashboardIcon,
  DocumentIcon,
  EditIcon,
  LayersIcon,
  SparklesIcon,
  CheckCircleIcon,
  HistoryIcon,
  BellIcon,
  LogoutIcon,
  MenuIcon,
  MoreHorizontalIcon,
  PanelLeftIcon,
  PinIcon,
  SearchIcon,
  SettingsIcon,
  ThumbsUpIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
} from "./Icons.jsx";
import { useNotifications } from "../hooks/useNotifications.js";
import { roleName } from "../roles.js";
import SearchChatsModal from "./SearchChatsModal.jsx";
import { Badge, field } from "./ui.jsx";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: DashboardIcon },
  { to: "/chat", label: "Chat", icon: ChatIcon },
  { to: "/documents", label: "Documents", icon: DocumentIcon },
  { to: "/courses", label: "Courses", icon: LayersIcon },
  { to: "/classrooms", label: "Classrooms", icon: UsersIcon },
  { to: "/flashcards", label: "Flashcards", icon: SparklesIcon },
  { to: "/study", label: "Study Tools", icon: BookmarkIcon },
  { to: "/planner", label: "Exam Planner", icon: CheckCircleIcon },
  { to: "/progress", label: "Progress", icon: HistoryIcon },
  { to: "/notifications", label: "Notifications", icon: BellIcon },
  { to: "/profile", label: "Profile", icon: UserIcon },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 400;
const DEFAULT_SIDEBAR_WIDTH = 256;

function getStoredSidebarWidth() {
  const raw = Number(localStorage.getItem("sidebarWidth"));
  if (!Number.isFinite(raw)) return DEFAULT_SIDEBAR_WIDTH;
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, raw));
}

const ADMIN_LINKS = [
  { to: "/admin/dashboard", label: "Admin Dashboard", icon: DashboardIcon },
  { to: "/admin/users", label: "Users", icon: UsersIcon },
  { to: "/admin/feedback", label: "Feedback", icon: ThumbsUpIcon },
  { to: "/admin/activity", label: "Audit Log", icon: AuditLogIcon },
];

/** Reusable app shell with Gemini-style collapsible left sidebar and mobile drawer. */
export default function Layout() {
  const { username, profile, logout } = useAuth();
  const toast = useToast();
  const isAdmin = profile?.role === "admin";
  const due = useNotifications().length;
  const roleLabel = roleName(profile?.role);

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(getStoredSidebarWidth);
  const [resizing, setResizing] = useState(false);
  const [recentOpen, setRecentOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const {
    conversations,
    renameConversation,
    pinConversation,
    deleteConversation,
  } = useConversations();
  const [editing, setEditing] = useState(null);
  const [menuId, setMenuId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const widthRef = useRef(sidebarWidth);
  widthRef.current = sidebarWidth;

  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeChatId = pathname === "/chat" ? Number(searchParams.get("c")) || null : null;

  useEffect(() => {
    setMobileOpen(false);
    setMenuId(null);
    setConfirmDeleteId(null);
  }, [pathname, activeChatId]);

  useEffect(() => {
    if (menuId === null) return undefined;
    const close = () => {
      setMenuId(null);
      setConfirmDeleteId(null);
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!resizing) return undefined;
    const onMove = (e) => {
      const next = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, e.clientX));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      localStorage.setItem("sidebarWidth", String(widthRef.current));
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing]);

  const startResize = (e) => {
    if (collapsed) return;
    e.preventDefault();
    setResizing(true);
  };

  const openNewChat = () => {
    setMobileOpen(false);
    navigate("/chat");
  };

  const openChat = (id) => {
    setMobileOpen(false);
    setMenuId(null);
    navigate(`/chat?c=${id}`);
  };

  const runChatAction = async (action, message) => {
    try {
      await action();
      toast(message);
      return true;
    } catch (e) {
      toast(e.message, "error");
      return false;
    }
  };

  const saveRename = async (e) => {
    e.preventDefault();
    const title = editing?.title?.trim();
    if (!title) return;
    const ok = await runChatAction(() => renameConversation(editing.id, title), "Chat renamed");
    if (ok) setEditing(null);
  };

  const navLinkClass = ({ isActive }, compact) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      compact ? "justify-center px-2" : ""
    } ${
      isActive
        ? "bg-indigo-600/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30"
        : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"
    }`;

  const renderSidebarBody = (compact = false) => (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3">
      {/* Collapsed: keep search + new chat icons visible */}
      {compact && (
        <div className="mb-2 space-y-1">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Search chats (Ctrl+K)"
            aria-label="Search chats"
            className="flex w-full items-center justify-center rounded-lg px-2 py-2 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-neutral-100"
          >
            <SearchIcon size={18} />
          </button>
        </div>
      )}

      {/* New chat row with pencil icon */}
      <button
        type="button"
        onClick={openNewChat}
        title={compact ? "New chat" : undefined}
        aria-label="New chat"
        className={`mb-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-900 hover:text-white ${
          compact ? "justify-center px-2" : ""
        }`}
      >
        <EditIcon size={17} className="shrink-0 text-indigo-400" />
        {!compact && <span>New chat</span>}
      </button>

      {/* Main nav links */}
      <nav aria-label="Main navigation" className="space-y-1">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/chat"}
            title={compact ? label : undefined}
            className={(state) => navLinkClass(state, compact)}
          >
            <Icon size={18} className="shrink-0" />
            {!compact && <span className="truncate">{label}</span>}
            {to === "/notifications" && due > 0 && (
              <span className="ml-auto rounded-full bg-indigo-600 px-1.5 text-xs font-semibold text-white">
                <span className="sr-only">Due: </span>{due}
              </span>
            )}
          </NavLink>
        ))}

        {isAdmin && (
          <div className="pt-3">
            {!compact ? (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Admin
              </p>
            ) : (
              <div className="mx-2 mb-2 border-t border-neutral-800" />
            )}
            <div className="space-y-1">
              {ADMIN_LINKS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  title={compact ? label : undefined}
                  className={(state) => navLinkClass(state, compact)}
                >
                  <Icon size={18} className="shrink-0" />
                  {!compact && <span className="truncate">{label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Recent chats list (collapsible) */}
      {!compact && (
        <div className="mt-5 flex-1">
          <button
            type="button"
            onClick={() => setRecentOpen((v) => !v)}
            aria-expanded={recentOpen}
            className="mb-1.5 flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 transition-colors hover:text-neutral-300"
          >
            <span>Recent chats</span>
            <ChevronDownIcon
              size={14}
              className={`transition-transform duration-150 ${recentOpen ? "" : "-rotate-90"}`}
            />
          </button>
          {recentOpen && (
            <ul className="space-y-0.5">
              {conversations.map((c) => {
                const isSelected = c.id === activeChatId;
                return (
                  <li
                    key={c.id}
                    className={`group relative flex items-center gap-1 rounded-lg px-2.5 text-sm transition-colors ${
                      isSelected
                        ? "bg-indigo-600/15 text-indigo-200 ring-1 ring-inset ring-indigo-500/30"
                        : "text-neutral-300 hover:bg-neutral-900"
                    }`}
                  >
                    {editing?.id === c.id ? (
                      <form onSubmit={saveRename} className="flex-1 py-1">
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
                          type="button"
                          onClick={() => openChat(c.id)}
                          title={c.title}
                          className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left"
                        >
                          {c.pinned && (
                            <PinIcon size={13} className="shrink-0 text-indigo-400" />
                          )}
                          <span className="fade-truncate flex-1">{c.title}</span>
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
                              menuId === c.id
                                ? "bg-neutral-800 text-neutral-100"
                                : "md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                            }`}
                          >
                            <MoreHorizontalIcon size={15} />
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
                                runChatAction(
                                  () => pinConversation(c.id, !c.pinned),
                                  c.pinned ? "Chat unpinned" : "Chat pinned",
                                );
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
                                  onClick={async () => {
                                    setMenuId(null);
                                    setConfirmDeleteId(null);
                                    const ok = await runChatAction(
                                      () => deleteConversation(c.id),
                                      "Chat deleted",
                                    );
                                    if (ok && c.id === activeChatId) navigate("/chat");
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
              );
            })}
            {conversations.length === 0 && (
              <li className="px-3 py-2 text-xs text-neutral-500">No chats yet.</li>
            )}
            </ul>
          )}
        </div>
      )}
    </div>
  );

  const renderFooter = (compact = false) => (
    <div className="border-t border-neutral-800 p-3">
      {compact ? (
        <div className="flex flex-col items-center gap-2">
          <div
            title={`${username || "User"} (${roleLabel})`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600/20 text-xs font-semibold uppercase text-indigo-300 ring-1 ring-indigo-500/30"
          >
            {(username || "U")[0]}
          </div>
          <button
            onClick={logout}
            title="Log out"
            aria-label="Log out"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-red-400"
          >
            <LogoutIcon size={18} />
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 rounded-lg bg-neutral-900/70 px-2.5 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 text-xs font-semibold uppercase text-indigo-300 ring-1 ring-indigo-500/30">
              {(username || "U")[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-100">{username}</p>
              <div className="mt-0.5">
                <Badge tone={isAdmin ? "indigo" : "neutral"}>{roleLabel}</Badge>
              </div>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-red-400"
          >
            <LogoutIcon size={17} />
            <span>Log out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-100 lg:flex-row">
      {/* Mobile top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 bg-neutral-950 px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BrandIcon size={18} />
          </div>
          <span className="font-semibold tracking-tight text-white">Study Chat</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search chats"
            title="Search chats"
            className="rounded-lg p-2 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
          >
            <SearchIcon size={18} />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-sidebar"
            aria-label="Open menu"
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-sm font-medium text-neutral-200 hover:border-indigo-500/60"
          >
            <MenuIcon size={18} />
            <span>Menu</span>
          </button>
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="mobile-sidebar"
            className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-neutral-800 bg-neutral-950 shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-neutral-800 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <BrandIcon size={18} />
                </div>
                <span className="font-semibold tracking-tight text-white">Study Chat</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setSearchOpen(true);
                  }}
                  aria-label="Search chats"
                  title="Search chats"
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-white"
                >
                  <SearchIcon size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-white"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
            </div>
            {renderSidebarBody(false)}
            {renderFooter(false)}
          </aside>
        </div>
      )}

      {/* Desktop collapsible & resizable left sidebar */}
      <aside
        style={{ width: collapsed ? "4.25rem" : `${sidebarWidth}px` }}
        className={`relative hidden shrink-0 flex-col border-r border-neutral-800/80 bg-neutral-900/50 lg:flex ${
          resizing ? "" : "transition-[width] duration-200"
        }`}
      >
        <div
          className={`flex h-14 shrink-0 items-center border-b border-neutral-800/80 px-3 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2.5 pl-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <BrandIcon size={18} />
              </div>
              <span className="font-semibold tracking-tight text-white">Study Chat</span>
            </div>
          )}
          <div className="flex items-center gap-1">
            {!collapsed && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search chats"
                title="Search chats (Ctrl+K)"
                className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
              >
                <SearchIcon size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
            >
              <PanelLeftIcon size={17} />
            </button>
          </div>
        </div>

        {renderSidebarBody(collapsed)}
        {renderFooter(collapsed)}

        {!collapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            onMouseDown={startResize}
            className={`absolute bottom-0 right-0 top-0 z-20 w-1 cursor-col-resize transition-colors hover:bg-indigo-500/50 ${
              resizing ? "bg-indigo-500/60" : ""
            }`}
          />
        )}
      </aside>

      {/* Main content */}
      <main className="min-h-0 flex-1 overflow-hidden bg-neutral-950">
        <Outlet />
      </main>

      <SearchChatsModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
