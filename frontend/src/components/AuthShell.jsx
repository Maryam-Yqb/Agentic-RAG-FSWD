import React from "react";
import {
  BookmarkIcon,
  BrandIcon,
  ChatIcon,
  HistoryIcon,
  LockIcon,
} from "./Icons.jsx";

const FEATURES = [
  {
    icon: ChatIcon,
    title: "Ask your documents",
    detail: "Query PDFs, slides, Word docs, and notes in plain language.",
  },
  {
    icon: BookmarkIcon,
    title: "Page citations",
    detail: "Jump straight to the exact page, slide, or section.",
  },
  {
    icon: LockIcon,
    title: "Private files",
    detail: "Keep personal uploads private alongside the shared library.",
  },
  {
    icon: HistoryIcon,
    title: "Chat history",
    detail: "Pin key threads and search past conversations anytime.",
  },
];

function RobotDocumentIllustration() {
  return (
    <svg
      viewBox="0 0 260 150"
      className="h-32 w-auto max-w-full drop-shadow-[0_12px_28px_rgba(139,92,246,0.28)]"
      fill="none"
      aria-hidden="true"
    >
      {/* Document stack on the right */}
      <rect x="136" y="24" width="84" height="104" rx="10" fill="#1e1b4b" stroke="#6366f1" strokeWidth="1.5" />
      <rect x="124" y="16" width="84" height="104" rx="10" fill="#17153b" stroke="#8b5cf6" strokeWidth="1.75" />
      <line x1="140" y1="38" x2="192" y2="38" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
      <line x1="140" y1="52" x2="184" y2="52" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="140" y1="66" x2="190" y2="66" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="140" y="80" width="46" height="22" rx="5" fill="#6366f1" fillOpacity="0.28" stroke="#a78bfa" strokeWidth="1.25" />
      <circle cx="151" cy="91" r="3" fill="#c4b5fd" />
      <line x1="158" y1="91" x2="178" y2="91" stroke="#ddd6fe" strokeWidth="2" strokeLinecap="round" />

      {/* Friendly study robot on the left */}
      <line x1="76" y1="22" x2="76" y2="36" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
      <circle cx="76" cy="18" r="5" fill="#c084fc" />
      <rect x="42" y="36" width="68" height="54" rx="14" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="2" />
      <rect x="52" y="48" width="48" height="24" rx="7" fill="#0f0d24" stroke="#6366f1" strokeWidth="1.25" />
      <circle cx="65" cy="60" r="4" fill="#a78bfa" />
      <circle cx="87" cy="60" r="4" fill="#a78bfa" />
      <path d="M68 78c4 3 12 3 16 0" stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" />

      {/* Robot body & arm pointing to the document */}
      <rect x="50" y="95" width="52" height="36" rx="10" fill="#17153b" stroke="#8b5cf6" strokeWidth="1.75" />
      <circle cx="76" cy="113" r="6" fill="#6366f1" fillOpacity="0.4" stroke="#c4b5fd" strokeWidth="1.5" />
      <path d="M102 108c12 0 18-6 26-14" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
      <circle cx="130" cy="92" r="4" fill="#c084fc" />
    </svg>
  );
}

/** Responsive split-screen shell shared by Login and Signup. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen bg-neutral-950 text-neutral-100 lg:grid-cols-2">
      {/* Left: Purple gradient showcase, illustration & 4 features */}
      <section className="relative flex flex-col justify-between overflow-hidden border-b border-purple-900/40 bg-gradient-to-br from-purple-950/90 via-indigo-950/75 to-neutral-950 px-6 py-10 sm:px-12 lg:border-b-0 lg:border-r lg:px-14 lg:py-12">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />

        <div className="relative z-10 mx-auto w-full max-w-lg lg:mx-0 lg:my-auto">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-lg shadow-purple-600/30">
              <BrandIcon size={22} />
            </div>
            <span className="text-xl font-semibold tracking-tight text-white">Study Chat</span>
          </div>

          <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Study smarter with your own documents.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-purple-100/80 sm:text-base">
            Your AI study assistant for searching course files, asking questions, and verifying every answer.
          </p>

          <div className="mt-6">
            <RobotDocumentIllustration />
          </div>

          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title: itemTitle, detail }) => (
              <li
                key={itemTitle}
                className="rounded-xl border border-purple-400/15 bg-neutral-950/40 p-3.5 backdrop-blur-xs"
              >
                <div className="flex items-center gap-2.5 text-purple-300">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-500/20">
                    <Icon size={16} />
                  </span>
                  <span className="text-sm font-semibold text-white">{itemTitle}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-purple-100/70">{detail}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 mt-8 hidden text-xs text-purple-200/50 lg:block">
          Study Chat · Document-grounded Q&amp;A
        </p>
      </section>

      {/* Right: Auth form */}
      <section className="flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900/70 p-6 shadow-2xl shadow-black/40 sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight text-white">{title}</h2>
            <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>
          </div>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-neutral-400">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
