import React, { useState } from "react";

export const button =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2 text-sm font-medium text-neutral-200 transition-colors hover:border-indigo-500/60 hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-40";

export const field =
  "w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40";

export const card = "rounded-xl border border-neutral-800/90 bg-neutral-900/70 p-5";

/** Scrollable page body with a title, optional subtitle, and optional actions. */
export function Page({ title, subtitle, actions, children }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-800/80 pb-5">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-neutral-100">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Reusable metric card with an icon, label, and value. */
export function StatCard({ icon, label, value, hint }) {
  return (
    <div className={`${card} flex items-center gap-4`}>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400 ring-1 ring-inset ring-indigo-500/20">
        {icon}
      </div>
      <div className="min-w-0">
        <dt className="text-sm text-neutral-400">{label}</dt>
        <dd className="text-2xl font-semibold tracking-tight text-neutral-100">{value}</dd>
        {hint && <p className="text-xs text-neutral-500">{hint}</p>}
      </div>
    </div>
  );
}

/** Friendly empty state with icon, title, description, and optional action. */
export function EmptyState({ icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-800 bg-neutral-900/40 px-6 py-10 text-center">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-400">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-medium text-neutral-200">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs text-neutral-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }) {
  const tones = {
    neutral: "border-neutral-700 bg-neutral-800 text-neutral-300",
    indigo: "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
    emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    red: "border-red-500/30 bg-red-500/10 text-red-300",
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${tones[tone] || tones.neutral}`}>
      {children}
    </span>
  );
}

export const Loading = () => (
  <div role="status" className="flex items-center gap-2.5 py-4 text-sm text-neutral-400">
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-700 border-t-indigo-500" />
    <span>Loading…</span>
  </div>
);

export function ErrorMessage({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-800/70 bg-red-950/60 px-4 py-3 text-sm text-red-200">
      <span>{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="font-medium text-red-100 underline underline-offset-2 hover:text-white">
          Try again
        </button>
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
      className={`${secondaryButton} ${armed ? "border-red-500/70 bg-red-950/50 text-red-300 hover:border-red-500" : ""}`}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
