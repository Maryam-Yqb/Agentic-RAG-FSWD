import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function Citations({ citations }) {
  const [selectedCitation, setSelectedCitation] = useState(null);

  if (!citations || citations.length === 0) return null;

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {citations.map((c) => (
          <button
            key={c.index}
            onClick={() => setSelectedCitation(c)}
            title={`Click to view source: ${c.source}`}
            className="rounded-md bg-neutral-800 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-700 hover:text-indigo-400 transition-colors cursor-pointer border border-neutral-700 hover:border-indigo-500"
          >
            <span className="font-medium">[{c.index}]</span> {c.source}
            {c.page && ` · p. ${c.page}`}
          </button>
        ))}
      </div>

      {/* Citation Detail Modal */}
      {selectedCitation && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedCitation(null)}
        >
          <div
            className="bg-neutral-900 border border-neutral-700 rounded-lg max-w-2xl w-full max-h-[80vh] overflow-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-neutral-900 border-b border-neutral-700 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-neutral-100">
                  Source {selectedCitation.index}
                </h3>
                <p className="text-sm text-neutral-400 mt-1">{selectedCitation.source}
                  {selectedCitation.page && ` · page ${selectedCitation.page}`}
                </p>
              </div>
              <button
                onClick={() => setSelectedCitation(null)}
                className="text-neutral-400 hover:text-neutral-200 text-2xl leading-none"
              >
                ×
              </button>
            </div>
            <div className="px-6 py-4">
              <div className="mb-3">
                <span className="inline-block px-2 py-1 bg-neutral-800 text-neutral-300 text-xs rounded">
                  {selectedCitation.doc_type}
                </span>
              </div>
              {selectedCitation.text && (
                <div className="prose prose-invert prose-sm max-w-none">
                  <p className="text-neutral-300 leading-relaxed whitespace-pre-wrap">
                    {selectedCitation.text}
                  </p>
                </div>
              )}
              {selectedCitation.document_id && (
                <Link
                  to={`/documents/${selectedCitation.document_id}`}
                  className="mt-4 inline-block text-sm text-indigo-400 hover:underline"
                >
                  Open document
                </Link>
              )}
              {!selectedCitation.text && (
                <p className="text-neutral-500 italic">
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
