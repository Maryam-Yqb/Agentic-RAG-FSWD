export type PlanDocument = { id: number; filename: string };
export type PlanTask = { day: string; title: string; document_id: number | null };

export const MAX_PLAN_DAYS = 180;

export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Spreads the documents evenly over the days before the exam and keeps the last
 * one for revision. Days left over are for flashcards and quizzes.
 */
export function buildPlan(today: string, examDate: string, documents: PlanDocument[]): PlanTask[] {
  const days = Math.max(1, daysBetween(today, examDate));
  const studyDays = Math.max(1, days - 1);
  const tasks: PlanTask[] = documents.map((doc, i) => ({
    day: addDays(today, Math.floor((i * studyDays) / documents.length)),
    title: `Study ${doc.filename}`,
    document_id: doc.id,
  }));
  const busy = new Set(tasks.map((t) => t.day));
  for (let i = 0; i < studyDays; i++) {
    const day = addDays(today, i);
    if (!busy.has(day)) tasks.push({ day, title: 'Review flashcards and take a quiz', document_id: null });
  }
  if (days > 1) {
    tasks.push({ day: addDays(today, days - 1), title: 'Final revision: flashcards, quiz and study guides', document_id: null });
  }
  return tasks.sort((a, b) => a.day.localeCompare(b.day));
}
