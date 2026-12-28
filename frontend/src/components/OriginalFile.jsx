import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { card, secondaryButton } from "./ui.jsx";

/** Shows a PDF or picture as it was uploaded, and downloads any kept file. */
export default function OriginalFile({ document: doc, page }) {
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [open, setOpen] = useState(false);
  const isPdf = doc.mime_type === "application/pdf";
  const isImage = doc.mime_type.startsWith("image/");

  // the file needs the sign-in token, so it is fetched and shown from memory
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  const load = async () => {
    if (url) return url;
    const made = URL.createObjectURL(await api.getDocumentFile(doc.id));
    setUrl(made);
    return made;
  };

  const view = async () => {
    if (open) return setOpen(false);
    try {
      await load();
      setOpen(true);
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const download = async () => {
    try {
      const link = window.document.createElement("a");
      link.href = await load();
      link.download = doc.filename;
      link.click();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(isPdf || isImage) && (
          <button type="button" onClick={view} aria-expanded={open} className={secondaryButton}>
            {open ? "Hide original" : isPdf && page ? `View page ${page} in the PDF` : "View original"}
          </button>
        )}
        <button type="button" onClick={download} className={secondaryButton}>Download</button>
      </div>
      {open && url && (
        <div className={`${card} p-2`}>
          {isPdf ? (
            <>
              <iframe key={page} title={doc.filename} src={`${url}#page=${page || 1}&view=FitH`} className="h-[75vh] w-full rounded-lg bg-white" />
              <p className="mt-1 text-xs text-neutral-500">Blank on a phone? Use Download instead.</p>
            </>
          ) : (
            <img src={url} alt={doc.filename} className="mx-auto max-h-[75vh] max-w-full rounded-lg" />
          )}
        </div>
      )}
    </div>
  );
}
