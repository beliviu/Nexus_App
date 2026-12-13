// The hour-by-hour guide: fills a day with blocks, says what to do now, and
// reshuffles the rest of the day when it slips. Pure rules, no React.
import { getLocalDateKey } from '../../lib/dateUtils.js'
import { rankTasks } from './planDay.js'

const minute = 60_000

export const defaultDay = { wake: '06:00', sleep: '22:00', focusHours: 5 }
export const lengthChoices = [30, 60, 90, 120, 180]

// Kept free so the day has room to eat and breathe.
const meals = [
  { key: 'lunch', title: 'Lunch', at: '12:00', minutes: 45 },
  { key: 'dinner', title: 'Dinner', at: '18:30', minutes: 45 },
]
// Breathing room around work and fixed events. A meal is a break already.
const planGap = 15
const catchUpGap = 10

function onDay(now, clock) {
  const [hours, minutes] = clock.split(':').map(Number)
  const date = new Date(now)
  date.setHours(hours, minutes, 0, 0)
  return date.getTime()
}

const roundUp = (time, minutes) => Math.ceil(time / (minutes * minute)) * minutes * minute
const startOf = (block) => new Date(block.starts_at).getTime()
const endOf = (block) => new Date(block.ends_at).getTime()
const sameDay = (block, now) => getLocalDateKey(new Date(block.starts_at)) === getLocalDateKey(now)
const times = (start, end) => ({ starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() })

// The time a block keeps others out of, with room around it unless it is a rest.
function keepOut(block, gapMinutes) {
  const gap = block.kind === 'rest' ? 0 : gapMinutes * minute
  return [startOf(block) - gap, endOf(block) + gap]
}

// The earliest start at or after `from` that fits between every busy span.
function freeSlot(busy, from, length) {
  let start = from
  for (;;) {
    const clash = busy.find(([busyFrom, busyTo]) => start < busyTo && start + length > busyFrom)
    if (!clash) return start
    start = roundUp(clash[1], 5)
  }
}

export function planFullDay({ tasks, schedules, now = new Date(), day = defaultDay, durations = {} }) {
  const dayStart = Math.max(onDay(now, day.wake), roundUp(now.getTime(), 15))
  const dayEnd = onDay(now, day.sleep)
  const today = schedules.filter((block) => sameDay(block, now))
  const busy = today.map((block) => keepOut(block, planGap))
  const blocks = []

  for (const meal of meals) {
    const start = onDay(now, meal.at)
    const end = start + meal.minutes * minute
    if (start < dayStart || end > dayEnd || today.some((block) => startOf(block) < end && endOf(block) > start)) continue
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

export function guideNow(schedules, now = new Date()) {
  const time = now.getTime()
  const today = schedules.filter((block) => sameDay(block, now)).sort((left, right) => startOf(left) - startOf(right))
  const open = today.filter((block) => !block.done_at)
  const current = open.find((block) => startOf(block) <= time && endOf(block) > time) ?? null
  return {
    current,
    minutesLeft: current ? Math.ceil((endOf(current) - time) / minute) : 0,
    next: open.find((block) => startOf(block) > time) ?? null,
    // Fixed events and meals simply pass; only planned work can be caught up.
    missed: open.filter((block) => block.kind === 'focus' && endOf(block) <= time),
  }
}

// Gives unfinished planned work new times, moving as little as possible.
// Fixed events and meals stay where they are. `swapId` sends that block to the
// back of the queue so the next one starts now.
export function replanDay({ schedules, now = new Date(), delayMinutes = 0, day = defaultDay, swapId = null }) {
  const time = now.getTime()
  const dayEnd = onDay(now, day.sleep)
  const today = schedules.filter((block) => sameDay(block, now))
  const movable = today.filter((block) => block.kind === 'focus' && !block.done_at)
  const busy = today.filter((block) => !movable.includes(block)).map((block) => keepOut(block, catchUpGap))
  const running = (block) => startOf(block) <= time && endOf(block) > time
  const rank = (block) => (block.id === swapId ? 2 : running(block) ? 0 : 1)
  const queue = [...movable].sort((left, right) => rank(left) - rank(right) || startOf(left) - startOf(right))

  let cursor = roundUp(time + delayMinutes * minute, 5)
  const moves = []
  const dropped = []
  queue.forEach((block, index) => {
    let start = startOf(block)
    let end = endOf(block)
    // The block being worked on stays put unless it is delayed or swapped.
    const stays = index === 0 && running(block) && !delayMinutes && block.id !== swapId
    if (!stays) {
      const length = running(block) ? Math.max(end - time, 15 * minute) : end - start
      start = freeSlot(busy, index === 0 ? cursor : Math.max(cursor, start), length)
      end = start + length
      if (end > dayEnd) {
        dropped.push(block.id)
        return
      }
      if (start !== startOf(block) || end !== endOf(block)) moves.push({ id: block.id, ...times(start, end) })
    }
    busy.push([start, end])
    cursor = roundUp(end + catchUpGap * minute, 5)
  })
  return { moves, dropped }
}
