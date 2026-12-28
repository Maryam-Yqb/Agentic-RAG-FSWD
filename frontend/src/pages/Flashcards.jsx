import React, { useState } from "react";
import * as api from "../api/client.js";
import { button, card, ConfirmButton, EmptyState, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { LayersIcon } from "../components/Icons.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

const GRADES = [
  ["again", "Again", "border-red-500/60 text-red-300"],
  ["hard", "Hard", "border-amber-500/60 text-amber-300"],
  ["good", "Good", "border-emerald-500/60 text-emerald-300"],
  ["easy", "Easy", "border-sky-500/60 text-sky-300"],
];

function Review({ due, onGrade }) {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = due[0];

  const grade = async (value) => {
    setBusy(true);
    if (await onGrade(current.id, value)) setShown(false);
    setBusy(false);
  };

  return (
    <section className={`${card} mx-auto max-w-2xl text-center`} aria-live="polite">
      <p className="text-xs text-neutral-500">
        {due.length} due{current.filename ? ` · ${current.filename}` : ""}
      </p>
      <p className="mt-6 whitespace-pre-wrap break-words text-lg font-medium text-neutral-100">{current.front}</p>
      {shown ? (
        <>
          <p className="mt-4 whitespace-pre-wrap break-words border-t border-neutral-800 pt-4 text-neutral-300">
            {current.back}
          </p>
          <p className="mt-6 text-xs text-neutral-400">How well did you remember it?</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {GRADES.map(([value, label, tone]) => (
              <button key={value} disabled={busy} onClick={() => grade(value)} className={`${secondaryButton} ${tone}`}>
                {label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <button onClick={() => setShown(true)} className={`${button} mt-6`}>Show answer</button>
      )}
    </section>
  );
}

function CardForm({ initial = { front: "", back: "" }, onSave, onCancel, label }) {
  const [front, setFront] = useState(initial.front);
  const [back, setBack] = useState(initial.back);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSave(front.trim(), back.trim())) {
          setFront("");
          setBack("");
        }
      }}
    >
      <input value={front} onChange={(e) => setFront(e.target.value)} maxLength={500} aria-label="Front" placeholder="Front: a question or term" className={field} />
      <textarea value={back} onChange={(e) => setBack(e.target.value)} maxLength={2000} rows={2} aria-label="Back" placeholder="Back: the answer" className={field} />
      <div className="flex gap-2">
        <button type="submit" disabled={!front.trim() || !back.trim()} className={button}>{label}</button>
        {onCancel && <button type="button" onClick={onCancel} className={secondaryButton}>Cancel</button>}
      </div>
    </form>
  );
}

export default function Flashcards() {
  const toast = useToast();
  const [courseId, setCourseId] = useState("");
  const cards = useAsync(() => api.listFlashcards(courseId), [courseId]);
  const courses = useAsync(api.listCourses, []);
  const documents = useAsync(api.listDocuments, []);
  const [documentId, setDocumentId] = useState("");
  const [count, setCount] = useState(10);
  const [generating, setGenerating] = useState(false);
  const [editing, setEditing] = useState(null);

  // returns whether it worked, so forms only clear after a successful save
  const run = async (action, message) => {
    try {
      await action();
      if (message) toast(message);
      cards.reload();
      return true;
    } catch (e) {
      toast(e.message, "error");
      return false;
    }
  };

  const generate = async (e) => {
    e.preventDefault();
    const id = Number(documentId || documents.data?.[0]?.id);
    if (!id) return;
    setGenerating(true);
    await run(() => api.generateFlashcards(id, count), "Flashcards created");
    setGenerating(false);
  };

  const all = cards.data || [];
  const due = all.filter((c) => c.due);

  return (
    <Page
      title="Flashcards"
      subtitle="Cards you find hard come back sooner; easy ones later."
      actions={
        courses.data?.length > 0 && (
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course" className={field}>
            <option value="">All courses</option>
            {courses.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )
      }
    >
      {cards.error && <ErrorMessage message={cards.error} onRetry={cards.reload} />}
      {cards.loading && !cards.data && <Loading />}
      {due.length > 0 && <Review key={due[0].id} due={due} onGrade={(id, grade) => run(() => api.reviewFlashcard(id, grade))} />}
      {cards.data && due.length === 0 && (
        <EmptyState
          icon={<LayersIcon />}
          title={all.length ? "All caught up" : "No flashcards yet"}
          description={
            all.length
              ? `Next card due ${new Date(all[0].due_at).toLocaleString()}.`
              : "Generate cards from a document, or write your own."
          }
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 text-base font-semibold text-neutral-100">Generate from a document</h2>
          {documents.data?.length === 0 ? (
            <p className="text-sm text-neutral-400">Upload a document first.</p>
          ) : (
            <form onSubmit={generate} className="space-y-2">
              <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} aria-label="Document" className={field}>
                {documents.data?.map((d) => <option key={d.id} value={d.id}>{d.filename}</option>)}
              </select>
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of cards" className={field}>
                {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} cards</option>)}
              </select>
              <button type="submit" disabled={generating || !documents.data?.length} className={button}>
                {generating ? "Generating…" : "Generate cards"}
              </button>
            </form>
          )}
        </section>
        <section className={card}>
          <h2 className="mb-3 text-base font-semibold text-neutral-100">Write a card</h2>
          <CardForm label="Add card" onSave={(front, back) => run(() => api.createFlashcard(front, back), "Card added")} />
        </section>
      </div>

      {all.length > 0 && (
        <section className={card}>
          <h2 className="mb-2 text-base font-semibold text-neutral-100">All cards ({all.length})</h2>
          <ul className="divide-y divide-neutral-800/80">
            {all.map((c) => (
              <li key={c.id} className="py-3">
                {editing === c.id ? (
                  <CardForm
                    initial={c}
                    label="Save"
                    onCancel={() => setEditing(null)}
                    onSave={async (front, back) => {
                      if (await run(() => api.updateFlashcard(c.id, front, back), "Card saved")) setEditing(null);
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-neutral-100">{c.front}</p>
                      <p className="mt-0.5 break-words text-sm text-neutral-400">{c.back}</p>
                      <p className="mt-1 text-xs text-neutral-500">
                        {c.due ? "Due now" : `Due ${new Date(c.due_at).toLocaleDateString()}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setEditing(c.id)} className={secondaryButton}>Edit</button>
                      <ConfirmButton name={c.front} onConfirm={() => run(() => api.deleteFlashcard(c.id), "Card deleted")} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
