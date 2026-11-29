import { getLocalDateKey, toDateTimeLocalValue } from '../../lib/dateUtils.js'

const minute = 60_000
const day = 24 * 60 * minute
const priorityOrder = { high: 0, medium: 1, low: 2 }
export const focusPrefix = 'Focus: '
export const durationChoices = [30, 60, 90]

export function daysUntil(value, now = new Date()) {
  const start = new Date(`${getLocalDateKey(now)}T00:00:00`)
  const target = new Date(`${getLocalDateKey(new Date(value))}T00:00:00`)
  return Math.round((target - start) / day)
}

export function deadlineLabel(value, now = new Date()) {
  if (new Date(value) < now) return 'Past due'
  const days = daysUntil(value, now)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `In ${days} days`
}

function classify(task, now) {
  const due = task.due_at ? new Date(task.due_at) : null
  if (due && due < now) return { bucket: 0, reason: 'It is past its due time' }
  if (due && due - now <= 2 * day) {
    return { bucket: 1, reason: `Due ${deadlineLabel(due, now).toLowerCase()}` }
  }
  if (task.priority === 'high') return { bucket: 2, reason: 'Marked high priority' }
  if (due && due - now <= 7 * day) return { bucket: 3, reason: `Due ${deadlineLabel(due, now).toLowerCase()}` }
  return { bucket: 4, reason: 'Next in your open tasks' }
}

// Past due first, then close deadlines, then priority.
export function rankTasks(tasks, now = new Date()) {
  const dueTime = (task) => (task.due_at ? new Date(task.due_at).getTime() : Number.MAX_SAFE_INTEGER)
  return tasks
    .filter((task) => !task.completed)
    .map((task) => ({ task, ...classify(task, now) }))
    .sort((left, right) => left.bucket - right.bucket
      || dueTime(left.task) - dueTime(right.task)
      || priorityOrder[left.task.priority] - priorityOrder[right.task.priority])
}

export function upcomingDeadlines(tasks, now = new Date(), days = 7) {
  return tasks
    .filter((task) => !task.completed && task.due_at && daysUntil(task.due_at, now) <= days)
    .sort((left, right) => new Date(left.due_at) - new Date(right.due_at))
}

export function nextEvent(schedules, now = new Date()) {
  return schedules
    .filter((event) => new Date(event.ends_at) > now)
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))[0] ?? null
}

export function countdownLabel(event, now = new Date()) {
  const startsIn = new Date(event.starts_at) - now
  if (startsIn <= 0) return 'Happening now'
  const minutes = Math.ceil(startsIn / minute)
  if (minutes < 60) return `In ${minutes} min`
  if (minutes < 24 * 60) {
    const rest = minutes % 60
    return `In ${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`
  }
  const days = daysUntil(event.starts_at, now)
  return days === 1 ? 'Tomorrow' : `In ${days} days`
}

function roundUp(time, stepMinutes) {
  const step = stepMinutes * minute
  return Math.ceil(time / step) * step
}

// Fills today's free time with one focus block per task, in ranked order.
export function planDay({
  tasks,
  schedules,
  now = new Date(),
  durations = {},
  gapMinutes = 10,
  startHour = 7,
  endHour = 22,
  maxBlocks = 6,
}) {
  const atHour = (hour) => {
    const date = new Date(now)
    date.setHours(hour, 0, 0, 0)
    return date.getTime()
  }
  const dayStart = Math.max(atHour(startHour), roundUp(now.getTime(), 15))
  const dayEnd = atHour(endHour)
  const gap = gapMinutes * minute
  const busy = schedules
    .map((event) => [new Date(event.starts_at).getTime(), new Date(event.ends_at).getTime()])
    .filter(([start, end]) => end > atHour(0) && start < dayEnd)

  const today = getLocalDateKey(now)
  // Tasks that already have a focus block today are not planned twice.
  const planned = new Set(schedules
    .filter((event) => event.title.startsWith(focusPrefix) && getLocalDateKey(new Date(event.starts_at)) === today)
    .map((event) => event.title))

  const blocks = []
  const unplaced = []
  rankTasks(tasks, now).forEach(({ task, reason }) => {
    const title = `${focusPrefix}${task.title}`.slice(0, 160)
    if (planned.has(title) || blocks.length >= maxBlocks) return
    const minutes = durations[task.id] ?? 60
    const length = minutes * minute
    let start = dayStart
    // Jump past each commitment that is too close, until the slot is clear.
    for (;;) {
      const clash = busy
        .filter(([from, to]) => start < to + gap && start + length + gap > from)
        .sort((left, right) => right[1] - left[1])[0]
      if (!clash) break
      start = roundUp(clash[1] + gap, 5)
    }
    if (start + length > dayEnd) {
      unplaced.push(task)
      return
    }
    busy.push([start, start + length])
    blocks.push({
      taskId: task.id,
      taskTitle: task.title,
      title,
      reason,
      minutes,
      starts_at: toDateTimeLocalValue(new Date(start)),
      ends_at: toDateTimeLocalValue(new Date(start + length)),
    })
  })

  blocks.sort((left, right) => left.starts_at.localeCompare(right.starts_at))
  return { blocks, unplaced }
}
