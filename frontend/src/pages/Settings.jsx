import { roleName } from "../roles.js";
import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  CloseIcon,
  DownloadIcon,
  LockIcon,
  MoonIcon,
  SunIcon,
  TrashIcon,
  UserIcon,
} from "../components/Icons.jsx";
import EmailSetting from "../components/EmailSetting.jsx";
import { Badge, button, card, field, Page, secondaryButton } from "../components/ui.jsx";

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
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-2xl shadow-black/50 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="settings-modal-title" className="text-base font-semibold text-neutral-100">
              {title}
            </h2>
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

function SettingRow({ icon, title, description, action, danger = false }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
            danger
              ? "border-red-800/70 bg-red-950/50 text-red-300"
              : "border-neutral-800 bg-neutral-800/60 text-neutral-300"
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className={`text-sm font-medium ${danger ? "text-red-300" : "text-neutral-100"}`}>{title}</p>
          <p className="mt-0.5 text-xs text-neutral-400">{description}</p>
        </div>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function SettingGroup({ title, danger = false, children }) {
  return (
    <section className={`${card} ${danger ? "border-red-800/70" : ""}`}>
      <h2
        className={`mb-3 text-xs font-semibold uppercase tracking-wider ${
          danger ? "text-red-400" : "text-neutral-400"
        }`}
      >
        {title}
      </h2>
      <div className="divide-y divide-neutral-800/80">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { username, profile, logout, updateUsername, updateToken } = useAuth();
  const { deleteAllConversations } = useConversations();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();

  const [modal, setModal] = useState(null); // "username" | "password" | "clearChats" | "deleteAccount" | null
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [exportBusy, setExportBusy] = useState(false);

  // Modal form fields
  const [nextUsername, setNextUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const displayName = profile?.username || username || "User";
  const isAdmin = profile?.role === "admin";
  const hasPassword = profile?.has_password !== false;
  const initials = displayName.slice(0, 2).toUpperCase();
  const memberSince = profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "—";

  const openModal = (kind) => {
    setModalError("");
    if (kind === "username") setNextUsername(displayName);
    if (kind === "password") {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
    if (kind === "deleteAccount") {
      setDeletePassword("");
      setDeleteConfirm("");
    }
    setModal(kind);
  };

  const closeModal = () => {
    if (busy) return;
    setModal(null);
    setModalError("");
  };

  const handleUsernameSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    const trimmed = nextUsername.trim();
    if (!USERNAME_RE.test(trimmed)) {
      setModalError("Use 3–32 letters, numbers, dots, dashes or underscores.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.changeUsername(trimmed);
      updateUsername(res.username);
      setModal(null);
      toast("Username updated");
    } catch (err) {
      setModalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    if (hasPassword && !currentPassword) {
      setModalError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72 || !PASSWORD_RE.test(newPassword)) {
      setModalError("New password must be 8–72 characters with at least one letter and one number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalError("New password and confirmation do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword, confirmPassword);
      if (res?.access_token) updateToken(res.access_token);
      setModal(null);
      toast("Password updated");
    } catch (err) {
      setModalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportChats = async () => {
    setExportBusy(true);
    try {
      const data = await api.exportChats();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chats-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("Chats exported");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setExportBusy(false);
    }
  };

  const handleClearChats = async () => {
    setModalError("");
    setBusy(true);
    try {
      await deleteAllConversations();
      setModal(null);
      toast("All chats deleted");
    } catch (err) {
      setModalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setModalError("");
    if (hasPassword && !deletePassword) {
      setModalError("Enter your password.");
      return;
    }
    if (deleteConfirm !== "DELETE") {
      setModalError("Type DELETE to confirm account deletion.");
      return;
    }
    setBusy(true);
    try {
      await api.deleteAccount(deletePassword, deleteConfirm);
      setModal(null);
      toast("Account deleted");
      logout();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Settings" subtitle="Manage your account, security, appearance, and data.">
      <div className="max-w-2xl space-y-5">
        {/* Top Profile Card */}
        <section className={`${card} flex flex-wrap items-center gap-4`}>
          <div
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 text-lg font-semibold text-indigo-300 ring-1 ring-inset ring-indigo-500/30"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-neutral-100">{displayName}</h2>
              <Badge tone={isAdmin ? "indigo" : "neutral"}>{roleName(profile?.role)}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">Member since {memberSince}</p>
          </div>
        </section>

        {/* Account */}
        <SettingGroup title="Account">
          <SettingRow
            icon={<UserIcon size={17} />}
            title="Username"
            description={`Currently signed in as ${displayName}.`}
            action={
              <button type="button" onClick={() => openModal("username")} className={secondaryButton}>
                Change username
              </button>
            }
          />
        </SettingGroup>

        {/* Security */}
        <SettingGroup title="Security">
          <SettingRow
            icon={<LockIcon size={17} />}
            title="Password"
            description="Change your password and sign out other active sessions."
            action={
              <button type="button" onClick={() => openModal("password")} className={secondaryButton}>
                Change password
              </button>
            }
          />
        </SettingGroup>

        <EmailSetting />

        {/* Appearance */}
        <SettingGroup title="Appearance">
          <SettingRow
            icon={theme === "dark" ? <MoonIcon size={17} /> : <SunIcon size={17} />}
            title="Theme"
            description={theme === "dark" ? "Dark mode is active." : "Light mode is active."}
            action={
              <button
                type="button"
                role="switch"
                aria-checked={theme === "dark"}
                aria-label="Toggle dark theme"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2.5 rounded-full border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-indigo-500/60"
              >
                <span>{theme === "dark" ? "Dark" : "Light"}</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    theme === "dark" ? "bg-indigo-600" : "bg-neutral-400"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      theme === "dark" ? "translate-x-4" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            }
          />
        </SettingGroup>

        {/* Data */}
        <SettingGroup title="Data">
          <SettingRow
            icon={<DownloadIcon size={17} />}
            title="Export chats"
            description="Download your conversation history and citations as JSON."
            action={
              <button type="button" onClick={handleExportChats} disabled={exportBusy} className={secondaryButton}>
                {exportBusy ? "Exporting…" : "Export JSON"}
              </button>
            }
          />
          <SettingRow
            icon={<TrashIcon size={17} />}
            title="Delete all chats"
            description="Remove all conversations and messages from your history."
            action={
              <button type="button" onClick={() => openModal("clearChats")} className={secondaryButton}>
                Delete all chats
              </button>
            }
          />
        </SettingGroup>

        {/* Danger zone */}
        <SettingGroup title="Danger zone" danger>
          <SettingRow
            danger
            icon={<TrashIcon size={17} />}
            title="Delete account"
            description="Permanently delete your account, private documents, and chats. Shared documents stay available."
            action={
              <button
                type="button"
                onClick={() => openModal("deleteAccount")}
                className="rounded-lg border border-red-800/70 bg-red-950/50 px-3.5 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-900/60"
              >
                Delete account
              </button>
            }
          />
        </SettingGroup>
      </div>

      {/* Change Username Modal */}
      <Modal
        open={modal === "username"}
        title="Change username"
        description="Use 3–32 letters, numbers, dots, dashes, or underscores."
        onClose={closeModal}
        busy={busy}
      >
        <form onSubmit={handleUsernameSubmit} className="space-y-4">
          <div>
            <label htmlFor="modal-username" className="mb-1.5 block text-xs font-medium text-neutral-300">
              New username
            </label>
            <input
              id="modal-username"
              autoFocus
              className={field}
              value={nextUsername}
              onChange={(e) => setNextUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={closeModal} disabled={busy} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={button}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        open={modal === "password"}
        title="Change password"
        description="Changing your password signs out other active sessions."
        onClose={closeModal}
        busy={busy}
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          <div>
            <label htmlFor="modal-current-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Current password
            </label>
            <input
              id="modal-current-password"
              type="password"
              autoFocus
              className={field}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div>
            <label htmlFor="modal-new-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              New password
            </label>
            <input
              id="modal-new-password"
              type="password"
              className={field}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label htmlFor="modal-confirm-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Confirm new password
            </label>
            <input
              id="modal-confirm-password"
              type="password"
              className={field}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={closeModal} disabled={busy} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={button}>
              {busy ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete All Chats Modal */}
      <Modal
        open={modal === "clearChats"}
        title="Delete all chats"
        description="This permanently deletes all of your conversations and messages. This action cannot be undone."
        onClose={closeModal}
        busy={busy}
      >
        <div className="space-y-4">
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={closeModal} disabled={busy} className={secondaryButton}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleClearChats}
              disabled={busy}
              className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete all chats"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={modal === "deleteAccount"}
        title="Delete account"
        description="Permanently deletes your account, private documents, and conversations. Shared documents stay available."
        onClose={closeModal}
        busy={busy}
      >
        <form onSubmit={handleDeleteAccount} className="space-y-3">
          <div>
            <label htmlFor="modal-delete-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Password
            </label>
            <input
              id="modal-delete-password"
              type="password"
              autoFocus
              className={field}
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div>
            <label htmlFor="modal-delete-confirm" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Type <span className="font-mono font-semibold">DELETE</span> to confirm
            </label>
            <input
              id="modal-delete-confirm"
              className={field}
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE"
            />
          </div>
          {modalError && (
            <p role="alert" className="rounded-lg border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={closeModal} disabled={busy} className={secondaryButton}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete my account"}
            </button>
          </div>
        </form>
      </Modal>
    </Page>
  );
}
