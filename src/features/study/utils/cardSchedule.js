// Spaced repetition: when a card comes back, from how well it was recalled.
// Missed cards return in minutes; known ones drift further apart.

export const ratings = ['again', 'hard', 'good', 'easy']

const minute = 60_000
const day = 86_400_000
const clamp = (value, low, high) => Math.min(Math.max(value, low), high)

export function scheduleCard(card, rating, now = new Date()) {
  const ease = card.ease ?? 2.3
  const reps = card.reps ?? 0
  const interval = card.interval_days ?? 0
  const lapses = card.lapses ?? 0
  const reviewed = { last_reviewed_at: now.toISOString() }

  if (rating === 'again') {
    return {
      ...reviewed,
      ease: clamp(ease - 0.2, 1.3, 3.5),
      reps: 0,
      lapses: lapses + 1,
      interval_days: 0,
      due_at: new Date(now.getTime() + 10 * minute).toISOString(),
    }
  }

  const goodDays = reps === 0 ? 1 : reps === 1 ? 3 : interval * ease
  let days = goodDays
  let nextEase = ease
  if (rating === 'hard') {
    days = reps === 0 ? 1 : interval * 1.2
    nextEase = ease - 0.15
  } else if (rating === 'easy') {
    // Always further out than Good, including on the second review.
    days = reps === 0 ? 4 : Math.max(Math.max(interval, 1) * ease * 1.3, goodDays + 1)
    nextEase = ease + 0.1
  }
  const nextInterval = clamp(Math.round(days), 1, 365)
  return {
    ...reviewed,
    ease: clamp(nextEase, 1.3, 3.5),
    reps: reps + 1,
    lapses,
    interval_days: nextInterval,
    due_at: new Date(now.getTime() + nextInterval * day).toISOString(),
  }
}

// Missed twice or more and not yet settled again.
export const isWeak = (card) => (card.lapses ?? 0) >= 2 && (card.interval_days ?? 0) < 7
export const isDue = (card, now = new Date()) => new Date(card.due_at) <= now
