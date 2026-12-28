import React, { useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client.js";
import { COURSE_DOTS } from "../courseColors.js";
import { button, card, EmptyState, ErrorMessage, field, Loading, Page } from "../components/ui.jsx";
import { LayersIcon } from "../components/Icons.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

export function ColorPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Course colour" className="flex items-center gap-2">
      {Object.entries(COURSE_DOTS).map(([name, dot]) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={value === name}
          aria-label={name}
          onClick={() => onChange(name)}
          className={`h-6 w-6 rounded-full ${dot} ${value === name ? "ring-2 ring-neutral-100 ring-offset-2 ring-offset-neutral-950" : "opacity-60 hover:opacity-100"}`}
        />
      ))}
    </div>
  );
}

export default function Courses() {
  const { data: courses, loading, error, reload } = useAsync(api.listCourses, []);
  const [name, setName] = useState("");
  const [color, setColor] = useState("indigo");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const add = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.createCourse(name.trim(), color);
      setName("");
      reload();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page title="Courses" subtitle="Group your documents and chats by subject.">
      <form onSubmit={add} className={`${card} flex flex-wrap items-center gap-3`}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder="New course, e.g. Biology 101"
          aria-label="Course name"
          className={`${field} min-w-[14rem] flex-1`}
        />
        <ColorPicker value={color} onChange={setColor} />
        <button type="submit" disabled={saving || !name.trim()} className={button}>
          Add course
        </button>
      </form>

      {loading && !courses && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {courses?.length === 0 && (
        <EmptyState
          icon={<LayersIcon />}
          title="No courses yet"
          description="Add a course, then put documents in it to chat about one subject at a time."
        />
      )}
      {courses?.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link to={`/courses/${c.id}`} className={`${card} block transition-colors hover:border-indigo-500/60`}>
                <span className="flex items-center gap-2.5">
                  <span className={`h-3 w-3 shrink-0 rounded-full ${COURSE_DOTS[c.color]}`} />
                  <span className="truncate font-medium text-neutral-100">{c.name}</span>
                </span>
                <span className="mt-2 block text-xs text-neutral-400">
                  {c.document_count} {c.document_count === 1 ? "document" : "documents"} · {c.chat_count}{" "}
                  {c.chat_count === 1 ? "chat" : "chats"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
