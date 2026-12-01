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

// Replies from a function without saved blocks only carry `actions`.
export function toProposalBlocks(actions) {
  return (actions ?? []).map((proposal) => ({ type: 'proposal', id: crypto.randomUUID(), status: 'pending', proposal }))
}

const staleAfter = 7 * 24 * 60 * 60 * 1000

// A pending proposal stops being offered once its time has passed or it is a
// week old. Editing the time makes it current again.
export function isExpired(action, createdAt, now = new Date()) {
  if (action.status !== 'pending') return false
  if (createdAt && now - new Date(createdAt) > staleAfter) return true
  if (action.type === 'schedule') return new Date(action.data.starts_at) < now
  if (action.type === 'task' && action.data.due_at) return new Date(action.data.due_at) < now
  return false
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
