// The hour-by-hour guide: fills a day with blocks, says what to do now, and
// reshuffles the rest of the day when it slips. Pure rules, no React.
import { getLocalDateKey } from '../../lib/dateUtils.js'
import { endOf, freeSlot, keepOut, minute, replanBlocks, roundUp, startOf, times } from '../../../supabase/functions/_shared/dayCore.js'
import { rankTasks } from './planDay.js'

export const defaultDay = { wake: '06:00', sleep: '22:00', focusHours: 5, routines: [] }
export const lengthChoices = [30, 60, 90, 120, 180]
export const maxRoutines = 20

// Kept free so the day has room to eat and breathe.
const meals = [
  { key: 'lunch', title: 'Lunch', at: '12:00', minutes: 45 },
  { key: 'dinner', title: 'Dinner', at: '18:30', minutes: 45 },
]
// Breathing room around work and fixed events. A meal is a break already.
const planGap = 15

const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/

function cleanRoutine(item) {
  const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 160) : ''
  const days = Array.isArray(item?.days) ? [...new Set(item.days)].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6).sort() : []
  const valid = title && days.length && typeof item.id === 'string'
    && clockPattern.test(item.start) && clockPattern.test(item.end) && item.end > item.start
  return valid ? { id: item.id, title, start: item.start, end: item.end, days } : null
}

// Saved settings come from storage or the server, so nothing is taken on trust.
export function cleanDay(saved) {
  return {
    wake: clockPattern.test(saved?.wake) ? saved.wake : defaultDay.wake,
    sleep: clockPattern.test(saved?.sleep) ? saved.sleep : defaultDay.sleep,
    focusHours: saved?.focusHours >= 1 && saved.focusHours <= 12 ? saved.focusHours : defaultDay.focusHours,
    routines: (Array.isArray(saved?.routines) ? saved.routines : []).map(cleanRoutine).filter(Boolean).slice(0, maxRoutines),
  }
}

function onDay(now, clock) {
  const [hours, minutes] = clock.split(':').map(Number)
  const date = new Date(now)
  date.setHours(hours, minutes, 0, 0)
  return date.getTime()
}

// A bedtime at or before waking up means after midnight.
function bedtime(now, day) {
  const end = onDay(now, day.sleep)
  return day.sleep <= day.wake ? end + 24 * 60 * minute : end
}

const sameDay = (block, now) => getLocalDateKey(new Date(block.starts_at)) === getLocalDateKey(now)

export function planFullDay({ tasks, schedules, now = new Date(), day = defaultDay, durations = {} }) {
  const dayStart = Math.max(onDay(now, day.wake), roundUp(now.getTime(), 15))
  const dayEnd = bedtime(now, day)
  const today = schedules.filter((block) => sameDay(block, now))
  const busy = today.map((block) => keepOut(block, planGap))
  const blocks = []

  const routines = []
  for (const routine of day.routines ?? []) {
    const start = onDay(now, routine.start)
    const end = onDay(now, routine.end)
    if (!routine.days.includes(new Date(now).getDay()) || end <= now.getTime()) continue
    if (today.some((block) => block.title === routine.title)) continue
    const added = { key: `routine:${routine.id}`, kind: 'fixed', title: routine.title, reason: 'Daily routine', minutes: (end - start) / minute, ...times(start, end) }
    busy.push(keepOut(added, planGap))
    routines.push(added)
    blocks.push(added)
  }

  for (const meal of meals) {
    const start = onDay(now, meal.at)
    const end = start + meal.minutes * minute
    const taken = [...today, ...routines].some((block) => startOf(block) < end && endOf(block) > start)
    if (start < dayStart || end > dayEnd || taken) continue
    busy.push([start, end])
    blocks.push({ key: meal.key, kind: 'rest', title: meal.title, reason: 'Time to eat and rest', minutes: meal.minutes, ...times(start, end) })
  }

  const planned = new Set(today.map((block) => block.task_id).filter(Boolean))
  let focused = today
    .filter((block) => block.kind === 'focus')
    .reduce((sum, block) => sum + (endOf(block) - startOf(block)) / minute, 0)
  const unplaced = []

  for (const { task, reason } of rankTasks(tasks, now)) {
    if (planned.has(task.id)) continue
    const minutes = durations[task.id] ?? task.estimated_minutes ?? 60
    const start = freeSlot(busy, dayStart, minutes * minute)
    const end = start + minutes * minute
    if (focused + minutes > day.focusHours * 60 || end > dayEnd) {
      unplaced.push(task)
      continue
    }
    focused += minutes
    const added = { key: task.id, kind: 'focus', task_id: task.id, title: task.title.slice(0, 160), reason, minutes, ...times(start, end) }
    busy.push(keepOut(added, planGap))
    blocks.push(added)
  }

  blocks.sort((left, right) => startOf(left) - startOf(right))
  return { blocks, unplaced }
}

// Ticking a task off anywhere also finishes its block.
export function withDoneTasks(schedules, tasks) {
  const finished = new Map(tasks.filter((task) => task.completed).map((task) => [task.id, task.completed_at]))
  return schedules.map((block) => (!block.done_at && finished.has(block.task_id)
    ? { ...block, done_at: finished.get(block.task_id) ?? block.ends_at }
    : block))
}

export function todayScore(schedules, now = new Date()) {
  const focus = schedules.filter((block) => block.kind === 'focus' && sameDay(block, now))
  return { done: focus.filter((block) => block.done_at).length, total: focus.length }
}

export function guideNow(schedules, now = new Date()) {
  const time = now.getTime()
  const today = schedules.filter((block) => sameDay(block, now)).sort((left, right) => startOf(left) - startOf(right))
  const open = today.filter((block) => !block.done_at)
  // Planned work inside a long routine is what to do, not the routine itself.
  const running = open.filter((block) => startOf(block) <= time && endOf(block) > time)
  const current = running.find((block) => block.kind === 'focus') ?? running[0] ?? null
  return {
    current,
    minutesLeft: current ? Math.ceil((endOf(current) - time) / minute) : 0,
    next: open.find((block) => startOf(block) > time) ?? null,
    // Fixed events and meals simply pass; only planned work can be caught up.
    missed: open.filter((block) => block.kind === 'focus' && endOf(block) <= time),
  }
}

export function replanDay({ schedules, now = new Date(), delayMinutes = 0, day = defaultDay, swapId = null }) {
  return replanBlocks({
    blocks: schedules.filter((block) => sameDay(block, now)),
    time: now.getTime(),
    dayEnd: bedtime(now, day),
    delayMinutes,
    swapId,
  })
}
