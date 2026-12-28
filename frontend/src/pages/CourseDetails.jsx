import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import * as api from "../api/client.js";
import { button, card, ConfirmButton, ErrorMessage, field, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { useConversations } from "../context/ConversationsContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";
import { ColorPicker } from "./Courses.jsx";

export default function CourseDetails() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const toast = useToast();
  const { reloadConversations } = useConversations();
  const { data: course, loading, error, reload } = useAsync(() => api.getCourse(id), [id]);
  const library = useAsync(api.listDocuments, []);
  const [name, setName] = useState("");
  const [color, setColor] = useState("indigo");
  const [picked, setPicked] = useState([]);

  useEffect(() => {
    if (!course) return;
    setName(course.name);
    setColor(course.color);
    setPicked(course.documents.map((d) => d.id));
  }, [course]);

  const run = async (action, done) => {
    try {
      await action();
      done();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  if (error) return <Page title="Course"><ErrorMessage message={error} onRetry={reload} /></Page>;
  if (loading && !course) return <Page title="Course"><Loading /></Page>;
  if (!course) return null;

  const toggle = (docId) =>
    setPicked((ids) => (ids.includes(docId) ? ids.filter((i) => i !== docId) : [...ids, docId]));
  const saved = course.documents.map((d) => d.id);
  const changed = picked.length !== saved.length || picked.some((i) => !saved.includes(i));

  return (
    <Page
      title={course.name}
      subtitle="Chats in this course answer only from the documents ticked below."
      actions={
        <>
          <Link to="/courses" className={secondaryButton}>All courses</Link>
          <Link to={`/chat?course=${id}`} className={button}>Chat about this course</Link>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => api.updateCourse(id, { name: name.trim(), color }), () => {
            toast("Course saved");
            reload();
          });
        }}
        className={`${card} flex flex-wrap items-center gap-3`}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          aria-label="Course name"
          className={`${field} min-w-[14rem] flex-1`}
        />
        <ColorPicker value={color} onChange={setColor} />
        <button type="submit" disabled={!name.trim()} className={secondaryButton}>Save</button>
        <ConfirmButton
          name={course.name}
          label="Delete course"
          onConfirm={() =>
            run(() => api.deleteCourse(id), () => {
              toast("Course deleted. Its chats and documents are kept.");
              reloadConversations();
              navigate("/courses");
            })
          }
        />
      </form>

      <section className={card} aria-labelledby="course-documents">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="course-documents" className="text-base font-semibold text-neutral-100">Documents</h2>
          <button
            type="button"
            disabled={!changed}
            className={button}
            onClick={() =>
              run(() => api.setCourseDocuments(id, picked), () => {
                toast("Documents saved");
                reload();
              })
            }
          >
            Save documents
          </button>
        </div>
        {library.loading && !library.data && <Loading />}
        {library.error && <ErrorMessage message={library.error} onRetry={library.reload} />}
        {library.data?.length === 0 && (
          <p className="text-sm text-neutral-400">
            You have no documents yet. <Link to="/documents/new" className="text-indigo-400 underline">Upload one</Link>.
          </p>
        )}
        <ul className="divide-y divide-neutral-800/80">
          {library.data?.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 py-2.5 text-sm">
              <input
                id={`doc-${doc.id}`}
                type="checkbox"
                checked={picked.includes(doc.id)}
                onChange={() => toggle(doc.id)}
                className="h-4 w-4 rounded border-neutral-700 bg-neutral-950"
              />
              <label htmlFor={`doc-${doc.id}`} className="min-w-0 flex-1 truncate text-neutral-200">{doc.filename}</label>
              {doc.is_shared && <span className="text-xs text-neutral-500">Shared</span>}
              <Link to={`/documents/${doc.id}`} className="text-xs text-indigo-400 hover:text-indigo-300">Open</Link>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
