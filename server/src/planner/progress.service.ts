import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { addDays, daysBetween } from './plan';
import { todayIn, zone } from './today';

/** Everything that counts as studying, one row per action. */
const ACTIVITY = `
  SELECT 'review' AS kind, reviewed_at AS at FROM flashcard_reviews WHERE user_id = $1
  UNION ALL SELECT 'quiz', completed_at FROM quizzes WHERE user_id = $1 AND completed_at IS NOT NULL
  UNION ALL SELECT 'question', m.created_at FROM messages m JOIN conversations c ON c.id = m.conversation_id
    WHERE c.user_id = $1 AND m.role = 'user'
  UNION ALL SELECT 'task', t.done_at FROM study_tasks t JOIN exams e ON e.id = t.exam_id
    WHERE e.user_id = $1 AND t.done_at IS NOT NULL`;

const WEAK_BELOW = 70;
const HISTORY_DAYS = 14;

type Day = { day: string; review: number; quiz: number; question: number; task: number };

/** Consecutive active days, still alive if the last one was yesterday. */
export function streak(activeDays: Set<string>, today: string) {
  let day = activeDays.has(today) ? today : addDays(today, -1);
  let length = 0;
  while (activeDays.has(day)) {
    length++;
    day = addDays(day, -1);
  }
  return length;
}

@Injectable()
export class ProgressService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async progress(userId: number, tz?: string) {
    const name = zone(tz);
    const today = todayIn(name);
    const rows: { day: string; kind: keyof Omit<Day, 'day'>; count: number }[] = await this.db.query(
      `SELECT (at AT TIME ZONE $2)::date::text AS day, kind, count(*)::int AS count
       FROM (${ACTIVITY}) a GROUP BY 1, 2`,
      [userId, name],
    );

    const days: Day[] = Array.from({ length: HISTORY_DAYS }, (_, i) => ({
      day: addDays(today, i - HISTORY_DAYS + 1),
      review: 0,
      quiz: 0,
      question: 0,
      task: 0,
    }));
    const byDay = new Map(days.map((d) => [d.day, d]));
    const totals = { review: 0, quiz: 0, question: 0, task: 0 };
    for (const row of rows) {
      totals[row.kind] += row.count;
      const day = byDay.get(row.day);
      if (day) day[row.kind] = row.count;
    }

    const quizzes = await this.db.query(
      `SELECT id, title, round(score * 100.0 / total)::int AS percent, completed_at
       FROM quizzes WHERE user_id = $1 AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 10`,
      [userId],
    );

    // recall per document: cards remembered well plus quiz answers that were right
    const weak = await this.db.query(
      `SELECT d.id AS document_id, d.filename,
              round(sum(x.correct) * 100.0 / sum(x.total))::int AS percent, sum(x.total)::int AS answered
       FROM (
         SELECT f.document_id, count(*) FILTER (WHERE r.grade IN ('good', 'easy')) AS correct, count(*) AS total
         FROM flashcard_reviews r JOIN flashcards f ON f.id = r.flashcard_id
         WHERE r.user_id = $1 GROUP BY f.document_id
         UNION ALL
         SELECT ids.value::int, q.score, q.total
         FROM quizzes q CROSS JOIN LATERAL jsonb_array_elements_text(q.document_ids) ids
         WHERE q.user_id = $1 AND q.completed_at IS NOT NULL
       ) x JOIN documents d ON d.id = x.document_id
       WHERE d.user_id = $1 OR d.is_shared OR d.id IN (SELECT class_document_ids($1))
       GROUP BY d.id HAVING sum(x.correct) * 100.0 / sum(x.total) < $2
       ORDER BY percent, d.id LIMIT 5`,
      [userId, WEAK_BELOW],
    );

    return {
      streak: streak(new Set(rows.map((r) => r.day)), today),
      totals,
      days,
      quizzes: quizzes.reverse(),
      weak_topics: weak,
    };
  }

  /** Worked out on each request, so an item disappears as soon as it is dealt with. */
  async notifications(userId: number, tz?: string) {
    const today = todayIn(zone(tz));
    const items: { id: string; title: string; detail: string; link: string }[] = [];

    const [{ due }] = await this.db.query(
      `SELECT count(*)::int AS due FROM flashcards WHERE user_id = $1 AND due_at <= now()`,
      [userId],
    );
    if (due) {
      items.push({ id: 'cards', title: `${due} flashcard${due === 1 ? '' : 's'} due`, detail: 'Review them now', link: '/flashcards' });
    }

    const tasks: { day: string; count: number; exam_id: number; title: string }[] = await this.db.query(
      `SELECT t.day::text AS day, count(*)::int AS count, e.id AS exam_id, e.title
       FROM study_tasks t JOIN exams e ON e.id = t.exam_id
       WHERE e.user_id = $1 AND t.done_at IS NULL AND t.day <= $2 AND e.exam_date >= $2
       GROUP BY 1, e.id`,
      [userId, today],
    );
    const exams: { id: number; title: string; exam_date: string }[] = await this.db.query(
      `SELECT id, title, exam_date::text AS exam_date FROM exams
       WHERE user_id = $1 AND exam_date BETWEEN $2 AND $3 ORDER BY exam_date`,
      [userId, today, addDays(today, 7)],
    );

    for (const exam of exams) {
      const away = daysBetween(today, exam.exam_date);
      const when = away === 0 ? 'today' : away === 1 ? 'tomorrow' : `in ${away} days`;
      items.push({ id: `exam-${exam.id}`, title: `${exam.title} is ${when}`, detail: exam.exam_date, link: '/planner' });
      tasks.sort((a, b) => a.day.localeCompare(b.day));
    }
    const assignments: { id: number; title: string; name: string; due_date: string | null }[] = await this.db.query(
      `SELECT a.id, a.title, c.name, a.due_date::text AS due_date
       FROM assignments a JOIN classrooms c ON c.id = a.classroom_id
       JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = $1
       WHERE (a.due_date IS NULL OR a.due_date >= $2)
         AND NOT EXISTS (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.user_id = $1)
       ORDER BY a.due_date NULLS LAST, a.id`,
      [userId, today],
    );
    for (const a of assignments) {
      items.push({
        id: `assignment-${a.id}`,
        title: `Assignment: ${a.title}`,
        detail: a.due_date ? `${a.name}, due ${a.due_date}` : a.name,
        link: `/assignments/${a.id}`,
      });
    }
    const perExam = new Map<number, { title: string; today: number; overdue: number }>();
    for (const t of tasks) {
      const entry = perExam.get(t.exam_id) ?? { title: t.title, today: 0, overdue: 0 };
      entry[t.day === today ? 'today' : 'overdue'] += t.count;
      perExam.set(t.exam_id, entry);
    }
    for (const [id, e] of perExam) {
      const parts = [e.today && `${e.today} for today`, e.overdue && `${e.overdue} overdue`].filter(Boolean);
      items.push({ id: `tasks-${id}`, title: `Study plan: ${e.title}`, detail: parts.join(', '), link: '/planner' });
    }
    return items;
  }
}
