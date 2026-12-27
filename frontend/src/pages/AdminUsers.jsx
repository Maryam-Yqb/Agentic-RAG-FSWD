import React, { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { Badge, card, ConfirmButton, EmptyState, ErrorMessage, field, Loading, Page } from "../components/ui.jsx";
import { UsersIcon } from "../components/Icons.jsx";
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
    <Page title="Users" subtitle="Manage user accounts and role permissions.">
      <input
        type="search"
        className={field}
        aria-label="Search users"
        placeholder="Search users"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {loading && !data && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && shown.length === 0 && (
        <EmptyState
          icon={<UsersIcon size={20} />}
          title="No users match your search"
          description="Try a different username."
        />
      )}
      <ul className="space-y-2.5">
        {shown.map((u) => {
          const isAdmin = u.role === "admin";
          return (
            <li key={u.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="break-all font-medium text-neutral-100">{u.username}</p>
                  <Badge tone={isAdmin ? "indigo" : "neutral"}>{isAdmin ? "Admin" : "User"}</Badge>
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Joined {new Date(u.created_at).toLocaleDateString()}
                </p>
              </div>
              {u.id === profile.id ? (
                <span className="text-xs text-neutral-500">This is you</span>
              ) : (
                <ConfirmButton
                  name={u.username}
                  label={isAdmin ? "Make user" : "Make admin"}
                  confirmLabel="Confirm change"
                  onConfirm={() => change(u, isAdmin ? "user" : "admin")}
                />
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
