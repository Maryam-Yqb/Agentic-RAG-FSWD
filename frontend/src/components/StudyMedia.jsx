import React, { useState } from "react";
import * as api from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import useSpeech, { canSpeak } from "../hooks/useSpeech.js";
import { card, secondaryButton } from "./ui.jsx";

/** A branch can be folded away by clicking it. */
function Node({ node, root = false }) {
  const [open, setOpen] = useState(true);
  const hasChildren = node.children?.length > 0;
  return (
    <li className={root ? "" : "relative pl-4 before:absolute before:left-0 before:top-4 before:w-3 before:border-t before:border-neutral-700"}>
      <button
        type="button"
        onClick={() => hasChildren && setOpen((v) => !v)}
        aria-expanded={hasChildren ? open : undefined}
        className={`my-0.5 rounded-lg border px-2.5 py-1 text-left text-sm ${
          root
            ? "border-indigo-500/60 bg-indigo-500/15 font-semibold text-neutral-100"
            : "border-neutral-800 bg-neutral-900 text-neutral-300"
        } ${hasChildren ? "hover:border-indigo-500/60" : "cursor-default"}`}
      >
        {node.label}
        {hasChildren && !open && <span className="ml-1.5 text-xs text-neutral-500">+{node.children.length}</span>}
      </button>
      {hasChildren && open && (
        <ul className="ml-3 border-l border-neutral-700">
          {node.children.map((child, i) => (
            <Node key={`${child.label}-${i}`} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Audio overview and mind map for one document. */
export default function StudyMedia({ documentId }) {
  const toast = useToast();
  const { speaking, speak, stop } = useSpeech();
  const [script, setScript] = useState("");
  const [tree, setTree] = useState(null);
  const [busy, setBusy] = useState("");

  const run = async (kind, action) => {
    setBusy(kind);
    try {
      await action();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const listen = () => {
    if (speaking) return stop();
    if (script) return speak(script);
    return run("audio", async () => {
      const { script: next } = await api.getAudioOverview(documentId);
      setScript(next);
      if (canSpeak) speak(next);
    });
  };

  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="mr-auto text-base font-semibold text-neutral-100">Overview</h2>
        <button type="button" onClick={listen} disabled={busy === "audio"} className={secondaryButton}>
          {busy === "audio" ? "Preparing…" : speaking ? "Stop audio" : "Audio overview"}
        </button>
        {!tree && (
          <button
            type="button"
            disabled={busy === "map"}
            className={secondaryButton}
            onClick={() => run("map", async () => setTree((await api.getMindMap(documentId)).tree))}
          >
            {busy === "map" ? "Drawing…" : "Mind map"}
          </button>
        )}
      </div>
      {script && <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-300">{script}</p>}
      {tree && (
        <ul className="overflow-x-auto pb-1" aria-label="Mind map">
          <Node node={tree} root />
        </ul>
      )}
    </section>
  );
}
