import React, { useEffect, useRef, useState } from "react";
import * as api from "../api/client.js";

const MAX_MB = 20;

export default function Documents() {
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(null);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  const refresh = () => api.listDocuments().then(setDocuments).catch((e) => setError(e.message));

  useEffect(() => { refresh(); }, []);

  const upload = async (event) => {
    const files = [...event.target.files];
    event.target.value = ""; // allows picking the same file again
    setError("");
    const failures = [];
    for (const file of files) {
      setUploading(file.name);
      try {
        if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Larger than ${MAX_MB} MB`);
        await api.uploadDocument(file);
        await refresh();
      } catch (e) {
        failures.push(`${file.name}: ${e.message}`);
      }
    }
    setUploading(null);
    setError(failures.join("\n"));
  };

  const remove = async (id) => {
    setError("");
    try {
      await api.deleteDocument(id);
    } catch (e) {
      setError(e.message);
    }
    refresh();
  };

  return (
    <div className="flex max-h-[45%] flex-col border-t border-neutral-800 pt-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">My documents</h2>
        <button
          onClick={() => inputRef.current.click()}
          disabled={!!uploading}
          className="rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-50"
        >
          Upload
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          multiple
          hidden
          onChange={upload}
        />
      </div>

      {uploading && (
        <p className="mb-2 animate-pulse break-words text-xs text-indigo-400">Reading {uploading}…</p>
      )}
      {error && <p className="mb-2 whitespace-pre-line break-words text-xs text-red-400">{error}</p>}

      <ul className="space-y-1 overflow-y-auto">
        {documents.map((d) => (
          <li key={d.id} className="group flex items-center justify-between gap-2 rounded-lg px-3 py-1 text-sm hover:bg-neutral-900">
            <span className="truncate" title={d.filename}>{d.filename}</span>
            <span className="flex shrink-0 items-center gap-2 text-xs text-neutral-500">
              {d.page_count > 1 && `${d.page_count} pages`}
              <button
                onClick={() => remove(d.id)}
                aria-label={`Delete ${d.filename}`}
                className="opacity-0 hover:text-red-400 focus:opacity-100 group-hover:opacity-100"
              >
                ✕
              </button>
            </span>
          </li>
        ))}
        {documents.length === 0 && !uploading && (
          <li className="text-xs text-neutral-500">Upload a PDF or image to ask questions about it.</li>
        )}
      </ul>
    </div>
  );
}
