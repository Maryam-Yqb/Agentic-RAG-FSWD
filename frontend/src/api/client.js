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

/** For the sign-in screens, where a 401 must not redirect. */
async function publicPost(path, body, fallback) {
  const r = await fetch(`${BASE}${path}`, json("POST", body));
  if (!r.ok) await parseErrorOrThrow(r, fallback);
  return r.json();
}
export const getAuthOptions = async () => {
  const r = await fetch(`${BASE}/auth/options`);
  return r.ok ? r.json() : { email: false, google_client_id: null };
};
export const googleLogin = (credential) => publicPost("/auth/google", { credential }, "Google sign-in failed");
export const forgotPassword = (email) => publicPost("/auth/password/forgot", { email }, "Could not send the link");
export const resetPassword = (token, password) =>
  publicPost("/auth/password/reset", { token, password }, "Could not reset the password");
export const verifyEmail = (token) => publicPost("/auth/email/verify", { token }, "Could not confirm the email");
export const setEmail = (email, password) => read("/auth/email", json("PUT", { email, password }), "Failed to save the email");

export const getMindMap = (id) => read(`/study/documents/${id}/mindmap`, { method: "POST" }, "Failed to create the mind map");
export const getAudioOverview = (id) =>
  read(`/study/documents/${id}/audio`, { method: "POST" }, "Failed to create the overview");
export const getAnalytics = (days) => read(`/admin/analytics?days=${days}`, {}, "Failed to load analytics");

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

function fileForm(file, filename, shared, language) {
  const body = new FormData();
  if (filename) body.append("filename", filename);
  if (shared) body.append("shared", "true");
  if (language && language !== "eng") body.append("language", language);
  body.append("file", file);
  return body;
}

export const uploadDocument = (file, filename, shared = false, language) =>
  read("/documents", { method: "POST", body: fileForm(file, filename, shared, language) }, "Upload failed");
export const queueUpload = (file, shared = false, language) =>
  read("/documents/jobs", { method: "POST", body: fileForm(file, "", shared, language) }, "Upload failed");
export const listUploadJobs = () => read("/documents/jobs", {}, "Failed to load uploads");
export const importUrl = (url) => read("/documents/import/url", json("POST", { url }), "Import failed");
export const importText = (title, text) =>
  read("/documents/import/text", json("POST", { title, text }), "Import failed");
export async function getDocumentFile(id) {
  const r = await authFetch(`/documents/${id}/file`);
  if (!r.ok) await parseErrorOrThrow(r, "Could not load the file");
  return r.blob();
}
export const listNotes = (documentId) => read(`/notes?document_id=${documentId}`, {}, "Failed to load notes");
export const createNote = (note) => read("/notes", json("POST", note), "Failed to save the note");
export const deleteNote = (id) => read(`/notes/${id}`, { method: "DELETE" }, "Failed to delete the note");

export const renameDocument = (id, filename) =>
  read(`/documents/${id}`, json("PATCH", { filename }), "Failed to rename document");

export const deleteDocument = (id) =>
  read(`/documents/${id}`, { method: "DELETE" }, "Failed to delete document");

const zone = () => encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
export const getProgress = () => read(`/progress?tz=${zone()}`, {}, "Failed to load your progress");
export const getNotifications = () => read(`/notifications?tz=${zone()}`, {}, "Failed to load notifications");
export const listExams = () => read("/planner/exams", {}, "Failed to load exams");
export const getExam = (id) => read(`/planner/exams/${id}`, {}, "Failed to load the plan");
export const createExam = (exam) =>
  read("/planner/exams", json("POST", { ...exam, tz: decodeURIComponent(zone()) }), "Failed to add the exam");
export const replanExam = (id) =>
  read(`/planner/exams/${id}/replan`, json("POST", { tz: decodeURIComponent(zone()) }), "Failed to re-plan");
export const deleteExam = (id) => read(`/planner/exams/${id}`, { method: "DELETE" }, "Failed to delete the exam");
export const setTaskDone = (id, done) =>
  read(`/planner/tasks/${id}`, json("PATCH", { done }), "Failed to save the task");

export const listClassrooms = () => read("/classrooms", {}, "Failed to load classrooms");
export const getClassroom = (id) => read(`/classrooms/${id}`, {}, "Failed to load the classroom");
export const createClassroom = (name) => read("/classrooms", json("POST", { name }), "Failed to create the classroom");
export const joinClassroom = (code) => read("/classrooms/join", json("POST", { code }), "Failed to join");
export const deleteClassroom = (id) => read(`/classrooms/${id}`, { method: "DELETE" }, "Failed to delete the classroom");
export const removeMember = (id, userId) =>
  read(`/classrooms/${id}/members/${userId}`, { method: "DELETE" }, "Failed to remove");
export const setClassroomDocuments = (id, document_ids) =>
  read(`/classrooms/${id}/documents`, json("PUT", { document_ids }), "Failed to save the material");
export const createAssignment = (id, assignment) =>
  read(`/classrooms/${id}/assignments`, json("POST", assignment), "Failed to set the assignment");
export const getAssignment = (id) => read(`/assignments/${id}`, {}, "Failed to load the assignment");
export const submitAssignment = (id, answers) =>
  read(`/assignments/${id}/submit`, json("POST", { answers }), "Failed to submit");
