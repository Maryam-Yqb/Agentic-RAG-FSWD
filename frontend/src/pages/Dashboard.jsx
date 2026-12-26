import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { button, card, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";

const load = () => Promise.all([api.listDocuments(), api.listConversations()]);

export default function Dashboard() {
  const { username } = useAuth();
  const { data, loading, error, reload } = useAsync(load);
  const [documents, conversations] = data ?? [[], []];

  const stats = [
    ["Documents", documents.length],
    ["Pages indexed", documents.reduce((sum, d) => sum + d.page_count, 0)],
    ["Chats", conversations.length],
  ];

  return (
    <Page
      title={`Welcome, ${username}`}
      actions={
        <>
          <Link to="/documents/new" className={button}>Upload document</Link>
          <Link to="/chat" className={secondaryButton}>Ask a question</Link>
        </>
      }
    >
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {stats.map(([label, value]) => (
              <div key={label} className={card}>
                <dt className="text-sm text-neutral-400">{label}</dt>
                <dd className="text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 md:grid-cols-2">
            <RecentList title="Recent documents" empty="No documents yet."
              items={documents.slice(0, 5).map((d) => ({ id: d.id, to: `/documents/${d.id}`, label: d.filename }))} />
            <RecentList title="Recent chats" empty="No chats yet."
              items={conversations.slice(0, 5).map((c) => ({ id: c.id, to: `/chat?c=${c.id}`, label: c.title }))} />
          </div>
        </>
      )}
    </Page>
  );
}

function RecentList({ title, items, empty }) {
  return (
    <section className={card}>
      <h2 className="mb-2 font-medium">{title}</h2>
      {items.length === 0 && <p className="text-sm text-neutral-500">{empty}</p>}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <Link to={item.to} className="block truncate text-sm text-indigo-400 hover:underline">{item.label}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
