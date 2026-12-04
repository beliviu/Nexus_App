// Numbers for the AI usage view, from the rows of ai_usage_logs. Pure.
//
// Two different limits are shown and kept apart:
//   - NEXUS's own allowance: requests per day, counted by the database in UTC
//     (reserve_ai_request, migration 20261129000007). Known exactly.
//   - Gemini's quota: Google offers no way to ask what is left, so only a
//     refusal that already happened is reported, with when it should lift.

// Must match request_limit in reserve_ai_request.
export const dailyRequestLimit = 50
export const lowAt = 10
export const historyDays = 14

const dayMs = 24 * 60 * 60 * 1000
const startOfUtcDay = (time) => Math.floor(time / dayMs) * dayMs

// What the clock in Los Angeles shows, read as if it were UTC.
function pacificWall(time) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(time)).map((part) => [part.type, part.value]))
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
}

// Gemini's daily quotas reset at midnight Pacific time.
export function nextPacificMidnight(time) {
  const wall = pacificWall(time)
  const midnight = startOfUtcDay(wall) + dayMs
  const offsetAt = (instant) => pacificWall(instant) - Math.floor(instant / 1000) * 1000
  const guess = midnight - offsetAt(time)
  // Again at the result, in case the clocks change in between.
  return midnight - offsetAt(guess)
}

// The last refusal by Gemini, while it can still matter. null once a later
// request succeeded or the quota should have come back.
function geminiState(rows, now) {
  const newestFirst = [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  for (const row of newestFirst) {
    if (row.status === 'succeeded') return null
    if (!row.error_code?.startsWith('provider_quota_exceeded')) continue
    const hitAt = Date.parse(row.created_at)
    const kind = row.error_code.endsWith('_day') ? 'day' : row.error_code.endsWith('_minute') ? 'minute' : 'unknown'
    // Unknown refusals are shown for an hour; claiming more would be a guess.
    const until = kind === 'day' ? nextPacificMidnight(hitAt) : hitAt + (kind === 'minute' ? 60_000 : 60 * 60_000)
    return now < until ? { kind, hitAt, resetAt: kind === 'unknown' ? null : until } : null
  }
  return null
}

const tokensOf = (row) => (row.input_tokens ?? 0) + (row.output_tokens ?? 0)

export function summarizeUsage(rows, now = Date.now()) {
  const today = startOfUtcDay(now)
  const days = Array.from({ length: historyDays }, (_, index) => ({
    start: today - (historyDays - 1 - index) * dayMs,
    requests: 0,
    failed: 0,
    inputTokens: 0,
    outputTokens: 0,
    tokens: 0,
    estimated: false,
  }))
  rows.forEach((row) => {
    const day = days[historyDays - 1 - Math.round((today - startOfUtcDay(Date.parse(row.created_at))) / dayMs)]
    if (!day) return
    day.requests += 1
    if (row.status === 'failed') day.failed += 1
    day.inputTokens += row.input_tokens ?? 0
    day.outputTokens += row.output_tokens ?? 0
    day.tokens += tokensOf(row)
    day.estimated ||= Boolean(row.estimated_tokens)
  })

  const current = days[historyDays - 1]
  const used = Math.min(dailyRequestLimit, current.requests)
  const remaining = dailyRequestLimit - used
  return {
    limit: dailyRequestLimit,
    used,
    remaining,
    level: remaining === 0 ? 'empty' : remaining <= lowAt ? 'low' : 'ok',
    resetAt: today + dayMs,
    today: current,
    days,
    gemini: geminiState(rows, now),
  }
}

// "3 h 20 min", "12 min", "less than a minute".
export function timeUntil(target, now = Date.now()) {
  const minutes = Math.ceil((target - now) / 60_000)
  if (minutes <= 1) return 'less than a minute'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
}
