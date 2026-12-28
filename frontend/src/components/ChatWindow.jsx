import React, { useEffect, useRef, useState } from "react";
import MessageBubble from "./MessageBubble.jsx";
import MicButton from "./MicButton.jsx";
import {
  ChatIcon,
  DownloadIcon,
  FilterIcon,
  SendIcon,
  SparklesIcon,
  StopIcon,
} from "./Icons.jsx";
import { button } from "./ui.jsx";
import { useToast } from "../context/ToastContext.jsx";
import * as api from "../api/client.js";

const STARTER_PROMPTS = [
  {
    title: "Summarize the key concepts",
    prompt: "Summarize the key concepts from my documents.",
  },
  {
    title: "Create a 5-question practice quiz",
    prompt: "Create a 5-question practice quiz based on my documents.",
  },
  {
    title: "Explain the main definitions simply",
    prompt: "Explain the main definitions and terms in simple language.",
  },
  {
    title: "List the most important takeaways",
    prompt: "List the most important takeaways and action items.",
  },
];

const STATUS_LABELS = {
  rewriting_query: "Rewriting query...",
  routing: "Routing query...",
  retrieving: "Searching documents...",
  reranking: "Reranking passages...",
  grading: "Checking relevance...",
  improving_query: "Refining search query...",
  generating_grounded: "Answering from your documents...",
  generating: "Generating answer...",
};

function formatCitationLine(c) {
  const unit = c.unit === "slide" ? "slide" : c.unit === "section" ? "section" : "p.";
  const pagePart = c.page ? ` (${unit} ${c.page})` : "";
  return `- [${c.index}] ${c.source}${pagePart}`;
}

