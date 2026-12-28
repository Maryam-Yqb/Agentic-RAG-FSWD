import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import * as api from "../api/client.js";
import { button, card, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

export default function Assignment() {
  const id = Number(useParams().id);
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => api.getAssignment(id), [id]);
  const [answers, setAnswers] = useState({});

  if (error) return <Page title="Assignment"><ErrorMessage message={error} onRetry={reload} /></Page>;
  if (!data) return <Page title="Assignment">{loading && <Loading />}</Page>;

  const done = data.teaching || data.score !== null;
  const answered = data.questions.every((_, i) => answers[i] !== undefined);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.submitAssignment(id, data.questions.map((_, i) => answers[i]));
      reload();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <Page
      title={data.title}
      subtitle={data.due_date ? `Due ${data.due_date}` : "No due date"}
      actions={<Link to={`/classrooms/${data.classroom_id}`} className={secondaryButton}>Back to class</Link>}
    >
      {!data.teaching && data.score !== null && (
        <p className={`${card} text-lg font-semibold text-neutral-100`}>You scored {data.score} / {data.questions.length}</p>
      )}
      {data.teaching && (
        <section className={card}>
          <h2 className="mb-2 text-base font-semibold text-neutral-100">Results</h2>
          {data.results.length === 0 ? (
            <p className="text-sm text-neutral-400">No one has submitted yet.</p>
          ) : (
            <table className="w-full text-left text-sm text-neutral-300">
              <thead><tr><th className="py-1">Student</th><th>Score</th><th>Submitted</th></tr></thead>
              <tbody>
                {data.results.map((r) => (
                  <tr key={r.username}><td className="py-1">{r.username}</td><td>{r.score} / {r.total}</td><td>{new Date(r.submitted_at).toLocaleDateString()}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      <form onSubmit={submit} className="space-y-4">
        {data.questions.map((q, i) => (
          <fieldset key={i} className={card} disabled={done}>
            <legend className="sr-only">Question {i + 1}</legend>
            <p className="mb-2 text-sm font-medium text-neutral-100">{i + 1}. {q.question}</p>
            {q.options.map((option, n) => {
              const chosen = (data.my_answers ?? answers)[i] === n;
              const right = q.correct_index === n;
              return (
                <label key={n} className={`flex items-center gap-2.5 py-1 text-sm ${done && right ? "text-emerald-400" : done && chosen ? "text-red-400" : "text-neutral-300"}`}>
                  <input type="radio" name={`q${i}`} checked={chosen} onChange={() => setAnswers((a) => ({ ...a, [i]: n }))} />
                  <span>{option}{done && right ? " ✓" : done && chosen ? " ✗" : ""}</span>
                </label>
              );
            })}
            {done && q.explanation && <p className="mt-2 text-xs text-neutral-400">{q.explanation}</p>}
          </fieldset>
        ))}
        {!done && <button type="submit" disabled={!answered} className={button}>Submit answers</button>}
      </form>
    </Page>
  );
}
