import { getLocalDateKey, overlaps } from '../../lib/dateUtils.js'
import { expandWeekly } from '../../lib/recurrence.js'

const createActions = {
  task: 'createTask',
  schedule: 'createSchedule',
  habit: 'createHabit',
  goal: 'createGoal',
  transaction: 'createTransaction',
  note: 'createNote',
}

export function toPendingActions(actions) {
  return (actions ?? []).map((action) => ({ ...action, id: crypto.randomUUID(), status: 'pending' }))
}

// Existing events that any occurrence of a proposed block would overlap.
export function findConflicts(action, schedules) {
  if (action.type !== 'schedule') return []
  const occurrences = expandWeekly(action.data, action.data.repeat_weeks)
  return schedules.filter((event) => occurrences.some((item) =>
    overlaps(item.starts_at, item.ends_at, event.starts_at, event.ends_at)))
}

export function saveProposal(productivity, { type, data }) {
  const create = createActions[type]
  if (!create) throw new Error('This suggestion type is not supported.')
  const input = type === 'transaction'
    ? { ...data, occurred_on: data.occurred_on || getLocalDateKey() }
    : data
  return productivity[create](input)
}
