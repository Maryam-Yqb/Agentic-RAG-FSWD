import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { card, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";

const load = () => Promise.all([api.getProfile(), api.listDocuments(), api.listConversations()]);

export default function Profile() {
  const { logout } = useAuth();
  const { data, loading, error, reload } = useAsync(load);

  return (
    <Page title="Profile" actions={<button onClick={logout} className={secondaryButton}>Log out</button>}>
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && <Details profile={data[0]} documents={data[1]} chats={data[2]} />}
    </Page>
  );
}

function Details({ profile, documents, chats }) {
  const rows = [
    ["Username", profile.username],
    ["Role", profile.role === "admin" ? "Admin" : "User"],
    ["Member since", new Date(profile.created_at).toLocaleDateString()],
    ["Documents", documents.length],
    ["Chats", chats.length],
  ];
  return (
    <>
      <dl className={`${card} divide-y divide-neutral-800`}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2 text-sm">
            <dt className="text-neutral-400">{label}</dt>
            <dd className="break-all text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <Link to="/documents" className="text-sm text-indigo-400 hover:underline">Manage your documents</Link>
    </>
  );
}
