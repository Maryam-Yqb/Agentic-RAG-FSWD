import React, { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { card, ConfirmButton, ErrorMessage, field, Loading, Page } from "../components/ui.jsx";
import * as api from "../api/client.js";

export default function AdminUsers() {
  const { profile } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const { data, loading, error, reload } = useAsync(api.listUsers);

  const change = async (user, role) => {
    try {
      await api.setUserRole(user.id, role);
      toast(`${user.username} is now ${role === "admin" ? "an admin" : "a user"}`);
      reload();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const shown = (data ?? []).filter((u) => u.username.toLowerCase().includes(search.toLowerCase()));

  return (
    <Page title="Users">
      <input type="search" className={field} aria-label="Search users" placeholder="Search users"
        value={search} onChange={(e) => setSearch(e.target.value)} />
      {loading && !data && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && shown.length === 0 && <p className="text-sm text-neutral-500">No users match your search.</p>}
      <ul className="space-y-2">
        {shown.map((u) => (
          <li key={u.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <div className="min-w-0">
              <p className="break-all font-medium">{u.username}</p>
              <p className="text-xs text-neutral-500">
                {u.role === "admin" ? "Admin" : "User"} · joined {new Date(u.created_at).toLocaleDateString()}
              </p>
            </div>
            {u.id === profile.id ? (
              <span className="text-xs text-neutral-500">This is you</span>
            ) : (
              <ConfirmButton
                name={u.username}
                label={u.role === "admin" ? "Make user" : "Make admin"}
                confirmLabel="Confirm change"
                onConfirm={() => change(u, u.role === "admin" ? "user" : "admin")}
              />
            )}
          </li>
        ))}
      </ul>
    </Page>
  );
}
