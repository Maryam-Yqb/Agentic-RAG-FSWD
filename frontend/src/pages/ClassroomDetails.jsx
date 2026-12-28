import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import * as api from "../api/client.js";
import { button, card, ConfirmButton, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

function TeacherTools({ room, run, reload }) {
  const library = useAsync(api.listDocuments, []);
  const quizzes = useAsync(api.listQuizzes, []);
  const [picked, setPicked] = useState([]);
  const [quizId, setQuizId] = useState("");
  const [due, setDue] = useState("");

  useEffect(() => setPicked(room.documents.map((d) => d.id)), [room]);
  // a teacher shares their own uploads or the common library, not another class's material
  const mine = library.data?.filter((d) => d.is_mine || d.is_shared) ?? [];

  return (
    <>
      <section className={card}>
        <h2 className="mb-3 text-base font-semibold text-neutral-100">Choose class material</h2>
        {mine.length === 0 && <p className="text-sm text-neutral-400">Upload a document first.</p>}
        <ul className="max-h-60 space-y-1.5 overflow-y-auto">
          {mine.map((d) => (
            <li key={d.id}>
              <label className="flex items-center gap-2.5 text-sm text-neutral-200">
                <input
                  type="checkbox"
                  checked={picked.includes(d.id)}
                  onChange={() => setPicked((p) => (p.includes(d.id) ? p.filter((i) => i !== d.id) : [...p, d.id]))}
                  className="h-4 w-4 rounded border-neutral-700 bg-neutral-950"
                />
                <span className="min-w-0 truncate">{d.filename}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className={`${button} mt-3`} onClick={() => run(() => api.setClassroomDocuments(room.id, picked), "Material saved")}>
          Save material
        </button>
      </section>

      <section className={card}>
        <h2 className="mb-1 text-base font-semibold text-neutral-100">Set an assignment</h2>
        <p className="mb-3 text-xs text-neutral-500">
          Pick one of your quizzes. Make one in <Link to="/study" className="text-indigo-400 underline">Study Tools</Link>.
        </p>
        <form
          className="flex flex-wrap gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api.createAssignment(room.id, { quiz_id: Number(quizId), due_date: due || undefined }), "Assignment set").then(reload);
          }}
        >
          <select value={quizId} onChange={(e) => setQuizId(e.target.value)} aria-label="Quiz" className={`${field} min-w-[12rem] flex-1`}>
            <option value="">Choose a quiz</option>
            {quizzes.data?.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            Due
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
          </label>
          <button type="submit" disabled={!quizId} className={button}>Assign</button>
        </form>
      </section>
    </>
  );
}

export default function ClassroomDetails() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();
  const { data: room, loading, error, reload } = useAsync(() => api.getClassroom(id), [id]);

  const run = async (action, message) => {
    try {
      await action();
      if (message) toast(message);
      reload();
    } catch (e) {
      toast(e.message, "error");
    }
  };
  const leave = async (action, message) => {
    try {
      await action();
      toast(message);
      navigate("/classrooms");
    } catch (e) {
      toast(e.message, "error");
    }
  };

  if (error) return <Page title="Classroom"><ErrorMessage message={error} onRetry={reload} /></Page>;
  if (!room) return <Page title="Classroom">{loading && <Loading />}</Page>;

  return (
    <Page
      title={room.name}
      subtitle={room.teaching ? "You teach this class." : `Teacher: ${room.teacher}`}
      actions={
        <>
          <Link to="/classrooms" className={secondaryButton}>All classrooms</Link>
          {room.teaching ? (
            <ConfirmButton name={room.name} label="Delete class" onConfirm={() => leave(() => api.deleteClassroom(id), "Classroom deleted")} />
          ) : (
            <ConfirmButton name={room.name} label="Leave class" confirmLabel="Confirm leave" onConfirm={() => leave(() => api.removeMember(id, profile.id), "You left the class")} />
          )}
        </>
      }
    >
      {room.join_code && (
        <p className={`${card} text-sm text-neutral-300`}>
          Students join with the code <strong className="select-all font-mono text-lg tracking-widest text-neutral-100">{room.join_code}</strong>
        </p>
      )}

      <section className={card}>
        <h2 className="mb-2 text-base font-semibold text-neutral-100">Assignments</h2>
        {room.assignments.length === 0 ? (
          <p className="text-sm text-neutral-400">None yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-800/80">
            {room.assignments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link to={`/assignments/${a.id}`} className="min-w-0 truncate text-neutral-200 hover:text-indigo-300">{a.title}</Link>
                <span className="shrink-0 text-xs text-neutral-400">
                  {a.due_date ? `Due ${a.due_date} · ` : ""}
                  {room.teaching ? `${a.submitted_count} submitted` : a.score === null ? "Not done" : `${a.score} / ${a.total}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-2 text-base font-semibold text-neutral-100">Class material</h2>
        {room.documents.length === 0 ? (
          <p className="text-sm text-neutral-400">Nothing shared yet.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {room.documents.map((d) => (
              <li key={d.id}><Link to={`/documents/${d.id}`} className="text-indigo-400 hover:text-indigo-300">{d.filename}</Link></li>
            ))}
          </ul>
        )}
      </section>

      {room.teaching && (
        <>
          <TeacherTools room={room} run={run} reload={reload} />
          <section className={card}>
            <h2 className="mb-2 text-base font-semibold text-neutral-100">Students ({room.members.length})</h2>
            <ul className="divide-y divide-neutral-800/80">
              {room.members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm text-neutral-200">
                  <span className="min-w-0 truncate">{m.username}</span>
                  <ConfirmButton name={m.username} label="Remove" confirmLabel="Confirm remove" onConfirm={() => run(() => api.removeMember(id, m.id), "Student removed")} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Page>
  );
}
