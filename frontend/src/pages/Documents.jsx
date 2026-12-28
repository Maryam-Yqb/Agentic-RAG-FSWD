import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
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
import { DocumentIcon, UploadIcon } from "../components/Icons.jsx";
import * as api from "../api/client.js";

function docTypeLabel(mimeType) {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.includes("wordprocessingml")) return "DOCX";
  if (mimeType.includes("presentationml")) return "PPTX";
  if (mimeType === "text/plain") return "TXT";
  return "Image";
}

export default function Documents() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const type = params.get("type") ?? "";
  const [text, setText] = useState(search);
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => api.listDocuments({ search, type }), [search, type]);

  const filter = (next) => {
    const values = { search, type, ...next };
    setParams(Object.fromEntries(Object.entries(values).filter(([, v]) => v)), { replace: true });
  };

  // wait for a pause in typing before asking the server
  useEffect(() => {
    if (text === search) return undefined;
    const timer = setTimeout(() => filter({ search: text }), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const remove = async (document) => {
    try {
      await api.deleteDocument(document.id);
      toast(`Deleted ${document.filename}`);
      reload();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  return (
    <Page
      title="Documents"
      subtitle="Upload PDFs, Word, PowerPoint, text, or images and browse the shared knowledge base."
      actions={
        <Link to="/documents/new" className={button}>
          <UploadIcon size={16} />
          <span>Upload document</span>
        </Link>
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Search by name</span>
          <input
            type="search"
            className={field}
            placeholder="Search by name"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label className="sm:w-44">
          <span className="sr-only">File type</span>
          <select className={field} value={type} onChange={(e) => filter({ type: e.target.value })}>
            <option value="">All types</option>
            <option value="pdf">PDF</option>
            <option value="docx">DOCX</option>
            <option value="pptx">PPTX</option>
            <option value="txt">TXT</option>
            <option value="image">Images</option>
          </select>
        </label>
      </div>

      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data?.length === 0 && !loading && (
        <EmptyState
          icon={<DocumentIcon size={22} />}
          title={search || type ? "No matching documents" : "No documents yet"}
          description={
            search || type
              ? "Try clearing your search or changing the file type filter."
              : "Upload a PDF, DOCX, PPTX, TXT, PNG, or JPEG to start asking grounded questions."
          }
          action={
            !search && !type ? (
              <Link to="/documents/new" className={button}>
                Upload document
              </Link>
            ) : null
          }
        />
      )}

      <ul className="space-y-2.5">
        {data?.map((d) => {
          const unit = d.unit_label || "page";
          const canEdit = d.is_shared ? isAdmin : d.is_mine;
          return (
            <li key={d.id} className={`${card} flex flex-col gap-3 sm:flex-row sm:items-center`}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400">
                  <DocumentIcon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <Link to={`/documents/${d.id}`} className="block truncate font-medium text-neutral-100 hover:text-indigo-400">
                    {d.filename}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                    <Badge tone="indigo">{docTypeLabel(d.mime_type)}</Badge>
                    {d.is_shared && <Badge tone="emerald">Shared</Badge>}
                    <span>{d.page_count} {unit}{d.page_count > 1 ? "s" : ""}</span>
                    <span>·</span>
                    <span>{new Date(d.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Link to={`/documents/${d.id}/edit`} className={secondaryButton}>Edit</Link>
                  <ConfirmButton name={d.filename} onConfirm={() => remove(d)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
