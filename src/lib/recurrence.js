export const maxRepeatWeeks = 16

// Adding calendar days keeps the same wall-clock time across DST changes.
function addWeeks(value, weeks) {
  const date = new Date(value)
  date.setDate(date.getDate() + weeks * 7)
  return date.toISOString()
}

export function expandWeekly(event, repeatWeeks) {
  const weeks = Math.min(maxRepeatWeeks, Math.max(1, Math.trunc(Number(repeatWeeks) || 1)))
  return Array.from({ length: weeks }, (_, week) => ({
    ...event,
    starts_at: addWeeks(event.starts_at, week),
    ends_at: addWeeks(event.ends_at, week),
  }))
}
