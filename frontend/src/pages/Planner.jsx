import React, { useState } from "react";
import * as api from "../api/client.js";
import { button, card, ConfirmButton, EmptyState, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { CheckCircleIcon } from "../components/Icons.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

const localDay = () => new Date().toLocaleDateString("en-CA");
const nice = (day) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function Plan({ id, onChange, run }) {
  const { data, error, reload } = useAsync(() => api.getExam(id), [id]);
  // ticks show at once, before the server has answered
  const [ticked, setTicked] = useState({});
  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const today = localDay();
  const after = () => {
    reload();
    onChange();
  };

  return (
    <div className="mt-4 border-t border-neutral-800 pt-3">
      <ul className="space-y-2">
        {data.tasks.map((task) => ({ ...task, done: ticked[task.id] ?? task.done })).map((t) => (
          <li key={t.id} className="flex items-start gap-3 text-sm">
            <input
              id={`task-${t.id}`}
              type="checkbox"
              checked={t.done}
              onChange={() => {
                setTicked((v) => ({ ...v, [t.id]: !t.done }));
                run(async () => {
                  try {
                    await api.setTaskDone(t.id, !t.done);
                  } catch (e) {
                    setTicked((v) => ({ ...v, [t.id]: t.done }));
                    throw e;
                  }
                }, after);
              }}
              className="mt-0.5 h-4 w-4 rounded border-neutral-700 bg-neutral-950"
            />
            <label htmlFor={`task-${t.id}`} className="min-w-0 flex-1 break-words">
              <span className={t.done ? "text-neutral-500 line-through" : "text-neutral-200"}>{t.title}</span>
              <span className={`ml-2 text-xs ${!t.done && t.day < today ? "text-amber-400" : "text-neutral-500"}`}>
                {t.day === today ? "Today" : nice(t.day)}
                {!t.done && t.day < today ? " (overdue)" : ""}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className={`${secondaryButton} mt-3`} onClick={() => run(() => api.replanExam(id), after)}>
        Re-plan remaining days
      </button>
    </div>
  );
}

export default function Planner() {
  const toast = useToast();
  const exams = useAsync(api.listExams, []);
  const courses = useAsync(api.listCourses, []);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [courseId, setCourseId] = useState("");
  const [open, setOpen] = useState(null);

  const run = async (action, done) => {
    try {
      const result = await action();
      done?.(result);
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const add = (e) => {
    e.preventDefault();
    run(
      () => api.createExam({ title: title.trim(), exam_date: date, course_id: courseId ? Number(courseId) : undefined }),
      (exam) => {
        setTitle("");
        setDate("");
        setOpen(exam.id);
        exams.reload();
      }
    );
  };

  return (
    <Page title="Exam planner" subtitle="Add an exam and get a day-by-day revision plan.">
      <form onSubmit={add} className={`${card} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Exam name" aria-label="Exam name" className={field} />
        <input type="date" value={date} min={localDay()} onChange={(e) => setDate(e.target.value)} aria-label="Exam date" className={field} />
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course" className={field}>
          <option value="">No course</option>
          {courses.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="submit" disabled={!title.trim() || !date} className={button}>Make a plan</button>
      </form>
      <p className="text-xs text-neutral-500">Choose a course to have its documents scheduled for you.</p>

      {exams.error && <ErrorMessage message={exams.error} onRetry={exams.reload} />}
      {exams.loading && !exams.data && <Loading />}
      {exams.data?.length === 0 && (
        <EmptyState icon={<CheckCircleIcon />} title="No exams yet" description="Add your next exam above." />
      )}
      {exams.data?.map((exam) => (
        <section key={exam.id} className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold text-neutral-100">{exam.title}</h2>
              <p className="text-xs text-neutral-400">
                {nice(exam.exam_date)}
                {exam.course_name ? ` · ${exam.course_name}` : ""} · {exam.done_count} of {exam.task_count} done
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" aria-expanded={open === exam.id} onClick={() => setOpen(open === exam.id ? null : exam.id)} className={secondaryButton}>
                {open === exam.id ? "Hide plan" : "Show plan"}
              </button>
              <ConfirmButton name={exam.title} onConfirm={() => run(() => api.deleteExam(exam.id), exams.reload)} />
            </div>
          </div>
          {open === exam.id && <Plan id={exam.id} onChange={exams.reload} run={run} />}
        </section>
      ))}
    </Page>
  );
}
