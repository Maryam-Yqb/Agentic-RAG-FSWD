import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import useAsync from "../hooks/useAsync.js";
import { useToast } from "../context/ToastContext.jsx";
import {
  card, ConfirmButton, ErrorMessage, Loading, Page, secondaryButton,
} from "../components/ui.jsx";
import * as api from "../api/client.js";

export default function DocumentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error } = useAsync(() => api.getDocument(id), [id]);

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

  return (
    <Page
      title={data.filename}
      actions={
        <>
          <Link to={`/documents/${data.id}/edit`} className={secondaryButton}>Edit</Link>
          <ConfirmButton onConfirm={remove} />
        </>
      }
    >
      <p className="text-sm text-neutral-400">
        {data.mime_type === "application/pdf" ? "PDF" : "Image"} · {data.page_count} page
        {data.page_count > 1 ? "s" : ""} · uploaded {new Date(data.created_at).toLocaleString()}
      </p>
      <h2 className="font-medium">Text read from this document</h2>
      {data.passages.map((p) => (
        <article key={p.id} className={card}>
          <h3 className="mb-1 text-xs font-semibold uppercase text-neutral-500">Page {p.page}</h3>
          <p className="whitespace-pre-wrap break-words text-sm text-neutral-300">{p.content}</p>
        </article>
      ))}
    </Page>
  );
}
