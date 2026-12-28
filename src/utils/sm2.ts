export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface Sm2State {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: number;
  lastReviewedAt?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export const createInitialSm2State = (now: number = Date.now()): Sm2State => ({
  repetitions: 0,
  intervalDays: 0,
  easeFactor: 2.5,
  dueAt: now,
});

/**
 * SM-2 spaced repetition scheduler supporting Again (1), Hard (3), Good (4), Easy (5).
 */
export const scheduleNextReview = (
  state: Sm2State,
  rating: ReviewRating,
  now: number = Date.now()
): Sm2State => {
  const qualityMap: Record<ReviewRating, number> = {
    again: 1,
    hard: 3,
    good: 4,
    easy: 5,
  };
  const q = qualityMap[rating];
  let { repetitions, intervalDays, easeFactor } = state;

  if (q < 3) {
    // Forgot — reset streak and re-show shortly (10 minutes)
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    return {
      repetitions,
      intervalDays,
      easeFactor,
      dueAt: now + 10 * MINUTE_MS,
      lastReviewedAt: now,
    };
  }

  if (repetitions === 0) {
    intervalDays = rating === 'easy' ? 4 : rating === 'hard' ? 1 : 1;
  } else if (repetitions === 1) {
    intervalDays = rating === 'easy' ? 8 : rating === 'hard' ? 3 : 6;
  } else {
    const base = Math.max(1, intervalDays);
    const mult = rating === 'hard' ? 1.2 : rating === 'easy' ? easeFactor * 1.3 : easeFactor;
    intervalDays = Math.max(1, Math.round(base * mult));
  }

  repetitions += 1;
  const nextEf = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  easeFactor = Math.max(1.3, Number(nextEf.toFixed(2)));

  return {
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
  };
};

export const formatIntervalPreview = (state: Sm2State, rating: ReviewRating): string => {
  const now = Date.now();
  const next = scheduleNextReview(state, rating, now);
  const diffMs = next.dueAt - now;
  if (diffMs < 60 * MINUTE_MS) {
    return `${Math.max(1, Math.round(diffMs / MINUTE_MS))}m`;
  }
  const days = Math.round(diffMs / DAY_MS);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
};
