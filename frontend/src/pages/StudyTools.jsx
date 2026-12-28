import ReactMarkdown from "react-markdown";
import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { BookmarkIcon, DocumentIcon, SparklesIcon } from "../components/Icons.jsx";
import {
  Badge,
  button,
  card,
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  field,
  Loading,
  Page,
  secondaryButton,
} from "../components/ui.jsx";

export default function StudyTools() {
  const toast = useToast();
  const [tab, setTab] = useState("quiz"); // "quiz" | "summary" | "bookmarks"
  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);

  // Quiz state
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [questionCount, setQuestionCount] = useState(5);
  const [quizBusy, setQuizBusy] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState([]);
  const [quizHistory, setQuizHistory] = useState([]);
  const [quizError, setQuizError] = useState("");

  // Summary state
  const [summaryDocId, setSummaryDocId] = useState("");
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryResult, setSummaryResult] = useState(null);
  const [summaryError, setSummaryError] = useState("");

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);

  const loadQuizzes = () =>
    api.listQuizzes().then(setQuizHistory).catch((e) => toast(e.message, "error"));

  const loadBookmarks = () => {
    setBookmarksLoading(true);
    api
      .listBookmarks()
      .then(setBookmarks)
      .catch((e) => toast(e.message, "error"))
      .finally(() => setBookmarksLoading(false));
  };

  useEffect(() => {
    api
      .listDocuments()
      .then((rows) => {
        setDocs(rows);
        if (rows.length > 0) setSummaryDocId(String(rows[0].id));
      })
      .catch((e) => toast(e.message, "error"))
      .finally(() => setDocsLoading(false));
    loadQuizzes();
    loadBookmarks();
  }, []);

  const toggleDoc = (id) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const handleGenerateQuiz = async (e) => {
    e.preventDefault();
    setQuizError("");
    if (selectedDocIds.length === 0) {
      setQuizError("Select at least one document.");
      return;
    }
    setQuizBusy(true);
    try {
      const quiz = await api.createQuiz(selectedDocIds, Number(questionCount));
      setActiveQuiz(quiz);
      setSelectedAnswers(new Array(quiz.questions.length).fill(null));
      loadQuizzes();
      toast("Quiz generated");
    } catch (err) {
      setQuizError(err.message);
    } finally {
      setQuizBusy(false);
    }
  };

  const handleOpenQuiz = async (id) => {
    setQuizError("");
    try {
      const quiz = await api.getQuiz(id);
      setActiveQuiz(quiz);
      setSelectedAnswers(
        quiz.user_answers ?? new Array(quiz.questions.length).fill(null),
      );
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeQuiz) return;
    setQuizError("");
    if (selectedAnswers.some((a) => a === null || a === undefined)) {
      setQuizError("Answer every question before submitting.");
      return;
    }
    setQuizBusy(true);
    try {
      const graded = await api.submitQuiz(activeQuiz.id, selectedAnswers);
      setActiveQuiz(graded);
      setSelectedAnswers(graded.user_answers ?? selectedAnswers);
      loadQuizzes();
      toast(`Scored ${graded.score} / ${graded.total}`);
    } catch (err) {
      setQuizError(err.message);
    } finally {
      setQuizBusy(false);
    }
  };

  const handleSummarize = async (e) => {
    e.preventDefault();
    setSummaryError("");
    if (!summaryDocId) return;
    setSummaryBusy(true);
    try {
      const asGuide = e.nativeEvent.submitter?.value === "guide";
      const res = asGuide
        ? await api.getStudyGuide(Number(summaryDocId))
        : await api.summarizeDocument(Number(summaryDocId));
      setSummaryResult(res);
    } catch (err) {
      setSummaryError(err.message);
    } finally {
      setSummaryBusy(false);
    }
  };

  const handleDeleteBookmark = async (id) => {
    try {
      await api.deleteBookmark(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      toast("Bookmark removed");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <Page
      title="Study Tools"
      subtitle="Generate quizzes, summarize documents, and review bookmarked answers."
    >
      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          ["quiz", "Quiz"],
          ["summary", "Summaries and Guides"],
          ["bookmarks", `Bookmarks (${bookmarks.length})`],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={
              tab === id
                ? "rounded-lg border border-indigo-500/60 bg-indigo-600/15 px-4 py-2 text-sm font-medium text-indigo-300"
                : secondaryButton
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* QUIZ TAB */}
      {tab === "quiz" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* Generator */}
            <section className={card}>
              <h2 className="text-base font-semibold text-neutral-100">Create a quiz</h2>
              <p className="mt-0.5 text-xs text-neutral-400">
                Select one or more documents to generate multiple-choice questions.
              </p>

              {docsLoading ? (
                <Loading />
              ) : docs.length === 0 ? (
                <p className="mt-3 text-sm text-neutral-400">Upload a document first to generate a quiz.</p>
              ) : (
                <form onSubmit={handleGenerateQuiz} className="mt-4 space-y-4">
                  <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-900/50 p-2.5">
                    {docs.map((d) => (
                      <label
                        key={d.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-neutral-200 hover:bg-neutral-800/70"
                      >
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(d.id)}
                          onChange={() => toggleDoc(d.id)}
                          className="h-4 w-4 rounded border-neutral-700 text-indigo-600"
                        />
                        <span className="truncate">{d.filename}</span>
                        {d.is_shared && <Badge tone="indigo">Shared</Badge>}
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor="quiz-count" className="text-xs font-medium text-neutral-300">
                      Questions
                    </label>
                    <select
                      id="quiz-count"
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      className={`${field} w-28`}
                    >
                      <option value={3}>3</option>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                    </select>
                    <button type="submit" disabled={quizBusy} className={button}>
                      <SparklesIcon size={16} />
                      <span>{quizBusy ? "Generating…" : "Generate quiz"}</span>
                    </button>
                  </div>
                  {quizError && <ErrorMessage message={quizError} />}
                </form>
              )}
            </section>

            {/* Active Quiz */}
            {activeQuiz && (
              <section className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-neutral-100">{activeQuiz.title}</h2>
                    <p className="text-xs text-neutral-400">
                      {activeQuiz.total} questions
                    </p>
                  </div>
                  {activeQuiz.completed_at ? (
                    <Badge tone="emerald">
                      Score: {activeQuiz.score} / {activeQuiz.total}
                    </Badge>
                  ) : (
                    <Badge tone="indigo">In progress</Badge>
                  )}
                </div>

                <form onSubmit={handleSubmitQuiz} className="mt-4 space-y-5">
                  {activeQuiz.questions.map((q, qIdx) => {
                    const completed = Boolean(activeQuiz.completed_at);
                    const picked = selectedAnswers[qIdx];
                    return (
                      <div key={q.index} className="space-y-2 rounded-lg border border-neutral-800/80 p-3.5">
                        <p className="text-sm font-medium text-neutral-100">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-1.5">
                          {q.options.map((opt, oIdx) => {
                            const isPicked = picked === oIdx;
                            const isCorrect = completed && q.correct_index === oIdx;
                            const isWrongPick = completed && isPicked && q.correct_index !== oIdx;
                            return (
                              <label
                                key={oIdx}
                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                                  isCorrect
                                    ? "border-emerald-500/60 bg-emerald-950/60 text-emerald-200"
                                    : isWrongPick
                                      ? "border-red-500/60 bg-red-950/60 text-red-200"
                                      : isPicked
                                        ? "border-indigo-500/60 bg-indigo-600/15 text-indigo-200"
                                        : "border-neutral-800 bg-neutral-900/50 text-neutral-200 hover:bg-neutral-800/60"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`quiz-q-${qIdx}`}
                                  disabled={completed}
                                  checked={isPicked}
                                  onChange={() =>
                                    setSelectedAnswers((prev) => prev.map((v, i) => (i === qIdx ? oIdx : v)))
                                  }
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                        {completed && q.explanation && (
                          <p className="text-xs text-neutral-400">Explanation: {q.explanation}</p>
                        )}
                      </div>
                    );
                  })}

                  {!activeQuiz.completed_at && (
                    <button type="submit" disabled={quizBusy} className={button}>
                      {quizBusy ? "Submitting…" : "Submit quiz"}
                    </button>
                  )}
                </form>
              </section>
            )}
          </div>

          {/* Quiz History */}
          <aside className={`${card} h-fit space-y-3`}>
            <h2 className="text-base font-semibold text-neutral-100">Quiz history</h2>
            {quizHistory.length === 0 ? (
              <p className="text-xs text-neutral-400">No quizzes taken yet.</p>
            ) : (
              <ul className="divide-y divide-neutral-800/80">
                {quizHistory.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => handleOpenQuiz(item.id)}
                      className="flex w-full items-center justify-between gap-2 text-left hover:text-indigo-300"
                    >
                      <span className="truncate text-sm font-medium text-neutral-100">{item.title}</span>
                      <Badge tone={item.completed_at ? "emerald" : "neutral"}>
                        {item.completed_at ? `${item.score}/${item.total}` : "Open"}
                      </Badge>
                    </button>
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}

      {/* SUMMARY TAB */}
      {tab === "summary" && (
        <div className="max-w-3xl space-y-5">
          <section className={card}>
            <h2 className="text-base font-semibold text-neutral-100">Summarize a document</h2>
            <p className="mt-0.5 text-xs text-neutral-400">
              Generate a structured summary of key concepts from any readable document.
            </p>
            {docsLoading ? (
              <Loading />
            ) : docs.length === 0 ? (
              <p className="mt-3 text-sm text-neutral-400">No documents available yet.</p>
            ) : (
              <form onSubmit={handleSummarize} className="mt-4 flex flex-wrap items-center gap-3">
                <select
                  aria-label="Select document to summarize"
                  value={summaryDocId}
                  onChange={(e) => setSummaryDocId(e.target.value)}
                  className={`${field} max-w-md flex-1`}
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.filename} {d.is_shared ? "(Shared)" : ""}
                    </option>
                  ))}
                </select>
                <button type="submit" disabled={summaryBusy} className={button}>
                  <DocumentIcon size={16} />
                  <span>{summaryBusy ? "Working…" : "Summarize"}</span>
                </button>
                <button type="submit" value="guide" disabled={summaryBusy} className={secondaryButton}>
                  Study guide
                </button>
              </form>
            )}
            {summaryError && (
              <div className="mt-3">
                <ErrorMessage message={summaryError} />
              </div>
            )}
          </section>

          {summaryResult && (
            <section className={card}>
              <h3 className="text-base font-semibold text-neutral-100">{summaryResult.filename}</h3>
              <div className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-200 [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
                <ReactMarkdown>{summaryResult.guide ?? summaryResult.summary}</ReactMarkdown>
              </div>
            </section>
          )}
        </div>
      )}

      {/* BOOKMARKS TAB */}
      {tab === "bookmarks" && (
        <div className="max-w-3xl space-y-3">
          {bookmarksLoading ? (
            <Loading />
          ) : bookmarks.length === 0 ? (
            <EmptyState
              icon={<BookmarkIcon size={20} />}
              title="No bookmarked answers yet"
              description="Click Bookmark on any assistant reply in Chat to save it here."
            />
          ) : (
            bookmarks.map((b) => (
              <article key={b.id} className={`${card} space-y-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Question</p>
                    <p className="mt-1 text-sm font-medium text-neutral-100">{b.question}</p>
                  </div>
                  <ConfirmButton
                    name="bookmark"
                    label="Remove"
                    confirmLabel="Confirm"
                    onConfirm={() => handleDeleteBookmark(b.id)}
                  />
                </div>
                <div className="rounded-lg border border-neutral-800/80 bg-neutral-900/50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Answer</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-200">{b.answer}</p>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Saved {new Date(b.created_at).toLocaleString()}
                </p>
              </article>
            ))
          )}
        </div>
      )}
    </Page>
  );
}
