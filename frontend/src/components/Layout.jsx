import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import {
  AuditLogIcon,
  BrandIcon,
  ChatIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DashboardIcon,
  DocumentIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  UserIcon,
  UsersIcon,
} from "./Icons.jsx";
import SearchChatsModal from "./SearchChatsModal.jsx";
import { Badge } from "./ui.jsx";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: DashboardIcon },
  { to: "/chat", label: "Chat", icon: ChatIcon },
  { to: "/documents", label: "Documents", icon: DocumentIcon },
  { to: "/profile", label: "Profile", icon: UserIcon },
];

const ADMIN_LINKS = [
  { to: "/admin/users", label: "Users", icon: UsersIcon },
  { to: "/admin/activity", label: "Audit Log", icon: AuditLogIcon },
];

/** Reusable app shell with collapsible desktop left sidebar and mobile drawer. */
export default function Layout() {
  const { username, profile, logout } = useAuth();
  const isAdmin = profile?.role === "admin";
  const roleLabel = isAdmin ? "Admin" : "User";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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

  const navLinkClass = ({ isActive }, compact) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      compact ? "justify-center px-2" : ""
    } ${
      isActive
        ? "bg-indigo-600/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30"
        : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"
    }`;

  const renderNav = (compact = false) => (
    <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {LINKS.map(({ to, label, icon: Icon }) => (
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

      {isAdmin && (
        <div className="pt-4">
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
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search chats"
            title="Search chats"
            className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
          >
            <SearchIcon size={17} />
          </button>
        </div>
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
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-white"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            {renderNav(false)}
            {renderFooter(false)}
          </aside>
        </div>
      )}

      {/* Desktop collapsible left sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-neutral-800 bg-neutral-950 transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[4.25rem]" : "w-64"
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-neutral-800 px-3 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2 pl-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <BrandIcon size={18} />
              </div>
              <span className="font-semibold tracking-tight text-white">Study Chat</span>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search chats"
                title="Search chats (Ctrl+K)"
                className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
              >
                <SearchIcon size={16} />
              </button>
            </div>
          )}
          <div className="flex items-center gap-1">
            {collapsed && (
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
              {collapsed ? <ChevronRightIcon size={18} /> : <ChevronLeftIcon size={18} />}
            </button>
          </div>
        </div>

        {renderNav(collapsed)}
        {renderFooter(collapsed)}
      </aside>

      {/* Main content */}
      <main className="min-h-0 flex-1 overflow-hidden bg-neutral-950">
        <Outlet />
      </main>

      <SearchChatsModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
