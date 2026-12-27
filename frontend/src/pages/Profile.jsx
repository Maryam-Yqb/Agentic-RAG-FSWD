import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { Badge, card, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";

const load = () => Promise.all([api.getProfile(), api.listDocuments(), api.listConversations()]);

export default function Profile() {
  const { logout } = useAuth();
  const { data, loading, error, reload } = useAsync(load);

  return (
    <Page
      title="Profile"
      subtitle="Your account details and workspace activity."
      actions={<button onClick={logout} className={secondaryButton}>Log out</button>}
    >
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && <Details profile={data[0]} documents={data[1]} chats={data[2]} />}
    </Page>
  );
}

function Details({ profile, documents, chats }) {
  const isAdmin = profile.role === "admin";
  const rows = [
    ["Username", profile.username],
    ["Role", <Badge tone={isAdmin ? "indigo" : "neutral"}>{isAdmin ? "Admin" : "User"}</Badge>],
    ["Member since", new Date(profile.created_at).toLocaleDateString()],
    ["Documents", documents.length],
    ["Chats", chats.length],
  ];
  return (
    <div className="max-w-xl space-y-4">
      <dl className={`${card} divide-y divide-neutral-800/80`}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0">
            <dt className="text-neutral-400">{label}</dt>
            <dd className="break-all text-right font-medium text-neutral-100">{value}</dd>
          </div>
        ))}
      </dl>
      <Link to="/documents" className="inline-block text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
        Manage your documents
      </Link>
    </div>
  );
}
