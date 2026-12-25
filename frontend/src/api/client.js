const BASE = "/api";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** fetch with the token; an expired or invalid one sends the user back to login. */
async function authFetch(path, options = {}) {
  const r = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...options.headers, ...authHeaders() },
  });
  if (r.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    window.location.assign("/login");
  }
  return r;
}

async function parseErrorOrThrow(r, fallback) {
  let detail = fallback;
  try {
    const data = await r.json();
    detail = data.detail || fallback;
  } catch {
    // empty/non-JSON body — almost always means the backend isn't running
    detail = "Can't reach the server. Is the backend running?";
  }
  throw new Error(detail);
}

export async function signup(username, password) {
  const r = await fetch(`${BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) await parseErrorOrThrow(r, "Signup failed");
  return r.json();
}

export async function login(username, password) {
  const r = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) await parseErrorOrThrow(r, "Login failed");
  return r.json();
}

export async function listConversations() {
  const r = await authFetch(`/conversations/`);
  if (!r.ok) throw new Error("Failed to load conversations");
  return r.json();
}

export async function createConversation() {
  const r = await authFetch(`/conversations/`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to create conversation");
  return r.json();
}

export async function getMessages(conversationId) {
  const r = await authFetch(`/conversations/${conversationId}/messages`);
  if (!r.ok) throw new Error("Failed to load messages");
  return r.json();
}

export async function deleteConversation(conversationId) {
  const r = await authFetch(`/conversations/${conversationId}`, { method: "DELETE" });
  if (!r.ok) throw new Error("Failed to delete conversation");
  return r.json();
}

export async function listDocuments() {
  const r = await authFetch("/documents");
  if (!r.ok) await parseErrorOrThrow(r, "Failed to load documents");
  return r.json();
}

export async function uploadDocument(file) {
  const body = new FormData();
  body.append("file", file);
  const r = await authFetch("/documents", { method: "POST", body });
  if (!r.ok) await parseErrorOrThrow(r, "Upload failed");
  return r.json();
}

export async function deleteDocument(id) {
  const r = await authFetch(`/documents/${id}`, { method: "DELETE" });
  if (!r.ok) await parseErrorOrThrow(r, "Failed to delete document");
  return r.json();
}

/**
 * Streams the agentic pipeline via SSE (fetch + ReadableStream, since EventSource
 * doesn't support custom Authorization headers or POST bodies).
 * Calls onEvent(eventName, data) for "status", "token", and "done" events.
 */
export async function streamChat(conversationId, message, onEvent, signal) {
  const r = await authFetch(`/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation_id: conversationId, message }),
    signal,
  });
  if (!r.ok || !r.body) throw new Error("Chat stream failed");

  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split("\n\n");
    buffer = events.pop();

    for (const raw of events) {
      const lines = raw.split("\n");
      const eventLine = lines.find((l) => l.startsWith("event: "));
      const dataLine = lines.find((l) => l.startsWith("data: "));
      if (!eventLine || !dataLine) continue;
      const eventName = eventLine.replace("event: ", "").trim();
      const data = JSON.parse(dataLine.replace("data: ", ""));
      onEvent(eventName, data);
    }
  }
}