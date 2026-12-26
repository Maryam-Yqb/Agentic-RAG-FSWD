import React, { useEffect, useRef, useState } from "react";
import MessageBubble from "./MessageBubble.jsx";
import * as api from "../api/client.js";

export default function ChatWindow({ conversationId, onConversationCreated }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState(null);
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef(null);
  const abortRef = useRef(null);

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
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const send = async () => {
    if (!input.trim() || streaming) return;
    const userText = input;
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
          copy[copy.length - 1] = { ...copy[copy.length - 1], content: `⚠️ ${e.message || "Something went wrong."}` };
          return copy;
        });
      }
    } finally {
      setStreaming(false);
      setStatus(null);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-6">
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-md">
              <div className="mb-4 text-5xl">💬</div>
              <h2 className="text-xl font-semibold text-neutral-200 mb-2">
                Ask me anything
              </h2>
              <p className="text-neutral-500">
                Answers come from your uploaded documents, with the file and page they came from
              </p>
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble key={i} role={m.role} content={m.content} citations={m.citations} />
        ))}
        {status && (
          <div className="flex items-center gap-2 pl-2">
            <div className="flex gap-1">
              <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
              <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
              <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
            </div>
            <p className="text-xs italic text-neutral-500">{status}</p>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-neutral-800 p-4 bg-neutral-900">
        <div className="flex gap-3">
          <input
            aria-label="Your question"
            className="min-w-0 flex-1 rounded-lg bg-neutral-800 border border-neutral-700 px-4 py-3 outline-none focus:border-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            placeholder="Ask a question..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            disabled={streaming}
          />
          <button
            onClick={send}
            disabled={streaming || !input.trim()}
            className="rounded-lg bg-indigo-600 px-6 font-medium hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {streaming ? "..." : "Send"}
          </button>
        </div>
        <p className="text-xs text-neutral-600 mt-2 text-center">
          Press Enter to send • Shift+Enter for new line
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