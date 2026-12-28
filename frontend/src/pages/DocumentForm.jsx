import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { button, card, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";
import { ImportForm, UploadJobs } from "../components/ImportPanels.jsx";

const MAX_MB = 20;
const TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
]);
const EXT_RE = /\.(pdf|docx|pptx|txt|png|jpe?g)$/i;

function isSupportedFile(file) {
  return TYPES.has(file.type) || EXT_RE.test(file.name);
}

/** Uploads a new document, or renames the one in the URL. */
export default function DocumentForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const file = files[0] ?? null;
  const several = files.length > 1;
  const [mode, setMode] = useState("file"); // "file" | "web" | "text"
  const [language, setLanguage] = useState("eng");
  const [jobsVersion, setJobsVersion] = useState(0);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    api.getDocument(id)
      .then((d) => setName(d.filename))
      .catch((e) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const validate = () => {
    const found = {};
    if (!editing) {
      if (!file) found.file = "Choose a file to upload.";
      else if (!files.every(isSupportedFile)) found.file = "Only PDF, DOCX, PPTX, TXT, PNG and JPEG files are supported.";
      else if (files.some((f) => f.size > MAX_MB * 1024 * 1024)) found.file = `Each file must be under ${MAX_MB} MB.`;
      else if (files.length > 10) found.file = "Choose at most 10 files at a time.";
    } else if (!name.trim()) {
      found.name = "Enter a name.";
    }
    return found;
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      if (!editing && several) {
        for (const f of files) await api.queueUpload(f, shared, language);
        toast(`${files.length} files are being read`);
        setFiles([]);
        event.target.reset();
        setJobsVersion((v) => v + 1);
        setSaving(false);
        return;
      }
      const saved = editing
        ? await api.renameDocument(id, name.trim())
        : await api.uploadDocument(file, name.trim(), shared, language);
      toast(editing ? "Document renamed" : "Document uploaded");
      navigate(`/documents/${saved.id}`);
    } catch (e) {
      setErrors({ form: e.message });
      setSaving(false);
    }
  };

  const title = editing ? "Edit document" : "Upload document";
  if (loading) return <Page title={title}><Loading /></Page>;
  if (loadError) return <Page title={title}><ErrorMessage message={loadError} /></Page>;

  return (
    <Page
      title={title}
      subtitle={
        editing
          ? "Update the display name of this document."
          : `Supported formats: PDF, DOCX, PPTX, TXT, PNG, JPEG (max ${MAX_MB} MB).`
      }
    >
      {!editing && (
        <div role="tablist" aria-label="Source" className="flex flex-wrap gap-2">
          {[["file", "Upload files"], ["web", "From a web page"], ["text", "Paste text"]].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`${secondaryButton} ${mode === value ? "border-indigo-500/60 bg-indigo-600/15 text-indigo-300" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!editing && mode !== "file" && <ImportForm key={mode} mode={mode} />}
      {(editing || mode === "file") && (
      <form onSubmit={submit} noValidate className={`${card} max-w-lg space-y-5`}>
        {errors.form && <ErrorMessage message={errors.form} />}

        {!editing && (
          <div>
            <label htmlFor="file" className="mb-1.5 block text-sm font-medium text-neutral-300">
              File (PDF, DOCX, PPTX, TXT, PNG or JPEG, up to {MAX_MB} MB)
            </label>
            <input
              id="file"
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg"
              className={field}
              aria-invalid={!!errors.file}
              aria-describedby="file-error"
              onChange={(e) => { setFiles(Array.from(e.target.files)); setErrors({}); }}
            />
            {errors.file && <p id="file-error" className="mt-1.5 text-xs text-red-400">{errors.file}</p>}
          </div>
        )}

        {!editing && (
          <label className="block text-sm font-medium text-neutral-300">
            Language in scans and pictures
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className={`${field} mt-1.5`}>
              <option value="eng">English</option>
              <option value="urd">Urdu</option>
              <option value="eng+urd">English and Urdu</option>
            </select>
          </label>
        )}

        {!several && (
        <div>
          <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-neutral-300">
            Name {!editing && <span className="font-normal text-neutral-500">(optional)</span>}
          </label>
          <input
            id="name"
            className={field}
            maxLength={200}
            value={name}
            aria-invalid={!!errors.name}
            aria-describedby="name-error"
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && <p id="name-error" className="mt-1.5 text-xs text-red-400">{errors.name}</p>}
        </div>
        )}

        {!editing && isAdmin && (
          <label className="flex items-center gap-2.5 text-sm text-neutral-300">
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-700 bg-neutral-900 accent-indigo-600"
            />
            <span>Add to shared knowledge base (visible to all users)</span>
          </label>
        )}

        <div className="flex gap-2.5 pt-1">
          <button type="submit" className={button} disabled={saving}>
            {saving ? (editing ? "Saving…" : "Reading the file…") : editing ? "Save" : several ? `Upload ${files.length} files` : "Upload"}
          </button>
          <Link to="/documents" className={secondaryButton}>Cancel</Link>
        </div>
      </form>
      )}
      {!editing && mode === "file" && <UploadJobs version={jobsVersion} />}
    </Page>
  );
}
