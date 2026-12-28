import React, { useState } from "react";
import { Link } from "react-router-dom";

function formatUnitShort(c) {
  if (!c.page) return "";
  if (c.unit === "slide") return ` · slide ${c.page}`;
  if (c.unit === "section") return ` · section ${c.page}`;
  return ` · p. ${c.page}`;
}

function formatUnitLong(c) {
  if (!c.page) return "";
  const label = c.unit === "slide" ? "slide" : c.unit === "section" ? "section" : "page";
  return ` · ${label} ${c.page}`;
}

export default function Citations({
  citations,
  selectedCitation: controlledSelected,
  onSelectCitation,
}) {
  const [internalSelected, setInternalSelected] = useState(null);
  const isControlled = onSelectCitation !== undefined;
  const selectedCitation = isControlled ? controlledSelected : internalSelected;
  const setSelectedCitation = isControlled ? onSelectCitation : setInternalSelected;

  if (!citations || citations.length === 0) return null;

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {citations.map((c) => (
          <button
            key={c.index}
            onClick={() => setSelectedCitation(c)}
            title={`Click to view source: ${c.source}`}
            className="cursor-pointer rounded-md border border-neutral-800 bg-neutral-950/70 px-2.5 py-1 text-xs text-neutral-300 transition-colors hover:border-indigo-500/60 hover:text-indigo-300"
          >
            <span className="font-medium text-indigo-400">[{c.index}]</span> {c.source}
            {formatUnitShort(c)}
          </button>
        ))}
      </div>

      {/* Citation Detail Modal */}
      {selectedCitation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setSelectedCitation(null)}
        >
          <div
            className="max-h-[80vh] w-full max-w-2xl overflow-auto rounded-xl border border-neutral-800 bg-neutral-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between border-b border-neutral-800 bg-neutral-900 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-neutral-100">
                  Source {selectedCitation.index}
                </h3>
                <p className="mt-0.5 text-sm text-neutral-400">
                  {selectedCitation.source}
                  {formatUnitLong(selectedCitation)}
                </p>
              </div>
              <button
                onClick={() => setSelectedCitation(null)}
                aria-label="Close citation"
                className="rounded-lg px-2 py-1 text-xl leading-none text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
              >
                ×
              </button>
            </div>
            <div className="px-6 py-4">
              <div className="mb-3">
                <span className="inline-block rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-300">
                  {selectedCitation.doc_type}
                </span>
              </div>
              {selectedCitation.text && (
                <div className="prose prose-invert prose-sm max-w-none">
                  <p className="whitespace-pre-wrap leading-relaxed text-neutral-300">
                    {selectedCitation.text}
                  </p>
                </div>
              )}
              {selectedCitation.document_id && (
                <Link
                  to={`/documents/${selectedCitation.document_id}?unit=${selectedCitation.page}`}
                  state={{ highlightText: selectedCitation.text || "" }}
                  className="mt-4 inline-block text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                >
                  Open document
                </Link>
              )}
              {!selectedCitation.text && (
                <p className="italic text-neutral-500">
                  Source text excerpt not available. This citation references the document above.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
