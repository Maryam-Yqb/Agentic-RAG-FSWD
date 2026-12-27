import React, { useEffect, useRef, useState } from "react";
import MessageBubble from "./MessageBubble.jsx";
import { ChatIcon, SendIcon } from "./Icons.jsx";
import { button } from "./ui.jsx";
import * as api from "../api/client.js";

export default function ChatWindow({
  conversationId,
  initialQuestion = "",
  onInitialQuestionConsumed,
  onConversationCreated,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState(null);
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef(null);
  const abortRef = useRef(null);
  const sentInitialRef = useRef("");

  const sendMessage = async (rawText) => {
    const userText = rawText.trim();
    if (!userText || streaming) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userText }]);
    setStreaming(true);
    setStatus("Thinking...");

    let assistantText = "";
    setMessages((prev) => [...prev, { role: "assistant", content: "", citations: null }]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.streamChat(conversationId, userText, (event, data) => {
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
            copy[copy.length - 1] = { ...copy[copy.length - 1], citations: data.citations };
            return copy;
          });
          if (!conversationId && data.conversation_id) {
            onConversationCreated(data.conversation_id);
          }
        }
      }, controller.signal);
    } catch (e) {
      if (e.name !== "AbortError") {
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

  useEffect(() => {
    // Switching chats (including "New Chat") always cancels any in-flight
    // request and resets the UI — a stuck/slow previous request should
    // never leave the input locked or a stale status showing.
    abortRef.current?.abort();
    setStreaming(false);
    setStatus(null);

    if (conversationId) {
      api.getMessages(conversationId)
        .then((msgs) =>
          setMessages(msgs.map((m) => ({ ...m, citations: m.citations ? JSON.parse(m.citations) : null })))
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
  }, [messages, streaming]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-neutral-950">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400 ring-1 ring-inset ring-indigo-500/20">
                <ChatIcon size={26} />
              </div>
              <h2 className="text-xl font-semibold text-neutral-100">
                Ask me anything
              </h2>
              <p className="mt-2 text-sm text-neutral-400">
                Answers come from your uploaded documents, with the exact file and page they came from.
              </p>
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble key={i} role={m.role} content={m.content} citations={m.citations} />
        ))}
        {status && (
          <div className="flex items-center gap-2.5 pl-2">
            <div className="flex gap-1">
              <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" style={{ animationDelay: "0ms" }} />
              <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" style={{ animationDelay: "150ms" }} />
              <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" style={{ animationDelay: "300ms" }} />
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
          <button
            onClick={() => sendMessage(input)}
            disabled={streaming || !input.trim()}
            className={`${button} shrink-0 px-4 sm:px-5`}
          >
            <SendIcon size={16} />
            <span>{streaming ? "Sending..." : "Send"}</span>
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-neutral-500">
          Press Enter to send
        </p>
      </div>
    </div>
  );
}

const STATUS_LABELS = {
  rewriting_query: "Rewriting query...",
  generating: "Generating answer...",
  generating_grounded: "Answering from your documents...",
};
