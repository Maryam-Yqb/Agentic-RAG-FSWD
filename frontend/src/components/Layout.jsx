import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const LINKS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/documents", label: "Documents" },
  { to: "/chat", label: "Chat" },
];

/** Top navigation shared by every signed-in screen; a menu button on phones. */
export default function Layout() {
  const { username, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-neutral-800 bg-neutral-950">
        <div className="flex items-center justify-between gap-4 px-4 py-2">
          <span className="font-semibold">Study Chat</span>
          <button
            className="rounded-lg border border-neutral-700 px-3 py-1 text-sm md:hidden"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen((v) => !v)}
          >
            Menu
          </button>
          <nav
            id="main-nav"
            className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-12 z-40 flex-col gap-1 border-b border-neutral-800 bg-neutral-950 p-3 md:static md:flex md:flex-1 md:flex-row md:items-center md:border-0 md:p-0`}
          >
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm ${isActive ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="flex items-center gap-3 px-3 py-1.5 text-sm text-neutral-400 md:ml-auto md:p-0">
              <span>{username}</span>
              <button onClick={logout} className="hover:text-red-400">Log out</button>
            </div>
          </nav>
        </div>
      </header>
      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
