import React, { useState } from "react";
import * as api from "../api/client.js";
import useAsync from "../hooks/useAsync.js";
import { Columns } from "../pages/Progress.jsx";
import { card, ErrorMessage, field, Loading } from "./ui.jsx";

const SERIES = [
  ["active", "Active users"],
  ["questions", "Questions asked"],
  ["uploads", "Documents added"],
  ["signups", "New accounts"],
];
const FEATURES = [
  ["quizzes", "Quizzes"],
  ["flashcards", "Flashcards"],
  ["flashcard_reviews", "Card reviews"],
  ["courses", "Courses"],
  ["exams", "Exams planned"],
  ["classrooms", "Classrooms"],
  ["bookmarks", "Bookmarks"],
];

const dayLabel = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Admin view of how the app is used over time. One chart per measure, each on its own scale. */
export default function UsageAnalytics() {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useAsync(() => api.getAnalytics(days), [days]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-neutral-100">Usage</h2>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className={`${field} max-w-44`}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {SERIES.map(([key, title]) => {
              const max = Math.max(0, ...data.daily.map((d) => d[key]));
              return (
                <div key={key} className={card}>
                  <h3 className="text-sm font-medium text-neutral-200">{title}</h3>
                  <p className="mb-3 text-xs text-neutral-500">Highest day: {max}</p>
                  <Columns
                    label={title}
                    max={max}
                    items={data.daily.map((d) => ({ key: d.date, value: d[key], tip: `${dayLabel(d.date)}: ${d[key]}` }))}
                  />
                  <div className="mt-1.5 flex justify-between text-xs text-neutral-500">
                    <span>{dayLabel(data.daily[0].date)}</span>
                    <span>{dayLabel(data.daily.at(-1).date)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className={card}>
            <h3 className="mb-3 text-sm font-medium text-neutral-200">Study features, all time</h3>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {FEATURES.map(([key, title]) => (
                <div key={key}>
                  <dt className="text-xs text-neutral-500">{title}</dt>
                  <dd className="text-lg font-semibold text-neutral-100">{data.features[key]}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
    </section>
  );
}
