import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
import {
  Badge,
  button,
  card,
  ConfirmButton,
  ErrorMessage,
  Loading,
  Page,
  secondaryButton,
} from "../components/ui.jsx";
import { SparklesIcon } from "../components/Icons.jsx";
import * as api from "../api/client.js";
import Notes from "../components/Notes.jsx";
import StudyMedia from "../components/StudyMedia.jsx";
import OriginalFile from "../components/OriginalFile.jsx";

function docTypeLabel(mimeType) {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.includes("wordprocessingml")) return "DOCX";
  if (mimeType.includes("presentationml")) return "PPTX";
  if (mimeType === "text/plain") return "TXT";
  return "Image";
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlighted(content, highlightText) {
  const raw = (highlightText || "").trim();
  if (!raw) return content;

  const snippets = raw
    .split(/\n\n---\n\n/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  if (!snippets.length) return content;

  const ranges = [];
  for (const snippet of snippets) {
    const candidates = [snippet, snippet.slice(0, 80).trim()].filter((s) => s.length >= 4);
    for (const cand of candidates) {
      const pattern = new RegExp(escapeRegExp(cand).replace(/\s+/g, "\\s+"), "i");
      const match = pattern.exec(content);
      if (match) {
        ranges.push([match.index, match.index + match[0].length]);
        break;
      }
    }
  }
  if (!ranges.length) return content;

  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const prev = merged.at(-1);
    if (prev && r[0] <= prev[1]) prev[1] = Math.max(prev[1], r[1]);
    else merged.push([...r]);
  }

  const parts = [];
  let cursor = 0;
  merged.forEach(([start, end], idx) => {
    if (start > cursor) parts.push(content.slice(cursor, start));
    parts.push(
      <mark key={idx} className="rounded bg-indigo-500/35 px-1 py-0.5 text-indigo-100 ring-1 ring-indigo-400/40">
        {content.slice(start, end)}
      </mark>,
    );
    cursor = end;
  });
  if (cursor < content.length) parts.push(content.slice(cursor));
  return parts;
}

export default function DocumentDetails() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const toast = useToast();
  const { data, loading, error } = useAsync(() => api.getDocument(id), [id]);

  const targetUnit = Number(params.get("unit")) || null;
  const highlightText = location.state?.highlightText || "";
  const targetRef = useRef(null);
  const notes = useAsync(() => api.listNotes(id), [id]);
  const [selection, setSelection] = useState(null);

  const pickSelection = (page) => {
    const quote = window.getSelection()?.toString().trim().slice(0, 2000);
    if (quote && quote.length >= 4) setSelection({ page, quote });
  };

  const noteAction = async (action) => {
    try {
      await action();
      notes.reload();
      return true;
    } catch (e) {
      toast(e.message, "error");
      return false;
    }
  };

  useEffect(() => {
    if (data && targetUnit && targetRef.current) {
      targetRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [data, targetUnit]);

  if (loading) return <Page title="Document"><Loading /></Page>;
  if (error) {
    return (
      <Page title="Document">
        <ErrorMessage message={error} />
        <Link to="/documents" className={secondaryButton}>Back to documents</Link>
      </Page>
    );
  }

  const remove = async () => {
    try {
      await api.deleteDocument(data.id);
      toast(`Deleted ${data.filename}`);
      navigate("/documents");
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const unit = data.unit_label || "page";
  const canEdit = data.is_shared ? isAdmin : data.is_mine;
  let assignedRef = false;

  return (
    <Page
      title={data.filename}
      actions={
        <>
          <Link
            to={`/chat?doc=${data.id}&q=${encodeURIComponent(`Summarize the key points of ${data.filename}`)}`}
            className={button}
          >
            <SparklesIcon size={16} />
            <span>Ask AI</span>
          </Link>
          {canEdit && (
            <>
              <Link to={`/documents/${data.id}/edit`} className={secondaryButton}>Edit</Link>
              <ConfirmButton onConfirm={remove} />
            </>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2.5 text-sm text-neutral-400">
        <Badge tone="indigo">{docTypeLabel(data.mime_type)}</Badge>
        {data.is_shared && <Badge tone="emerald">Shared</Badge>}
        <span>{data.page_count} {unit}{data.page_count > 1 ? "s" : ""}</span>
        <span>·</span>
        <span>Uploaded {new Date(data.created_at).toLocaleString()}</span>
      </div>

      {data.source_url && (
        <p className="break-all text-sm text-neutral-400">
          Imported from <a href={data.source_url} target="_blank" rel="noreferrer noopener" className="text-indigo-400 underline">{data.source_url}</a>
        </p>
      )}
      {data.has_file && <OriginalFile document={data} page={targetUnit} />}

      <StudyMedia key={data.id} documentId={data.id} />

      <Notes
        notes={notes.data || []}
        unit={unit}
        selection={selection}
        onClearSelection={() => setSelection(null)}
        onAdd={(note) => noteAction(() => api.createNote({ ...note, document_id: data.id }))}
        onRemove={(noteId) => noteAction(() => api.deleteNote(noteId))}
      />

      <h2 className="text-base font-semibold text-neutral-100">Extracted text</h2>
      <div className="space-y-3">
        {data.passages.map((p) => {
          const isTarget = targetUnit === p.page;
          const attachRef = isTarget && !assignedRef;
          if (attachRef) assignedRef = true;
          return (
            <article
              key={p.id}
              id={`unit-${p.page}`}
              onMouseUp={() => pickSelection(p.page)}
              onTouchEnd={() => pickSelection(p.page)}
              ref={attachRef ? targetRef : undefined}
              className={`${card} ${
                isTarget ? "border-indigo-500/70 bg-indigo-950/15 ring-1 ring-indigo-500/30" : ""
              }`}
            >
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
                {unit} {p.page}
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-300">
                {renderHighlighted(
                  p.content,
                  [
                    isTarget ? highlightText : "",
                    ...(notes.data || []).filter((n) => n.quote && n.page === p.page).map((n) => n.quote),
                  ].filter(Boolean).join("\n\n---\n\n"),
                )}
              </p>
            </article>
          );
        })}
      </div>
    </Page>
  );
}
