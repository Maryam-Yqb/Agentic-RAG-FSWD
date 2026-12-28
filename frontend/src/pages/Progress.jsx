import React from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client.js";
import { card, ErrorMessage, Loading, Page, StatCard } from "../components/ui.jsx";
import { ChatIcon, CheckCircleIcon, LayersIcon, SparklesIcon } from "../components/Icons.jsx";
import useAsync from "../hooks/useAsync.js";

const KINDS = [["review", "Card reviews"], ["quiz", "Quizzes"], ["question", "Questions"], ["task", "Plan tasks"]];
const total = (d) => KINDS.reduce((sum, [k]) => sum + d[k], 0);
const dayLabel = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** One series of columns; each shows its details on hover or keyboard focus. */
export function Columns({ items, max, label }) {
  return (
    <div role="list" aria-label={label} className="flex h-40 items-end gap-0.5 border-b border-neutral-800">
      {items.map((item) => (
        <div
          key={item.key}
          role="listitem"
          tabIndex={0}
          aria-label={item.tip}
          className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
        >
          <span
            className="w-full max-w-6 rounded-t bg-indigo-500 group-hover:bg-indigo-400 group-focus:bg-indigo-400"
            style={{ height: `${max ? (item.value / max) * 100 : 0}%` }}
          />
          <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-48 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-center text-xs text-neutral-200 group-hover:block group-focus:block">
            {item.tip}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Progress() {
  const { data, loading, error, reload } = useAsync(api.getProgress, []);
  if (error) return <Page title="Progress"><ErrorMessage message={error} onRetry={reload} /></Page>;
  if (loading && !data) return <Page title="Progress"><Loading /></Page>;
  if (!data) return null;

  const { days, quizzes, weak_topics: weak, totals, streak } = data;
  const busiest = Math.max(...days.map(total));

  return (
    <Page title="Progress" subtitle="How often you study, how you score, and what needs more work.">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<SparklesIcon />} label="Day streak" value={streak} />
        <StatCard icon={<LayersIcon />} label="Card reviews" value={totals.review} />
        <StatCard icon={<CheckCircleIcon />} label="Quizzes finished" value={totals.quiz} />
        <StatCard icon={<ChatIcon />} label="Questions asked" value={totals.question} />
      </dl>

      <section className={card} aria-labelledby="activity">
        <h2 id="activity" className="mb-1 text-base font-semibold text-neutral-100">Study actions, last 14 days</h2>
        <p className="mb-8 text-xs text-neutral-500">Busiest day: {busiest}</p>
        <Columns
          label="Study actions per day"
          max={busiest}
          items={days.map((d) => ({
            key: d.day,
            value: total(d),
            tip: `${dayLabel(d.day)}: ${total(d)} (${KINDS.map(([k, l]) => `${l.toLowerCase()} ${d[k]}`).join(", ")})`,
          }))}
        />
        <div className="mt-1 flex justify-between text-xs text-neutral-500">
          <span>{dayLabel(days[0].day)}</span>
          <span>Today</span>
        </div>
        <details className="mt-3 text-xs text-neutral-400">
          <summary className="cursor-pointer">Show as table</summary>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-left">
              <thead>
                <tr><th className="py-1 pr-3">Day</th>{KINDS.map(([k, l]) => <th key={k} className="pr-3">{l}</th>)}</tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day}><td className="py-0.5 pr-3">{dayLabel(d.day)}</td>{KINDS.map(([k]) => <td key={k}>{d[k]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card} aria-labelledby="scores">
          <h2 id="scores" className="mb-8 text-base font-semibold text-neutral-100">Recent quiz scores (%)</h2>
          {quizzes.length === 0 ? (
            <p className="text-sm text-neutral-400">
              No finished quizzes yet. <Link to="/study" className="text-indigo-400 underline">Take one</Link>.
            </p>
          ) : (
            <>
              <Columns
                label="Quiz scores, oldest first"
                max={100}
                items={quizzes.map((q) => ({ key: q.id, value: q.percent, tip: `${q.title}: ${q.percent}%` }))}
              />
              <p className="mt-1 text-xs text-neutral-500">
                Oldest to newest. Latest: {quizzes[quizzes.length - 1].percent}%
              </p>
            </>
          )}
        </section>

        <section className={card} aria-labelledby="weak">
          <h2 id="weak" className="mb-3 text-base font-semibold text-neutral-100">Needs more work</h2>
          {weak.length === 0 ? (
            <p className="text-sm text-neutral-400">
              Nothing below 70% so far. Review flashcards or take quizzes to fill this in.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-800/80">
              {weak.map((w) => (
                <li key={w.document_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link to={`/documents/${w.document_id}`} className="min-w-0 truncate text-neutral-200 hover:text-indigo-300">
                    {w.filename}
                  </Link>
                  <span className="shrink-0 text-neutral-400">{w.percent}% of {w.answered} answers</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Page>
  );
}
