import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import { button, card, EmptyState, ErrorMessage, field, Loading, Page } from "../components/ui.jsx";
import { UsersIcon } from "../components/Icons.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import useAsync from "../hooks/useAsync.js";

export default function Classrooms() {
  const { profile } = useAuth();
  const canTeach = profile?.role === "teacher" || profile?.role === "admin";
  const navigate = useNavigate();
  const toast = useToast();
  const rooms = useAsync(api.listClassrooms, []);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  const go = async (action) => {
    try {
      const room = await action();
      navigate(`/classrooms/${room.id}`);
    } catch (e) {
      toast(e.message, "error");
    }
  };

  return (
    <Page title="Classrooms" subtitle="Share course material and assignments.">
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(() => api.joinClassroom(code.trim()));
          }}
          className={`${card} flex flex-wrap gap-3`}
        >
          <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} placeholder="Class code" aria-label="Class code" className={`${field} min-w-[10rem] flex-1`} />
          <button type="submit" disabled={!code.trim()} className={button}>Join class</button>
        </form>
        {canTeach && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go(() => api.createClassroom(name.trim()));
            }}
            className={`${card} flex flex-wrap gap-3`}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="New classroom name" aria-label="New classroom name" className={`${field} min-w-[10rem] flex-1`} />
            <button type="submit" disabled={!name.trim()} className={button}>Create class</button>
          </form>
        )}
      </div>

      {rooms.error && <ErrorMessage message={rooms.error} onRetry={rooms.reload} />}
      {rooms.loading && !rooms.data && <Loading />}
      {rooms.data?.length === 0 && (
        <EmptyState
          icon={<UsersIcon />}
          title="No classrooms yet"
          description={canTeach ? "Create one and give students its code." : "Ask your teacher for a class code."}
        />
      )}
      {rooms.data?.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.data.map((r) => (
            <li key={r.id}>
              <Link to={`/classrooms/${r.id}`} className={`${card} block transition-colors hover:border-indigo-500/60`}>
                <span className="block truncate font-medium text-neutral-100">{r.name}</span>
                <span className="mt-1 block text-xs text-neutral-400">
                  {r.teaching ? "You teach this" : `Teacher: ${r.teacher}`} · {r.member_count}{" "}
                  {r.member_count === 1 ? "student" : "students"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
