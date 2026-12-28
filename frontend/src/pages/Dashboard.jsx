import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";
import useAsync from "../hooks/useAsync.js";
import {
  button,
  card,
  EmptyState,
  ErrorMessage,
  field,
  Loading,
  Page,
  secondaryButton,
  StatCard,
} from "../components/ui.jsx";
import {
  ChatIcon,
  DocumentIcon,
  LayersIcon,
  SendIcon,
  SparklesIcon,
  UploadIcon,
} from "../components/Icons.jsx";
import * as api from "../api/client.js";

export default function Dashboard() {
  const { username } = useAuth();
  const { conversations } = useConversations();
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");
  const { data, loading, error, reload } = useAsync(api.listDocuments);
  const documents = data ?? [];

  const totalPages = documents.reduce((sum, d) => sum + d.page_count, 0);

  const askQuickQuestion = (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    navigate(`/chat?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <Page
      title={`Welcome, ${username}`}
      subtitle="Your documents, recent chats, and quick AI study search."
      actions={
        <>
          <Link to="/documents/new" className={button}>
            <UploadIcon size={16} />
            <span>Upload document</span>
          </Link>
          <Link to="/chat" className={secondaryButton}>
            <ChatIcon size={16} />
            <span>Open chat</span>
          </Link>
        </>
      }
    >
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}

      {data && (
        <div className="space-y-6">
          {/* Stat cards with icons */}
          <dl className="grid gap-4 sm:grid-cols-3">
            <StatCard
              icon={<DocumentIcon size={20} />}
              label="Documents"
              value={documents.length}
              hint={documents.length === 1 ? "1 file uploaded" : `${documents.length} files uploaded`}
            />
            <StatCard
              icon={<LayersIcon size={20} />}
              label="Pages indexed"
              value={totalPages}
              hint="Searchable by AI"
            />
            <StatCard
              icon={<ChatIcon size={20} />}
              label="Chats"
              value={conversations.length}
              hint="Saved conversations"
            />
          </dl>

          {/* Quick question box */}
          <section className={`${card} border-indigo-500/25 bg-neutral-900/90`}>
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                <SparklesIcon size={17} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-neutral-100">Quick question</h2>
                <p className="text-xs text-neutral-400">Start a new chat with a question from your study material</p>
              </div>
            </div>
            <form onSubmit={askQuickQuestion} className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                aria-label="Quick question"
                className={field}
                placeholder="Ask a question about your documents..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <button type="submit" disabled={!question.trim()} className={`${button} shrink-0 sm:px-5`}>
                <SendIcon size={16} />
                <span>Ask</span>
              </button>
            </form>
          </section>

          {/* Recent chats and recent documents */}
          <div className="grid gap-5 md:grid-cols-2">
            <RecentChats conversations={conversations.slice(0, 5)} />
            <RecentDocuments documents={documents.slice(0, 5)} />
          </div>
        </div>
      )}
    </Page>
  );
}

function RecentChats({ conversations }) {
  return (
    <section className={card}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-neutral-100">Recent chats</h2>
        <Link to="/chat" className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
          View all
        </Link>
      </div>
      {conversations.length === 0 ? (
        <EmptyState
          icon={<ChatIcon size={20} />}
          title="No chats yet"
          description="Ask a question above or start a new conversation to explore your notes."
          action={
            <Link to="/chat" className={secondaryButton}>
              Start a chat
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-neutral-800/80">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link
                to={`/chat?c=${c.id}`}
                className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-neutral-200 transition-colors hover:bg-neutral-800/60 hover:text-indigo-300"
              >
                <span className="shrink-0 text-indigo-400">
                  <ChatIcon size={16} />
                </span>
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentDocuments({ documents }) {
  return (
    <section className={card}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-neutral-100">Recent documents</h2>
        <Link to="/documents" className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
          View all
        </Link>
      </div>
      {documents.length === 0 ? (
        <EmptyState
          icon={<DocumentIcon size={20} />}
          title="No documents yet"
          description="Upload a PDF, PNG, or JPEG so Study Chat can answer questions with citations."
          action={
            <Link to="/documents/new" className={secondaryButton}>
              Upload document
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-neutral-800/80">
          {documents.map((d) => (
            <li key={d.id}>
              <Link
                to={`/documents/${d.id}`}
                className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-neutral-800/60"
              >
                <span className="shrink-0 text-indigo-400">
                  <DocumentIcon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-200">{d.filename}</p>
                  <p className="text-xs text-neutral-500">
                    {d.mime_type === "application/pdf" ? "PDF" : "Image"} · {d.page_count} page
                    {d.page_count > 1 ? "s" : ""}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
