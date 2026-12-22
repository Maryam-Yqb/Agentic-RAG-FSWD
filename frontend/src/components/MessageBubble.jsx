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
        className={`max-w-2xl rounded-lg px-4 py-3 ${
          isUser ? "bg-indigo-600 text-white" : "bg-neutral-800 text-neutral-100 border border-neutral-700"
        }`}
      >
        <div className="prose prose-invert prose-sm max-w-none">
          <ReactMarkdown>{content}</ReactMarkdown>
        </div>
        {!isUser && content && !content.startsWith("⚠️") && (
          <button
            onClick={copyToClipboard}
            className="mt-2 text-xs text-neutral-400 hover:text-neutral-200 transition-colors"
            title="Copy response"
          >
            {copied ? "✓ Copied!" : "📋 Copy"}
          </button>
        )}
        <Citations citations={citations} />
      </div>
    </div>
  );
}
