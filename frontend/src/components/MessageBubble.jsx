import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import Citations from "./Citations.jsx";
import useSpeech, { canSpeak } from "../hooks/useSpeech.js";
import {
  BookmarkIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  RefreshIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "./Icons.jsx";
import { button, secondaryButton } from "./ui.jsx";

/** Convert `[Source N]` / `【Source N】` references into markdown links targeting `#citation-N`. */
function linkInlineCitations(text) {
  if (!text) return "";
  return text.replace(/(?:\[|【)\s*Source\s*([^\]】]+)(?:\]|】)/gi, (full, inside) => {
    const nums = inside.match(/\d+/g);
    if (!nums) return full;
    return nums.map((n) => `[${n}](#citation-${n})`).join(" ");
  });
}

const LANG_EXT = {
  javascript: "js",
  js: "js",
  typescript: "ts",
  ts: "ts",
  jsx: "jsx",
  tsx: "tsx",
  python: "py",
  py: "py",
  bash: "sh",
  sh: "sh",
  shell: "sh",
  json: "json",
  html: "html",
  css: "css",
  sql: "sql",
  markdown: "md",
  md: "md",
  yaml: "yml",
  yml: "yml",
};

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadCode = () => {
    const ext = LANG_EXT[language?.toLowerCase()] || "txt";
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `snippet.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
      <div className="flex items-center justify-between border-b border-neutral-800/80 bg-neutral-900/90 px-3.5 py-2">
        <span className="text-xs font-medium text-neutral-400">
          {language || "code"}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={downloadCode}
            title="Download code"
            aria-label="Download code"
            className="rounded-md p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
          >
            <DownloadIcon size={14} />
          </button>
          <button
            type="button"
            onClick={copyCode}
            title={copied ? "Copied" : "Copy code"}
            aria-label="Copy code"
            className="rounded-md p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
          >
            {copied ? <CheckIcon size={14} className="text-emerald-400" /> : <CopyIcon size={14} />}
          </button>
        </div>
      </div>
      <pre className="m-0 overflow-x-auto bg-neutral-950 p-3.5 text-xs leading-relaxed text-neutral-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function MessageBubble({
  id,
  role,
  content,
  citations,
  feedback = null,
  onFeedback,
  onBookmark,
  isLatest = false,
  onRegenerate,
  onEditPrompt,
  disabled = false,
}) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [selectedCitation, setSelectedCitation] = useState(null);
  const isUser = role === "user";
  const { speaking, speak, stop } = useSpeech();

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const submitEdit = (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !id || !onEditPrompt) return;
    setEditing(false);
    onEditPrompt(id, trimmed);
  };

  const renderedContent = useMemo(
    () => (isUser ? content : linkInlineCitations(content)),
    [content, isUser]
  );

  const markdownComponents = useMemo(
    () => ({
      a({ href, children, ...props }) {
        if (href && href.startsWith("#citation-")) {
          const idx = Number(href.replace("#citation-", ""));
          const match = citations?.find((c) => Number(c.index) === idx);
          return (
            <button
              type="button"
              onClick={() => match && setSelectedCitation(match)}
              disabled={!match}
              title={match ? `View source: ${match.source}` : `Source ${idx}`}
              className={`mx-0.5 inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset transition-colors align-baseline ${
                match
                  ? "cursor-pointer bg-indigo-500/15 text-indigo-300 ring-indigo-500/30 hover:bg-indigo-500/25 hover:text-indigo-200"
                  : "cursor-default bg-neutral-800 text-neutral-400 ring-neutral-700"
              }`}
            >
              [{idx}]
            </button>
          );
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
            {children}
          </a>
        );
      },
      pre({ children }) {
        const child = React.Children.toArray(children)[0];
        if (React.isValidElement(child)) {
          const className = child.props?.className || "";
          const match = /language-([^\s]+)/.exec(className);
          const rawCode = String(child.props?.children || "").replace(/\n$/, "");
          return <CodeBlock language={match?.[1] || ""} code={rawCode} />;
        }
        return <pre>{children}</pre>;
      },
    }),
    [citations]
  );

  const showAiActions = !isUser && content && !content.startsWith("⚠️");

  if (isUser && editing) {
    return (
      <div className="flex justify-end">
        <form
          onSubmit={submitEdit}
          className="w-full max-w-2xl rounded-xl border border-indigo-500/50 bg-neutral-900 p-3 shadow-sm"
        >
          <textarea
            autoFocus
            rows={3}
            aria-label="Edit prompt"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setDraft(content);
              }
            }}
            className="w-full resize-y rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
          />
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setDraft(content);
              }}
              className={secondaryButton}
            >
              Cancel
            </button>
            <button type="submit" disabled={!draft.trim() || disabled} className={button}>
              Send
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-2xl rounded-xl px-4 py-3 text-sm ${
          isUser
            ? "bg-indigo-600 text-white shadow-sm"
            : "border border-neutral-800 bg-neutral-900 text-neutral-100"
        }`}
      >
        <div className="prose prose-invert prose-sm max-w-none">
          <ReactMarkdown components={isUser ? undefined : markdownComponents}>
            {renderedContent}
          </ReactMarkdown>
        </div>

        {showAiActions && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={copyToClipboard}
              className="inline-flex items-center rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-indigo-300"
              title="Copy"
              aria-label="Copy"
            >
              {copied ? <CheckIcon size={15} className="text-emerald-400" /> : <CopyIcon size={15} />}
            </button>

            {id && onFeedback && (
              <>
                <button
                  type="button"
                  onClick={() => onFeedback(id, feedback === "up" ? null : "up")}
                  aria-label="Helpful response"
                  aria-pressed={feedback === "up"}
                  title="Helpful"
                  className={`inline-flex items-center rounded-md border px-1.5 py-1 text-xs transition-colors ${
                    feedback === "up"
                      ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-300"
                      : "border-transparent text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
                  }`}
                >
                  <ThumbsUpIcon size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onFeedback(id, feedback === "down" ? null : "down")}
                  aria-label="Unhelpful response"
                  aria-pressed={feedback === "down"}
                  title="Not helpful"
                  className={`inline-flex items-center rounded-md border px-1.5 py-1 text-xs transition-colors ${
                    feedback === "down"
                      ? "border-red-500/50 bg-red-500/15 text-red-300"
                      : "border-transparent text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
                  }`}
                >
                  <ThumbsDownIcon size={14} />
                </button>
              </>
            )}

            {isLatest && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Regenerate response"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-indigo-300"
              >
                <RefreshIcon size={13} />
                <span>Regenerate</span>
              </button>
            )}

            {canSpeak && (
              <button
                type="button"
                onClick={() => (speaking ? stop() : speak(content))}
                aria-pressed={speaking}
                className="rounded-md px-2 py-1 text-xs text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-indigo-300"
              >
                {speaking ? "Stop reading" : "Read aloud"}
              </button>
            )}

            {onBookmark && (
              <button
                type="button"
                onClick={onBookmark}
                title="Bookmark answer"
                aria-label="Bookmark answer"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-indigo-300"
              >
                <BookmarkIcon size={13} />
                <span>Bookmark</span>
              </button>
            )}
          </div>
        )}

        <Citations
          citations={citations}
          selectedCitation={selectedCitation}
          onSelectCitation={setSelectedCitation}
        />
      </div>

      {isUser && (
        <div className="mt-1 flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
          <button
            type="button"
            onClick={copyToClipboard}
            title="Copy prompt"
            aria-label="Copy prompt"
            className="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-neutral-100"
          >
            {copied ? <CheckIcon size={14} className="text-emerald-400" /> : <CopyIcon size={14} />}
          </button>
          {id && onEditPrompt && !disabled && (
            <button
              type="button"
              onClick={() => {
                setDraft(content);
                setEditing(true);
              }}
              title="Edit prompt"
              aria-label="Edit prompt"
              className="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-neutral-100"
            >
              <EditIcon size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
