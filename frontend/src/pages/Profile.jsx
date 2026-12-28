import { roleName } from "../roles.js";
import React from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";
import useAsync from "../hooks/useAsync.js";
import {
  AuditLogIcon,
  ChatIcon,
  DocumentIcon,
  HistoryIcon,
  SettingsIcon,
} from "../components/Icons.jsx";
import {
  Badge,
  card,
  EmptyState,
  ErrorMessage,
  Loading,
  Page,
  secondaryButton,
  StatCard,
} from "../components/ui.jsx";

const load = () => Promise.all([api.getProfile(), api.getProfileActivity()]);

function ActivityKindIcon({ kind }) {
  if (kind === "document") return <DocumentIcon size={16} className="text-indigo-400" />;
  if (kind === "chat") return <ChatIcon size={16} className="text-emerald-300" />;
  return <AuditLogIcon size={16} className="text-amber-300" />;
}

function SevenDayChart({ daily }) {
  const max = Math.max(1, ...daily.map((d) => d.total));
  const totalWeek = daily.reduce((sum, d) => sum + d.total, 0);

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-neutral-100">7-day activity</h2>
          <p className="mt-0.5 text-xs text-neutral-400">Your uploaded documents and questions over the last 7 days.</p>
        </div>
        <span className="text-xs font-medium text-neutral-400">{totalWeek} total actions</span>
      </div>

      <div className="mt-5 grid grid-cols-7 items-end gap-2 sm:gap-3" role="img" aria-label="7-day activity chart">
        {daily.map((day) => {
          const heightPct = day.total > 0 ? Math.max(14, Math.round((day.total / max) * 100)) : 4;
          return (
            <div key={day.date} className="flex flex-col items-center gap-2">
              <span className="text-[11px] font-medium text-neutral-400">{day.total}</span>
              <div className="flex h-28 w-full max-w-[44px] items-end rounded-lg bg-neutral-800/60 p-1">
                <div
                  title={`${day.date}: ${day.messages} messages, ${day.documents} documents`}
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-md transition-all ${
                    day.total > 0 ? "bg-indigo-500" : "bg-neutral-700/50"
                  }`}
                />
              </div>
              <span className="text-[11px] font-medium text-neutral-400">{day.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function Profile() {
  const { logout } = useAuth();
  const { data, loading, error, reload } = useAsync(load);

  return (
    <Page
      title="Profile"
      subtitle="Your personal workspace summary and recent activity."
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/settings" className={secondaryButton}>
            <SettingsIcon size={16} />
            <span>Settings</span>
          </Link>
          <button type="button" onClick={logout} className={secondaryButton}>
            Log out
          </button>
        </div>
      }
    >
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && <ProfileContent profile={data[0]} activity={data[1]} />}
    </Page>
  );
}

function ProfileContent({ profile, activity }) {
  const { conversations } = useConversations();
  const isAdmin = profile.role === "admin";
  const initials = (profile.username || "U").slice(0, 2).toUpperCase();
  const { stats, daily, recent } = activity;

  return (
    <div className="space-y-6">
      {/* Avatar & identity card */}
      <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex min-w-0 items-center gap-4">
          <div
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 text-xl font-semibold text-indigo-300 ring-1 ring-inset ring-indigo-500/30"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold text-neutral-100">{profile.username}</h2>
              <Badge tone={isAdmin ? "indigo" : "neutral"}>{roleName(profile.role)}</Badge>
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Member since {new Date(profile.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
        >
          <SettingsIcon size={16} />
          <span>Manage account in Settings</span>
        </Link>
      </section>

      {/* Personal stat cards */}
      <dl className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={<DocumentIcon size={20} />} label="My Documents" value={stats.documents} hint="Uploaded by you" />
        <StatCard icon={<ChatIcon size={20} />} label="My Chats" value={conversations.length} hint="Conversations" />
        <StatCard icon={<HistoryIcon size={20} />} label="Questions Asked" value={stats.messages} hint="Prompts sent" />
      </dl>

      {/* 7-day activity chart */}
      <SevenDayChart daily={daily} />

      {/* Recent activity */}
      <section className={card}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-neutral-100">Recent activity</h2>
          <Link to="/documents" className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
            View documents
          </Link>
        </div>

        {recent.length === 0 ? (
          <EmptyState
            icon={<HistoryIcon size={20} />}
            title="No recent activity yet"
            description="Upload a document or start a chat to see your activity here."
          />
        ) : (
          <ul className="divide-y divide-neutral-800/80">
            {recent.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-800/60">
                    <ActivityKindIcon kind={item.kind} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-100">{item.title}</p>
                    <p className="truncate text-xs text-neutral-400">{item.detail}</p>
                  </div>
                </div>
                <time className="shrink-0 text-xs text-neutral-500">
                  {new Date(item.created_at).toLocaleDateString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
