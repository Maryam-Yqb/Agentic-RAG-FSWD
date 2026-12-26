import React, { useState } from "react";

export const button =
  "inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center rounded-lg border border-neutral-700 px-3 py-1.5 text-sm text-neutral-200 hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";
export const field =
  "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm outline-none focus:border-indigo-500";
export const card = "rounded-xl border border-neutral-800 bg-neutral-900 p-4";

/** Scrollable page body with a title and optional actions. */
export function Page({ title, actions, children }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="break-all text-xl font-semibold">{title}</h1>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export const Loading = () => (
  <p role="status" className="animate-pulse text-sm text-neutral-400">Loading…</p>
);

export function ErrorMessage({ message, onRetry }) {
  return (
    <div role="alert" className="rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-200">
      {message}
      {onRetry && (
        <button onClick={onRetry} className="ml-3 underline">Try again</button>
      )}
    </div>
  );
}

/** Asks for a second click instead of a browser dialog. */
export function ConfirmButton({ onConfirm, label = "Delete", confirmLabel = "Confirm delete", name }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      aria-label={name ? `${armed ? confirmLabel : label} ${name}` : undefined}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      onBlur={() => setArmed(false)}
      className={`${secondaryButton} ${armed ? "border-red-600 text-red-300" : ""}`}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
