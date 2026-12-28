import React from "react";
import { Link } from "react-router-dom";
import { card, EmptyState, Page } from "../components/ui.jsx";
import { CheckCircleIcon } from "../components/Icons.jsx";
import { useNotifications } from "../hooks/useNotifications.js";

export default function Notifications() {
  const items = useNotifications();
  return (
    <Page title="Notifications" subtitle="What is due. Items disappear once you deal with them.">
      {items.length === 0 ? (
        <EmptyState icon={<CheckCircleIcon />} title="Nothing due" description="You are all caught up." />
      ) : (
        <ul className="max-w-3xl space-y-3">
          {items.map((n) => (
            <li key={n.id}>
              <Link to={n.link} className={`${card} block transition-colors hover:border-indigo-500/60`}>
                <span className="block text-sm font-medium text-neutral-100">{n.title}</span>
                <span className="block text-xs text-neutral-400">{n.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