export default function ChatWindow({
  conversationId,
  conversationTitle = "Conversation",
  initialQuestion = "",
  initialDocId = null,
  courseId = null,
  onCourseChange,
  isShared = false,
  onInitialQuestionConsumed,
  onConversationCreated,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState(null);
  const [streaming, setStreaming] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [shared, setShared] = useState(isShared);
  useEffect(() => setShared(isShared), [isShared, conversationId]);
  const [tutor, setTutor] = useState(() => localStorage.getItem("tutorMode") === "on");

  const toggleTutor = () => {
    localStorage.setItem("tutorMode", tutor ? "off" : "on");
    setTutor(!tutor);
  };
  const [selectedDocIds, setSelectedDocIds] = useState(() =>
    initialDocId ? [initialDocId] : []
  );
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const bottomRef = useRef(null);
  const abortRef = useRef(null);
  const sentInitialRef = useRef("");
  const sourcesRef = useRef(null);
  const toast = useToast();

  // Load accessible documents for scoping
  useEffect(() => {
    api
      .listDocuments()
      .then((docs) => setDocuments(Array.isArray(docs) ? docs : []))
      .catch(() => setDocuments([]));
  }, []);

  useEffect(() => {
    api.listCourses().then(setCourses).catch(() => setCourses([]));
  }, []);

  const share = async () => {
    try {
      const { share_token } = await api.shareChat(conversationId);
      const link = `${window.location.origin}/shared/${share_token}`;
      try {
        await navigator.clipboard.writeText(link);
        toast("Link copied. Anyone signed in can read this chat.");
      } catch {
        window.prompt("Copy this link", link);
      }
      setShared(true);
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const stopSharing = async () => {
    try {
      await api.unshareChat(conversationId);
      setShared(false);
      toast("The link no longer works");
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const changeCourse = async (value) => {
    try {
      await onCourseChange(value ? Number(value) : null);
    } catch (e) {
      toast(e.message, "error");
    }
  };

  // Pre-select document from ?doc=<id> URL param
  useEffect(() => {
    if (initialDocId) {
      setSelectedDocIds((prev) => (prev.includes(initialDocId) ? prev : [initialDocId]));
    }
  }, [initialDocId]);

  // Close sources dropdown on outside click
  useEffect(() => {
    if (!sourcesOpen) return;
    const onPointerDown = (e) => {
      if (sourcesRef.current && !sourcesRef.current.contains(e.target)) {
        setSourcesOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [sourcesOpen]);

  const toggleDocId = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const sendMessage = async (rawText, { skipUserBubble = false, editMessageId = undefined } = {}) => {
    const userText = rawText.trim();
    if (!userText || streaming) return;

    if (!skipUserBubble) {
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: userText }]);
    }
    setSuggestions([]);
    setStreaming(true);
    setStatus("Thinking...");

    let assistantText = "";
    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "", citations: null, feedback: null },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.streamChat(
        conversationId,
        userText,
        (event, data) => {
          if (event === "status") {
            setStatus(STATUS_LABELS[data.step] || data.step);
          } else if (event === "token") {
            assistantText += data.text;
            setMessages((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = { ...copy[copy.length - 1], content: assistantText };
              return copy;
            });
          } else if (event === "done") {
            setMessages((prev) => {
              const copy = [...prev];
              const lastIdx = copy.length - 1;
              if (data.user_message_id && lastIdx >= 1 && copy[lastIdx - 1].role === "user" && !copy[lastIdx - 1].id) {
                copy[lastIdx - 1] = { ...copy[lastIdx - 1], id: data.user_message_id };
              }
              const last = copy[lastIdx];
              copy[lastIdx] = {
                ...last,
                id: data.message_id ?? data.id ?? last.id,
                content: data.content ?? last.content,
                citations: data.citations,
              };
              return copy;
            });
            if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
              setSuggestions(data.suggestions);
            }
            if (!conversationId && data.conversation_id) {
              onConversationCreated(data.conversation_id);
            }
          }
        },
        controller.signal,
        selectedDocIds,
        editMessageId,
        conversationId ? undefined : courseId,
        tutor
      );
    } catch (e) {
      if (e.name === "AbortError") {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && !last.content) {
            return prev.slice(0, -1);
          }
          return prev;
        });
      } else {
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            content: `⚠️ ${e.message || "Something went wrong."}`,
          };
          return copy;
        });
      }
    } finally {
      setStreaming(false);
      setStatus(null);
    }
  };

  const handleBookmark = async (index, message) => {
    let question = "";
    for (let j = index - 1; j >= 0; j -= 1) {
      if (messages[j].role === "user") {
        question = messages[j].content;
        break;
      }
    }
    try {
      await api.createBookmark({
        message_id: message.id || undefined,
        question: question || "Saved answer",
        answer: message.content,
        citations: message.citations ? JSON.stringify(message.citations) : undefined,
      });
      toast("Answer bookmarked");
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const handleFeedback = async (messageId, nextFeedback) => {
    if (!conversationId || !messageId) return;
    const previous = messages.find((m) => m.id === messageId)?.feedback ?? null;
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback: nextFeedback } : m))
    );
    try {
      await api.setMessageFeedback(conversationId, messageId, nextFeedback);
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, feedback: previous } : m))
      );
      toast(e.message || "Failed to save feedback", "error");
    }
  };

  const handleRegenerate = () => {
    if (streaming || messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role !== "assistant") return;

    const precedingUser = [...messages].reverse().find((m) => m.role === "user");
    if (!precedingUser) return;

    setMessages((prev) => prev.slice(0, -1));
    sendMessage(precedingUser.content, { skipUserBubble: true });
  };

  const handleEditPrompt = (messageId, newText) => {
    if (streaming || !messageId) return;
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    setMessages((prev) =>
      prev.slice(0, idx + 1).map((m, i) => (i === idx ? { ...m, content: newText } : m))
    );
    sendMessage(newText, { skipUserBubble: true, editMessageId: messageId });
  };

  const exportMarkdown = () => {
    if (messages.length === 0) return;
    const title = conversationTitle || "Conversation";
    const lines = [`# ${title}`, ""];
    for (const m of messages) {
      const speaker = m.role === "user" ? "User" : "Assistant";
      lines.push(`**${speaker}:**`, "", m.content || "", "");
      if (m.role === "assistant" && Array.isArray(m.citations) && m.citations.length > 0) {
        lines.push("**Sources:**", ...m.citations.map(formatCitationLine), "");
      }
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = title.replace(/[\\/:*?"<>|]+/g, "_").trim() || "conversation";
    a.href = url;
    a.download = `${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    // Switching chats (including "New Chat") always cancels any in-flight
    // request and resets the UI — a stuck/slow previous request should
    // never leave the input locked or a stale status showing.
    abortRef.current?.abort();
    setStreaming(false);
    setStatus(null);
    setSuggestions([]);

    if (conversationId) {
      api
        .getMessages(conversationId)
        .then((msgs) =>
          setMessages(
            msgs.map((m) => ({
              ...m,
              citations: m.citations ? JSON.parse(m.citations) : null,
            }))
          )
        )
        .catch((e) => setMessages([{ role: "assistant", content: `⚠️ ${e.message}` }]));
    } else {
      setMessages([]);
    }
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId && initialQuestion && sentInitialRef.current !== initialQuestion) {
      sentInitialRef.current = initialQuestion;
      onInitialQuestionConsumed?.();
      sendMessage(initialQuestion);
    }
  }, [conversationId, initialQuestion]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming, suggestions]);

  // Index of the latest assistant message for showing Regenerate & follow-up chips
  let latestAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") {
      latestAssistantIdx = i;
      break;
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-neutral-950">
      {/* Compact chat toolbar: Sources filter + Export .md */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 bg-neutral-900/50 px-4 py-2">
        <div className="relative" ref={sourcesRef}>
          <button
            type="button"
            onClick={() => setSourcesOpen((v) => !v)}
            aria-expanded={sourcesOpen}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selectedDocIds.length > 0
                ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25"
                : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-indigo-500/50 hover:text-white"
            }`}
          >
            <FilterIcon size={13} />
            <span>
              {selectedDocIds.length === 0
                ? "All sources"
                : `${selectedDocIds.length} selected`}
            </span>
          </button>

          {sourcesOpen && (
            <div className="absolute left-0 z-30 mt-2 w-72 rounded-xl border border-neutral-800 bg-neutral-900 p-2 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between px-2 py-1">
                <span className="text-xs font-semibold text-neutral-200">
                  Scope to documents
                </span>
                {selectedDocIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds([])}
                    className="text-xs text-indigo-400 hover:text-indigo-300"
                  >
                    Clear
                  </button>
                )}
              </div>
              {documents.length === 0 ? (
                <p className="px-2 py-3 text-xs text-neutral-500">
                  No documents available.
                </p>
              ) : (
                <ul className="max-h-60 space-y-0.5 overflow-y-auto">
                  {documents.map((doc) => {
                    const checked = selectedDocIds.includes(doc.id);
                    return (
                      <li key={doc.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-neutral-800/70">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDocId(doc.id)}
                            className="h-3.5 w-3.5 rounded border-neutral-700 bg-neutral-950 text-indigo-500 focus:ring-indigo-500/40"
                          />
                          <span className="min-w-0 flex-1 truncate">{doc.filename}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleTutor}
          aria-pressed={tutor}
          title="Tutor mode gives hints and asks you questions before the full answer"
          className={`${courses.length ? "" : "mr-auto "}rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            tutor
              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
              : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white"
          }`}
        >
          Tutor mode {tutor ? "on" : "off"}
        </button>

        {courses.length > 0 && (
          <select
            value={courseId ?? ""}
            onChange={(e) => changeCourse(e.target.value)}
            disabled={streaming}
            aria-label="Course for this chat"
            title="Answers come only from this course's documents"
            className="mr-auto max-w-[12rem] rounded-full border border-neutral-800 bg-neutral-900 px-3 py-1 text-xs font-medium text-neutral-300 outline-none focus:border-indigo-500"
          >
            <option value="">No course</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        {conversationId && messages.length > 0 && (
          <span className="inline-flex gap-1.5">
            <button type="button" onClick={share} className="rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs font-medium text-neutral-300 hover:border-indigo-500/50 hover:text-white">
              {shared ? "Copy link" : "Share"}
            </button>
            {shared && (
              <button type="button" onClick={stopSharing} className="rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs font-medium text-neutral-300 hover:border-red-500/50 hover:text-white">
                Stop sharing
              </button>
            )}
          </span>
        )}

        {messages.length > 0 && (
          <button
            type="button"
            onClick={exportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs font-medium text-neutral-300 transition-colors hover:border-indigo-500/50 hover:text-white"
            title="Export conversation to Markdown"
          >
            <DownloadIcon size={14} />
            <span>Export .md</span>
          </button>
        )}
      </div>

      {/* Scrollable messages area */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="w-full max-w-xl text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400 ring-1 ring-inset ring-indigo-500/20">
                <ChatIcon size={26} />
              </div>
              <h2 className="text-xl font-semibold text-neutral-100">
                Ask me anything
              </h2>
              <p className="mt-2 text-sm text-neutral-400">
                Answers come from your uploaded documents, with the exact file and page they came from.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => sendMessage(item.prompt)}
                    className="group rounded-xl border border-neutral-800 bg-neutral-900/70 p-3.5 transition-colors hover:border-indigo-500/60 hover:bg-neutral-900"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium text-neutral-200 group-hover:text-indigo-300">
                      <SparklesIcon size={15} className="shrink-0 text-indigo-400" />
                      <span>{item.title}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <React.Fragment key={m.id || i}>
            <MessageBubble
              id={m.id}
              role={m.role}
              content={m.content}
              citations={m.citations}
              feedback={m.feedback ?? null}
              onFeedback={handleFeedback}
              onBookmark={m.role === "assistant" && m.content && !streaming ? () => handleBookmark(i, m) : undefined}
              isLatest={i === latestAssistantIdx && !streaming}
              onRegenerate={i === latestAssistantIdx && !streaming ? handleRegenerate : undefined}
              onEditPrompt={handleEditPrompt}
              disabled={streaming}
            />
            {i === latestAssistantIdx && !streaming && suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 pl-1">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/20 hover:text-indigo-200"
                  >
                    <SparklesIcon size={12} />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            )}
          </React.Fragment>
        ))}

        {status && (
          <div className="flex items-center gap-2.5 pl-2">
            <div className="flex gap-1">
              <span
                className="h-2 w-2 animate-bounce rounded-full bg-indigo-500"
                style={{ animationDelay: "0ms" }}
              />
              <span
                className="h-2 w-2 animate-bounce rounded-full bg-indigo-500"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="h-2 w-2 animate-bounce rounded-full bg-indigo-500"
                style={{ animationDelay: "300ms" }}
              />
            </div>
            <p className="text-xs italic text-neutral-400">{status}</p>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Fixed bottom input bar */}
      <div className="shrink-0 border-t border-neutral-800 bg-neutral-900/90 p-3 sm:p-4">
        <div className="mx-auto flex max-w-4xl gap-2.5">
          <input
            aria-label="Your question"
            className="min-w-0 flex-1 rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50"
            placeholder="Ask a question..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage(input)}
            disabled={streaming}
          />
          <MicButton disabled={streaming} onText={(text) => setInput((prev) => (prev ? `${prev} ${text}` : text))} />
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2 text-sm font-medium text-red-200 transition-colors hover:bg-red-900/60 hover:text-white sm:px-5"
            >
              <StopIcon size={15} />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => sendMessage(input)}
              disabled={!input.trim()}
              className={`${button} shrink-0 px-4 sm:px-5`}
            >
              <SendIcon size={16} />
              <span>Send</span>
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[11px] text-neutral-500">
          Press Enter to send
        </p>
      </div>
    </div>
  );
}
