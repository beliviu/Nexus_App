import { getLocalDateKey, overlaps } from '../../lib/dateUtils.js'
import { expandWeekly } from '../../lib/recurrence.js'
import { createAssistantMemory } from '../../services/ai/memoryService.js'

const createActions = {
  task: 'createTask',
  schedule: 'createSchedule',
  habit: 'createHabit',
  goal: 'createGoal',
  transaction: 'createTransaction',
  note: 'createNote',
}
const updateActions = {
  task: 'applyAssistantUpdate',
  schedule: 'applyAssistantUpdate',
  habit: 'applyAssistantUpdate',
  goal: 'applyAssistantUpdate',
  transaction: 'applyAssistantUpdate',
  note: 'applyAssistantUpdate',
}
const deleteActions = {
  task: 'applyAssistantDelete',
  schedule: 'applyAssistantDelete',
  habit: 'applyAssistantDelete',
  goal: 'applyAssistantDelete',
  transaction: 'applyAssistantDelete',
  note: 'applyAssistantDelete',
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
  if (action.type === 'update' && action.entity === 'schedule') {
    const startsAt = 'starts_at' in action.data ? action.data.starts_at : action.before.starts_at
    return Boolean(startsAt && new Date(startsAt) < now)
  }
  if (action.type === 'update' && action.entity === 'task') {
    const dueAt = 'due_at' in action.data ? action.data.due_at : action.before.due_at
    return Boolean(dueAt && new Date(dueAt) < now)
  }
  return false
}

// Existing events that any occurrence of a proposed block would overlap.
export function findConflicts(action, schedules) {
  if (action.type !== 'schedule') return []
  const occurrences = expandWeekly(action.data, action.data.repeat_weeks)
  return schedules.filter((event) => occurrences.some((item) =>
    overlaps(item.starts_at, item.ends_at, event.starts_at, event.ends_at)))
}

export function saveProposal(productivity, { type, data }, { userId, mode } = {}) {
  if (type === 'memory') return createAssistantMemory(data, userId, mode)
  const create = createActions[type]
  if (!create) throw new Error('This suggestion type is not supported.')
  const input = type === 'transaction'
    ? { ...data, occurred_on: data.occurred_on || getLocalDateKey() }
    : data
  return productivity[create](input)
}

export function applyProposal(productivity, action) {
  if (action.type === 'update') {
    const apply = updateActions[action.entity]
    if (!apply) throw new Error('This change type is not supported.')
    return productivity[apply](action.entity, action.targetId, action.data, action.expectedUpdatedAt)
  }
  if (action.type === 'delete') {
    const apply = deleteActions[action.entity]
    if (!apply) throw new Error('This deletion type is not supported.')
    return productivity[apply](action.entity, action.targetId, action.expectedUpdatedAt)
  }
  throw new Error('This proposal is not an update or deletion.')
}
