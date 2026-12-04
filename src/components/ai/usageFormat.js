// Formatting for the AI usage views, in the reader's own locale and time zone
// (in Jakarta a reset at 00:00 UTC reads "07.00").

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const localDay = (time) => new Date(time).toDateString()

export const formatClock = (time) => clock.format(new Date(time))

// "at 07.00", "tomorrow at 07.00" or "Sat at 07.00", relative to `now`.
export function formatWhen(time, now = Date.now()) {
  if (localDay(time) === localDay(now)) return `at ${formatClock(time)}`
  if (localDay(time) === localDay(now + 24 * 60 * 60 * 1000)) return `tomorrow at ${formatClock(time)}`
  return `${weekday.format(new Date(time))} at ${formatClock(time)}`
}

// The usage days are UTC days (the app's limit resets at 00:00 UTC).
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayNumber = new Intl.DateTimeFormat(undefined, { day: 'numeric', timeZone: 'UTC' })
export const formatDay = (start) => dayLabel.format(new Date(start))
export const formatDayNumber = (start) => dayNumber.format(new Date(start))

export const formatNumber = (value) => value.toLocaleString()

export const levelWords = {
  ok: 'Plenty left',
  low: 'Running low',
  empty: 'Used up',
}
