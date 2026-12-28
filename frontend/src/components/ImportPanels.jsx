import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { button, card, ErrorMessage, field } from "./ui.jsx";

/** Imports a web page, or takes pasted text such as a video transcript. */
export function ImportForm({ mode }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = mode === "web" ? url.trim() : title.trim() && text.trim();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = mode === "web" ? await api.importUrl(url.trim()) : await api.importText(title.trim(), text);
      toast("Document added");
      navigate(`/documents/${saved.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${card} max-w-lg space-y-4`}>
      {error && <ErrorMessage message={error} />}
      {mode === "web" ? (
        <label className="block text-sm font-medium text-neutral-300">
          Link to a web page, text file or PDF
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={`${field} mt-1.5`} />
        </label>
      ) : (
        <>
          <label className="block text-sm font-medium text-neutral-300">
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={190} className={`${field} mt-1.5`} />
          </label>
          <label className="block text-sm font-medium text-neutral-300">
            Text
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={90000} rows={10} className={`${field} mt-1.5`} />
          </label>
          <p className="text-xs text-neutral-500">
            For a YouTube video, open its description, choose “Show transcript”, and paste it here.
          </p>
        </>
      )}
      <button type="submit" disabled={busy || !ready} className={button}>
        {busy ? "Importing…" : "Import"}
      </button>
    </form>
  );
}

const STATUS = { queued: "Waiting", processing: "Reading…", done: "Ready", failed: "Failed" };

/** Background uploads and how far each has got. */
export function UploadJobs({ version }) {
  const [jobs, setJobs] = useState([]);

  useEffect(() => {
    let stale = false;
    let timer;
    const load = async () => {
      try {
        const rows = await api.listUploadJobs();
        if (stale) return;
        setJobs(rows);
        if (rows.some((j) => j.status === "queued" || j.status === "processing")) timer = setTimeout(load, 1500);
      } catch {
        // the list is only a status display; the next upload reloads it
      }
    };
    load();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [version]);

  if (!jobs.length) return null;
  return (
    <section className={`${card} max-w-lg`} aria-live="polite">
      <h2 className="mb-2 text-base font-semibold text-neutral-100">Recent background uploads</h2>
      <ul className="divide-y divide-neutral-800/80 text-sm">
        {jobs.map((j) => (
          <li key={j.id} className="py-2">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-neutral-200">{j.filename}</span>
              {j.status === "done" && j.document_id ? (
                <Link to={`/documents/${j.document_id}`} className="shrink-0 text-emerald-400 underline">Open</Link>
              ) : (
                <span className={`shrink-0 ${j.status === "failed" ? "text-red-400" : "text-neutral-400"}`}>
                  {STATUS[j.status]}
                </span>
              )}
            </div>
            {j.error && <p className="text-xs text-red-400">{j.error}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
