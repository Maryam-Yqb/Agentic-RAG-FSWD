export const GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type Grade = (typeof GRADES)[number];

export type CardState = { ease: number; interval_days: number; repetitions: number };

const MIN_EASE = 1.3;
const MAX_INTERVAL = 365;
const RELEARN_MINUTES = 10;

/** A simplified SM-2: the better you recall a card, the longer until it returns. */
export function schedule(card: CardState, grade: Grade, now = new Date()) {
  let { ease, interval_days: interval, repetitions } = card;

  if (grade === 'again') {
    return {
      ease: Math.max(MIN_EASE, ease - 0.2),
      interval_days: 0,
      repetitions: 0,
      due_at: new Date(now.getTime() + RELEARN_MINUTES * 60_000),
    };
  }
  if (grade === 'hard') {
    ease = Math.max(MIN_EASE, ease - 0.15);
    interval = Math.max(1, Math.round(interval * 1.2));
  } else if (grade === 'good') {
    interval = repetitions === 0 ? 1 : repetitions === 1 ? 3 : Math.round(interval * ease);
  } else {
    interval = repetitions === 0 ? 4 : Math.round(Math.max(interval, 1) * ease * 1.3);
    ease += 0.15;
  }
  interval = Math.min(MAX_INTERVAL, Math.max(1, interval));
  return { ease, interval_days: interval, repetitions: repetitions + 1, due_at: new Date(now.getTime() + interval * 86_400_000) };
}
