import React, { useCallback, useState } from "react";
import * as api from "../api/client.js";
import useAsync from "../hooks/useAsync.js";
import { ThumbsDownIcon, ThumbsUpIcon } from "../components/Icons.jsx";
import { Badge, card, EmptyState, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";

const PAGE_SIZE = 20;

export default function AdminFeedback() {
  const [filter, setFilter] = useState("");
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () => api.listAdminFeedback({ limit: PAGE_SIZE, offset, feedback: filter }),
    [offset, filter],
  );
  const { data, loading, error, reload } = useAsync(load);

  const selectFilter = (next) => {
    setFilter(next);
    setOffset(0);
  };

  const total = data?.total ?? 0;

  return (
    <Page
      title="Feedback Review"
      subtitle="Rated question-and-answer pairs across users (only the rated turn is shown)."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            ["", "All"],
            ["up", "Helpful"],
            ["down", "Needs work"],
          ].map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => selectFilter(value)}
              className={
                filter === value
                  ? "rounded-lg border border-indigo-500/60 bg-indigo-600/15 px-3.5 py-1.5 text-sm font-medium text-indigo-300"
                  : secondaryButton
              }
            >
              {label}
            </button>
          ))}
        </div>
        {data && (
          <p className="text-xs text-neutral-400">
            {total} rated {total === 1 ? "answer" : "answers"}
          </p>
        )}
      </div>

      {loading && !data && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}

      {data && data.items.length === 0 && (
        <EmptyState
          icon={<ThumbsUpIcon size={20} />}
          title="No feedback entries yet"
          description="User ratings on assistant answers will appear here."
        />
      )}

      {data && data.items.length > 0 && (
        <div className="space-y-3">
          {data.items.map((item) => {
            const isUp = item.feedback === "up";
            return (
              <article key={item.id} className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={isUp ? "emerald" : "red"}>
                      {isUp ? <ThumbsUpIcon size={12} className="mr-1" /> : <ThumbsDownIcon size={12} className="mr-1" />}
                      {isUp ? "Helpful" : "Needs work"}
                    </Badge>
                    <span className="text-xs font-medium text-neutral-300">{item.username}</span>
                  </div>
                  <time className="text-xs text-neutral-500">
                    {new Date(item.created_at).toLocaleString()}
                  </time>
                </div>

                <div className="rounded-lg border border-neutral-800/80 bg-neutral-900/50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Question</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-100">
                    {item.question || "(No preceding question)"}
                  </p>
                </div>

                <div className="rounded-lg border border-neutral-800/80 bg-neutral-900/50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Answer</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-200">{item.answer}</p>
                </div>
              </article>
            );
          })}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className={secondaryButton}
              >
                Previous
              </button>
              <span className="text-xs text-neutral-400">
                Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className={secondaryButton}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
