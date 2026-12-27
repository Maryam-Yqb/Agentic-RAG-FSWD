import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { button, card, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";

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
  const [file, setFile] = useState(null);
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
      else if (!isSupportedFile(file)) found.file = "Only PDF, DOCX, PPTX, TXT, PNG and JPEG files are supported.";
      else if (file.size > MAX_MB * 1024 * 1024) found.file = `The file is larger than ${MAX_MB} MB.`;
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
      const saved = editing
        ? await api.renameDocument(id, name.trim())
        : await api.uploadDocument(file, name.trim(), shared);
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
              accept=".pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg"
              className={field}
              aria-invalid={!!errors.file}
              aria-describedby="file-error"
              onChange={(e) => { setFile(e.target.files[0] ?? null); setErrors({}); }}
            />
            {errors.file && <p id="file-error" className="mt-1.5 text-xs text-red-400">{errors.file}</p>}
          </div>
        )}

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
            {saving ? (editing ? "Saving…" : "Reading the file…") : editing ? "Save" : "Upload"}
          </button>
          <Link to="/documents" className={secondaryButton}>Cancel</Link>
        </div>
      </form>
    </Page>
  );
}
