// Pure rules for the Home widgets: the plant, the day battery and the countdown.
import { wakingWindowAt } from './homeLayout.js'

const minute = 60_000
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const stageLabels = ['Seed', 'Sprout', 'Seedling', 'Young plant', 'Budding', 'In bloom']

// The plant grows with the share of today's plan that is done.
export function plantStage({ done, total }) {
  if (!(total > 0)) return { stage: 0, label: stageLabels[0] }
  // A planted seed sprouts once there is a plan.
  const stage = clamp(Math.round((5 * done) / total), 1, 5)
  return { stage, label: stageLabels[stage] }
}

// Time left in the waking day, and how much of it is already spoken for.
export function dayBattery(now, day, blocks = []) {
  const { start, end } = wakingWindowAt(now, day)
  const from = Math.max(now.getTime(), start.getTime())
  const to = end.getTime()
  const leftMs = Math.max(0, to - from)
  const minutesLeft = Math.floor(leftMs / minute)

  // Clip each open block to what is still ahead, then merge so overlaps count once.
  const spans = blocks
    .filter((block) => !block.done_at)
    .map((block) => [
      Math.max(new Date(block.starts_at).getTime(), from),
      Math.min(new Date(block.ends_at).getTime(), to),
    ])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((left, right) => left[0] - right[0])
  let plannedMs = 0
  let reach = -Infinity
  for (const [a, b] of spans) {
    plannedMs += Math.max(0, b - Math.max(a, reach)) // a span inside an earlier one adds nothing
    reach = Math.max(reach, b)
  }
  const plannedLeft = Math.round(plannedMs / minute)

  return {
    minutesLeft,
    plannedLeft,
    freeLeft: Math.max(0, minutesLeft - plannedLeft),
    percent: clamp(Math.round((leftMs / (to - start.getTime())) * 100), 0, 100),
  }
}

// Calendar dates through UTC, so a daylight-saving day is still one day.
const dateNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

// The next thing to count down to: the earliest open task due from today on.
export function countdownTarget(tasks, now) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  let best = null
  for (const task of tasks) {
    if (task.completed || !task.due_at) continue
    const due = new Date(task.due_at)
    if (Number.isNaN(due.getTime()) || due.getTime() < startOfToday) continue
    if (!best || due < best.due) best = { id: task.id, title: task.title, due }
  }
  if (!best) return null
  return { ...best, days: Math.round((dateNumber(best.due) - dateNumber(now)) / 86_400_000) }
}

export function formatSpan(minutes) {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (!hours) return `${rest}m`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}
