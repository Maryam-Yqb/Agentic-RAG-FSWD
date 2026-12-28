import React from "react";
import { useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import * as api from "../api/client.js";
import { card, ErrorMessage, Loading, Page } from "../components/ui.jsx";
import useAsync from "../hooks/useAsync.js";

/** A read-only copy of someone's chat, opened from its share link. */
export default function SharedChat() {
  const { token } = useParams();
  const { data, loading, error } = useAsync(() => api.getSharedChat(token), [token]);
  if (error) return <Page title="Shared chat"><ErrorMessage message={error} /></Page>;
  if (!data) return <Page title="Shared chat">{loading && <Loading />}</Page>;

  return (
    <Page title={data.title} subtitle="Shared chat, read only.">
      <ul className="max-w-3xl space-y-3">
        {data.messages.map((m, i) => (
          <li key={i} className={`${card} ${m.role === "user" ? "border-indigo-500/40" : ""}`}>
            <p className="mb-1 text-xs font-semibold text-neutral-500">{m.role === "user" ? "Question" : "Answer"}</p>
            <div className="space-y-2 break-words text-sm text-neutral-200 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
              <ReactMarkdown>{m.content}</ReactMarkdown>
            </div>
            {m.sources.length > 0 && (
              <p className="mt-2 text-xs text-neutral-500">
                {m.sources.map((s) => `[${s.index}] ${s.source}, ${s.unit || "page"} ${s.page}`).join(" · ")}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Page>
  );
}
