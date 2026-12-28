import React, { useState } from "react";
import { button, card, ConfirmButton, field, secondaryButton } from "./ui.jsx";

/** A document's highlights and notes, with a form for the current selection. */
export default function Notes({ notes, unit, selection, onClearSelection, onAdd, onRemove }) {
  const [body, setBody] = useState("");

  const save = async (e) => {
    e.preventDefault();
    if (await onAdd({ page: selection?.page, quote: selection?.quote, body: body.trim() })) {
      setBody("");
      onClearSelection();
    }
  };

  return (
    <section className={card} aria-labelledby="notes">
      <h2 id="notes" className="text-base font-semibold text-neutral-100">Highlights and notes</h2>
      <p className="mb-3 text-xs text-neutral-500">Select words in the text below to highlight them. Only you can see these.</p>
      <form onSubmit={save} className="space-y-2">
        {selection && (
          <blockquote className="border-l-2 border-indigo-500 pl-3 text-sm text-neutral-300">
            “{selection.quote}”
          </blockquote>
        )}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={2} aria-label="Note" placeholder="Write a note" className={field} />
        <div className="flex gap-2">
          <button type="submit" disabled={!selection && !body.trim()} className={button}>
            {selection ? "Save highlight" : "Add note"}
          </button>
          {selection && <button type="button" onClick={onClearSelection} className={secondaryButton}>Cancel</button>}
        </div>
      </form>
      {/* stays on screen while the selected text is far below this panel */}
      {selection && (
        <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 gap-2 rounded-xl border border-neutral-700 bg-neutral-900 p-2 shadow-2xl">
          <button type="button" onClick={save} className={button}>Highlight selection</button>
          <button type="button" onClick={onClearSelection} className={secondaryButton}>Dismiss</button>
        </div>
      )}
      {notes.length > 0 && (
        <ul className="mt-4 divide-y divide-neutral-800/80">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                {n.quote && <p className="break-words text-neutral-400">“{n.quote}”</p>}
                {n.body && <p className="whitespace-pre-wrap break-words text-neutral-200">{n.body}</p>}
                {n.page && <p className="text-xs text-neutral-500">{unit} {n.page}</p>}
              </div>
              <ConfirmButton name="note" onConfirm={() => onRemove(n.id)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
