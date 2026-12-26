import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
import {
  button, card, ConfirmButton, ErrorMessage, field, Loading, Page, secondaryButton,
} from "../components/ui.jsx";
import * as api from "../api/client.js";

export default function Documents() {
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
    <Page title="Documents" actions={<Link to="/documents/new" className={button}>Upload document</Link>}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Search by name</span>
          <input type="search" className={field} placeholder="Search by name" value={text}
            onChange={(e) => setText(e.target.value)} />
        </label>
        <label className="sm:w-44">
          <span className="sr-only">File type</span>
          <select className={field} value={type} onChange={(e) => filter({ type: e.target.value })}>
            <option value="">All types</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
          </select>
        </label>
      </div>

      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data?.length === 0 && !loading && (
        <p className="text-sm text-neutral-500">
          {search || type ? "No documents match your search." : "No documents yet. Upload a PDF or image to start."}
        </p>
      )}

      <ul className="space-y-2">
        {data?.map((d) => (
          <li key={d.id} className={`${card} flex flex-col gap-3 sm:flex-row sm:items-center`}>
            <div className="min-w-0 flex-1">
              <Link to={`/documents/${d.id}`} className="block truncate font-medium hover:text-indigo-400">
                {d.filename}
              </Link>
              <p className="text-xs text-neutral-500">
                {d.mime_type === "application/pdf" ? "PDF" : "Image"} · {d.page_count} page
                {d.page_count > 1 ? "s" : ""} · {new Date(d.created_at).toLocaleDateString()}
              </p>
            </div>
            <div className="flex gap-2">
              <Link to={`/documents/${d.id}/edit`} className={secondaryButton}>Edit</Link>
              <ConfirmButton name={d.filename} onConfirm={() => remove(d)} />
            </div>
          </li>
        ))}
      </ul>
    </Page>
  );
}
