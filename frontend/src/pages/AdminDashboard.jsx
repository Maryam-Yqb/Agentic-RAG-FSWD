import React from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client.js";
import useAsync from "../hooks/useAsync.js";
import {
  AuditLogIcon,
  ChatIcon,
  DocumentIcon,
  ThumbsUpIcon,
  UsersIcon,
} from "../components/Icons.jsx";
import UsageAnalytics from "../components/UsageAnalytics.jsx";
import { card, ErrorMessage, Loading, Page, secondaryButton, StatCard } from "../components/ui.jsx";

const DOC_TYPE_LABELS = [
  ["pdf", "PDF"],
  ["docx", "DOCX"],
  ["pptx", "PPTX"],
  ["txt", "TXT"],
  ["image", "Images"],
];

export default function AdminDashboard() {
  const { data, loading, error, reload } = useAsync(api.getAdminStats);

  return (
    <Page
      title="Admin Dashboard"
      subtitle="System-wide usage metrics, document breakdown, and answer feedback."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/users" className={secondaryButton}>
            <UsersIcon size={16} />
            <span>Users</span>
          </Link>
          <Link to="/admin/feedback" className={secondaryButton}>
            <ThumbsUpIcon size={16} />
            <span>Feedback</span>
          </Link>
          <Link to="/admin/activity" className={secondaryButton}>
            <AuditLogIcon size={16} />
            <span>Audit Log</span>
          </Link>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && <DashboardContent stats={data} />}
      <UsageAnalytics />
    </Page>
  );
}

function DashboardContent({ stats }) {
  const { totals, daily, document_types: docTypes } = stats;
  const maxDaily = Math.max(1, ...daily.map((d) => d.total));
  const totalFeedback = totals.feedback_up + totals.feedback_down;
  const positivePct = totalFeedback ? Math.round((totals.feedback_up / totalFeedback) * 100) : 0;
  const maxDocType = Math.max(1, ...Object.values(docTypes));

  return (
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<UsersIcon size={20} />}
          label="Users"
          value={totals.users}
          hint={`${totals.admins} admins · ${totals.blocked_users} blocked`}
        />
        <StatCard
          icon={<DocumentIcon size={20} />}
          label="Documents"
          value={totals.documents}
          hint={`${totals.shared_documents} shared`}
        />
        <StatCard
          icon={<ChatIcon size={20} />}
          label="Prompts"
          value={totals.messages}
          hint={`${totals.conversations} conversations`}
        />
        <StatCard
          icon={<ThumbsUpIcon size={20} />}
          label="Positive Feedback"
          value={totalFeedback ? `${positivePct}%` : "—"}
          hint={`${totals.feedback_up} helpful · ${totals.feedback_down} needs work`}
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 7-day system activity chart */}
        <section className={card}>
          <h2 className="text-base font-semibold text-neutral-100">7-day system activity</h2>
          <p className="mt-0.5 text-xs text-neutral-400">Uploaded documents and user prompts per day.</p>
          <div className="mt-5 grid grid-cols-7 items-end gap-2" role="img" aria-label="7-day system activity chart">
            {daily.map((day) => {
              const heightPct = day.total > 0 ? Math.max(14, Math.round((day.total / maxDaily) * 100)) : 4;
              return (
                <div key={day.date} className="flex flex-col items-center gap-2">
                  <span className="text-[11px] font-medium text-neutral-400">{day.total}</span>
                  <div className="flex h-28 w-full max-w-[40px] items-end rounded-lg bg-neutral-800/60 p-1">
                    <div
                      title={`${day.date}: ${day.messages} prompts, ${day.documents} documents`}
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

        {/* Document types breakdown */}
        <section className={card}>
          <h2 className="text-base font-semibold text-neutral-100">Document types</h2>
          <p className="mt-0.5 text-xs text-neutral-400">Distribution across uploaded and shared files.</p>
          <div className="mt-5 space-y-3">
            {DOC_TYPE_LABELS.map(([key, label]) => {
              const count = docTypes[key] ?? 0;
              const widthPct = count > 0 ? Math.max(6, Math.round((count / maxDocType) * 100)) : 0;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-200">{label}</span>
                    <span className="text-neutral-400">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800/80">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-indigo-500 transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