export const shareChat = (id) => read(`/conversations/${id}/share`, { method: "POST" }, "Failed to share the chat");
export const unshareChat = (id) => read(`/conversations/${id}/share`, { method: "DELETE" }, "Failed to stop sharing");
export const getSharedChat = (token) =>
  read(`/conversations/shared/${encodeURIComponent(token)}`, {}, "Failed to load the chat");

export const listFlashcards = (courseId) =>
  read(`/study/flashcards${courseId ? `?course_id=${courseId}` : ""}`, {}, "Failed to load flashcards");
export const generateFlashcards = (document_id, count) =>
  read("/study/flashcards/generate", json("POST", { document_id, count }), "Failed to generate flashcards");
export const createFlashcard = (front, back) =>
  read("/study/flashcards", json("POST", { front, back }), "Failed to add the card");
export const updateFlashcard = (id, front, back) =>
  read(`/study/flashcards/${id}`, json("PATCH", { front, back }), "Failed to save the card");
export const deleteFlashcard = (id) =>
  read(`/study/flashcards/${id}`, { method: "DELETE" }, "Failed to delete the card");
export const reviewFlashcard = (id, grade) =>
  read(`/study/flashcards/${id}/review`, json("POST", { grade }), "Failed to save your answer");
export const getStudyGuide = (id) =>
  read(`/study/documents/${id}/guide`, { method: "POST" }, "Failed to create the study guide");

export const listCourses = () => read("/courses", {}, "Failed to load courses");
export const getCourse = (id) => read(`/courses/${id}`, {}, "Failed to load the course");
export const createCourse = (name, color) =>
  read("/courses", json("POST", { name, color }), "Failed to create the course");
export const updateCourse = (id, changes) =>
  read(`/courses/${id}`, json("PATCH", changes), "Failed to save the course");
export const deleteCourse = (id) => read(`/courses/${id}`, { method: "DELETE" }, "Failed to delete the course");
export const setCourseDocuments = (id, document_ids) =>
  read(`/courses/${id}/documents`, json("PUT", { document_ids }), "Failed to save the documents");
export const setConversationCourse = (id, course_id) =>
  read(`/conversations/${id}`, json("PATCH", { course_id }), "Failed to move the chat");

export const getProfile = () => read("/auth/me", {}, "Failed to load your profile");
export const getProfileActivity = () => read("/auth/activity", {}, "Failed to load your activity");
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
export const createUser = (username, password, role) =>
  read("/admin/users", json("POST", { username, password, role }), "Failed to create user");
export const setUserRole = (id, role) =>
  read(`/admin/users/${id}/role`, json("PATCH", { role }), "Failed to change the role");
export const setUserBlocked = (id, blocked) =>
  read(`/admin/users/${id}/block`, json("PATCH", { blocked }), "Failed to update user status");
export const deleteUser = (id, username) =>
  read(`/admin/users/${id}`, json("DELETE", { username }), "Failed to delete user");
export const getAdminStats = () => read("/admin/stats", {}, "Failed to load admin stats");
export const listAdminFeedback = ({ limit = 20, offset = 0, feedback = "" } = {}) => {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (feedback) query.set("feedback", feedback);
  return read(`/admin/feedback?${query}`, {}, "Failed to load feedback");
};
export const listAuditLogs = ({ limit, offset }) =>
  read(`/admin/audit-logs?limit=${limit}&offset=${offset}`, {}, "Failed to load the activity log");

export const setMessageFeedback = (conversationId, messageId, feedback) =>
  read(
    `/conversations/${conversationId}/messages/${messageId}/feedback`,
    json("PATCH", { feedback }),
    "Failed to save feedback"
  );

export const createQuiz = (document_ids, count = 5) =>
  read("/study/quizzes", json("POST", { document_ids, count }), "Failed to generate quiz");
export const listQuizzes = () => read("/study/quizzes", {}, "Failed to load quizzes");
export const getQuiz = (id) => read(`/study/quizzes/${id}`, {}, "Failed to load quiz");
export const submitQuiz = (id, answers) =>
  read(`/study/quizzes/${id}/submit`, json("POST", { answers }), "Failed to submit quiz");
export const summarizeDocument = (id) =>
  read(`/study/documents/${id}/summary`, { method: "POST" }, "Failed to summarize document");
export const createBookmark = (payload) =>
  read("/study/bookmarks", json("POST", payload), "Failed to bookmark answer");
export const listBookmarks = () => read("/study/bookmarks", {}, "Failed to load bookmarks");
export const deleteBookmark = (id) =>
  read(`/study/bookmarks/${id}`, { method: "DELETE" }, "Failed to delete bookmark");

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
  courseId = undefined,
  tutor = false,
) {
  const r = await authFetch(`/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      conversation_id: conversationId,
      message,
      document_ids: documentIds?.length ? documentIds : undefined,
      edit_message_id: editMessageId || undefined,
      course_id: courseId || undefined,
      tutor: tutor || undefined,
    }),
    signal,
  });
  if (!r.ok || !r.body) await parseErrorOrThrow(r, "Chat stream failed");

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