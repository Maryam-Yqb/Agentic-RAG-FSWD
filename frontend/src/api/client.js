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

export async function renameConversation(id, title) {
  const r = await authFetch(`/conversations/${id}`, json("PATCH", { title }));
  if (!r.ok) await parseErrorOrThrow(r, "Failed to rename chat");
  return r.json();
}

export async function pinConversation(id, pinned) {
  const r = await authFetch(`/conversations/${id}`, json("PATCH", { pinned }));
  if (!r.ok) await parseErrorOrThrow(r, "Failed to update chat");
  return r.json();
}

const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

async function read(path, options, fallback) {
  const r = await authFetch(path, options);
  if (!r.ok) await parseErrorOrThrow(r, fallback);
  return r.json();
}

export function listDocuments({ search = "", type = "" } = {}) {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (type) query.set("type", type);
  return read(`/documents?${query}`, {}, "Failed to load documents");
}

export const getDocument = (id) => read(`/documents/${id}`, {}, "Failed to load the document");

export function uploadDocument(file, filename, shared = false) {
  const body = new FormData();
  if (filename) body.append("filename", filename);
  if (shared) body.append("shared", "true");
  body.append("file", file);
  return read("/documents", { method: "POST", body }, "Upload failed");
}

export const renameDocument = (id, filename) =>
  read(`/documents/${id}`, json("PATCH", { filename }), "Failed to rename document");

export const deleteDocument = (id) =>
  read(`/documents/${id}`, { method: "DELETE" }, "Failed to delete document");

export const getProfile = () => read("/auth/me", {}, "Failed to load your profile");
export const changeUsername = (username) =>
  read("/auth/username", json("PATCH", { username }), "Failed to change username");
export const changePassword = (current_password, new_password, confirm_password) =>
  read(
    "/auth/password",
    json("PATCH", { current_password, new_password, confirm_password }),
    "Failed to change password"
  );
export const deleteAccount = (password, confirmation) =>
  read("/auth/account", json("DELETE", { password, confirmation }), "Failed to delete account");
export const exportChats = () => read("/conversations/export", {}, "Failed to export chats");
export const deleteAllChats = () =>
  read("/conversations", { method: "DELETE" }, "Failed to delete all chats");
export const listUsers = () => read("/admin/users", {}, "Failed to load users");
export const setUserRole = (id, role) =>
  read(`/admin/users/${id}/role`, json("PATCH", { role }), "Failed to change the role");
export const listAuditLogs = ({ limit, offset }) =>
  read(`/admin/audit-logs?limit=${limit}&offset=${offset}`, {}, "Failed to load the activity log");

export const setMessageFeedback = (conversationId, messageId, feedback) =>
  read(
    `/conversations/${conversationId}/messages/${messageId}/feedback`,
    json("PATCH", { feedback }),
    "Failed to save feedback"
  );

/**
 * Streams the agentic pipeline via SSE (fetch + ReadableStream, since EventSource
 * doesn't support custom Authorization headers or POST bodies).
 * Calls onEvent(eventName, data) for "status", "token", and "done" events.
 */
export async function streamChat(
  conversationId,
  message,
  onEvent,
  signal,
  documentIds = [],
  editMessageId = undefined,
) {
  const r = await authFetch(`/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      conversation_id: conversationId,
      message,
      document_ids: documentIds?.length ? documentIds : undefined,
      edit_message_id: editMessageId || undefined,
    }),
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