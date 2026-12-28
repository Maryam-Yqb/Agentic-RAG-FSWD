import { ROLES, roleName } from "../roles.js";
import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { CloseIcon, UsersIcon } from "../components/Icons.jsx";
import {
  Badge,
  button,
  card,
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  field,
  Loading,
  Page,
  secondaryButton,
} from "../components/ui.jsx";

const USERNAME_RE = /^[A-Za-z0-9_.-]{3,32}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d)/;

function Modal({ open, title, description, onClose, busy = false, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={() => !busy && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-2xl shadow-black/50 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-neutral-100">{title}</h2>
            {description && <p className="mt-1 text-xs text-neutral-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close modal"
            className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:opacity-40"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default function AdminUsers() {
  const { profile } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const { data, loading, error, reload } = useAsync(api.listUsers);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("user");
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState("");

  // Delete user modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [confirmUsername, setConfirmUsername] = useState("");

  const changeRole = async (user, role) => {
    try {
      await api.setUserRole(user.id, role);
      toast(`${user.username} is now: ${roleName(role)}`);
      reload();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const toggleBlock = async (user) => {
    const next = !user.is_blocked;
    try {
      await api.setUserBlocked(user.id, next);
      toast(`${user.username} ${next ? "blocked" : "unblocked"}`);
      reload();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const openCreate = () => {
    setNewUsername("");
    setNewPassword("");
    setNewRole("user");
    setModalError("");
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    const trimmed = newUsername.trim();
    if (!USERNAME_RE.test(trimmed)) {
      setModalError("Username must be 3–32 letters, numbers, dots, dashes or underscores.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72 || !PASSWORD_RE.test(newPassword)) {
      setModalError("Temporary password must be 8–72 characters with at least one letter and one number.");
      return;
    }
    setModalBusy(true);
    try {
      await api.createUser(trimmed, newPassword, newRole);
      setCreateOpen(false);
      toast(`Created user ${trimmed}`);
      reload();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setModalBusy(false);
    }
  };

  const openDelete = (user) => {
    setConfirmUsername("");
    setModalError("");
    setDeleteTarget(user);
  };

  const handleDeleteSubmit = async (e) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setModalError("");
    if (confirmUsername !== deleteTarget.username) {
      setModalError(`Type "${deleteTarget.username}" exactly to confirm.`);
      return;
    }
    setModalBusy(true);
    try {
      await api.deleteUser(deleteTarget.id, confirmUsername);
      toast(`Deleted user ${deleteTarget.username}`);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setModalBusy(false);
    }
  };

  const shown = (data ?? []).filter((u) => u.username.toLowerCase().includes(search.toLowerCase()));

  return (
    <Page
      title="Users"
      subtitle="Create accounts, manage roles, block access, or remove users."
      actions={
        <button type="button" onClick={openCreate} className={button}>
          Create user
        </button>
      }
    >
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
          const isSelf = u.id === profile?.id;
          return (
            <li key={u.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-all font-medium text-neutral-100">{u.username}</p>
                  <Badge tone={isAdmin ? "indigo" : u.role === "teacher" ? "emerald" : "neutral"}>{roleName(u.role)}</Badge>
                  {u.is_blocked && <Badge tone="red">Blocked</Badge>}
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Joined {new Date(u.created_at).toLocaleDateString()}
                </p>
              </div>
              {isSelf ? (
                <span className="text-xs text-neutral-500">This is you</span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={u.role}
                    onChange={(e) => changeRole(u, e.target.value)}
                    aria-label={`Role of ${u.username}`}
                    className="rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-200 outline-none focus:border-indigo-500"
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => toggleBlock(u)}
                    className={secondaryButton}
                  >
                    {u.is_blocked ? "Unblock" : "Block"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openDelete(u)}
                    className="rounded-lg border border-red-800/70 bg-red-950/50 px-3 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-900/60"
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        title="Create user"
        description="Set a username, role, and temporary password."
        onClose={() => !modalBusy && setCreateOpen(false)}
        busy={modalBusy}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3">
          <div>
            <label htmlFor="admin-new-username" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Username
            </label>
            <input
              id="admin-new-username"
              autoFocus
              className={field}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="admin-new-role" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Role
            </label>
            <select
              id="admin-new-role"
              className={field}
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
            >
              <option value="user">Student</option>
              <option value="teacher">Teacher</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label htmlFor="admin-new-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Temporary password
            </label>
            <input
              id="admin-new-password"
              type="password"
              className={field}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setCreateOpen(false)} disabled={modalBusy} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={modalBusy} className={button}>
              {modalBusy ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.username ?? "user"}`}
        description="Deletes the user, their private documents, and their conversations. Shared documents and audit logs are preserved."
        onClose={() => !modalBusy && setDeleteTarget(null)}
        busy={modalBusy}
      >
        <form onSubmit={handleDeleteSubmit} className="space-y-3">
          <div>
            <label htmlFor="admin-delete-confirm" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Type <span className="font-mono font-semibold">{deleteTarget?.username}</span> to confirm
            </label>
            <input
              id="admin-delete-confirm"
              autoFocus
              className={field}
              value={confirmUsername}
              onChange={(e) => setConfirmUsername(e.target.value)}
              placeholder={deleteTarget?.username}
            />
          </div>
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setDeleteTarget(null)} disabled={modalBusy} className={secondaryButton}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={modalBusy}
              className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {modalBusy ? "Deleting…" : "Delete user"}
            </button>
          </div>
        </form>
      </Modal>
    </Page>
  );
}
