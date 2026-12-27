import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import Citations from "./Citations.jsx";

export default function MessageBubble({ role, content, citations }) {
  const [copied, setCopied] = useState(false);
  const isUser = role === "user";

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-2xl rounded-xl px-4 py-3 text-sm ${
          isUser
            ? "bg-indigo-600 text-white shadow-sm"
            : "border border-neutral-800 bg-neutral-900 text-neutral-100"
        }`}
      >
        <div className="prose prose-invert prose-sm max-w-none">
          <ReactMarkdown>{content}</ReactMarkdown>
        </div>
        {!isUser && content && !content.startsWith("⚠️") && (
          <button
            onClick={copyToClipboard}
            className="mt-2 text-xs text-neutral-400 transition-colors hover:text-indigo-300"
            title="Copy response"
          >
            {copied ? "✓ Copied!" : "Copy"}
          </button>
        )}
        <Citations citations={citations} />
      </div>
    </div>
  );
}
