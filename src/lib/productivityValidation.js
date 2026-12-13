const limits = {
  task: 200,
  schedule: 160,
  habit: 120,
  goal: 120,
  description: 2000,
}

export function requiredText(value, label, maxLength) {
  const normalized = String(value ?? '').trim()
  if (!normalized) throw new Error(`${label} is required.`)
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`)
  }
  return normalized
}

export function optionalText(value, label = 'Description') {
  const normalized = String(value ?? '').trim()
  if (normalized.length > limits.description) {
    throw new Error(`${label} must be ${limits.description} characters or fewer.`)
  }
  return normalized
}

export function dateTimeOrNull(value, label = 'Date and time') {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw new Error(`${label} is invalid.`)
  return parsed.toISOString()
}

export function validateTask(input) {
  const priority = input.priority ?? 'medium'
  if (!['low', 'medium', 'high'].includes(priority)) {
    throw new Error('Choose a valid task priority.')
  }
  const completed = input.completed ?? false
  if (typeof completed !== 'boolean') throw new Error('Task completion state must be true or false.')
  return {
    title: requiredText(input.title, 'Task title', limits.task),
    description: optionalText(input.description),
    due_at: dateTimeOrNull(input.due_at, 'Task due date'),
    priority,
    completed,
    goal_id: input.goal_id || null,
  }
}

export function validateSchedule(input) {
  const startsAt = dateTimeOrNull(input.starts_at, 'Start time')
  const endsAt = dateTimeOrNull(input.ends_at, 'End time')
  if (!startsAt || !endsAt || new Date(endsAt) <= new Date(startsAt)) {
    throw new Error('Schedule end time must be after its start time.')
  }
  return {
    title: requiredText(input.title, 'Schedule title', limits.schedule),
    description: optionalText(input.description),
    starts_at: startsAt,
    ends_at: endsAt,
    goal_id: input.goal_id || null,
    // Only sent when given, so editing a block keeps what the planner set.
    ...('kind' in input ? { kind: ['focus', 'rest'].includes(input.kind) ? input.kind : 'fixed' } : {}),
    ...('task_id' in input ? { task_id: input.task_id || null } : {}),
    ...('done_at' in input ? { done_at: dateTimeOrNull(input.done_at, 'Done time') } : {}),
  }
}

export function validateHabit(input) {
  const targetValue = Number(input.target_value)
  if (!Number.isFinite(targetValue) || targetValue <= 0) {
    throw new Error('Habit target must be a number greater than zero.')
  }
  const unit = requiredText(input.unit || 'times', 'Habit unit', 32)
  return {
    title: requiredText(input.title, 'Habit name', limits.habit),
    description: optionalText(input.description),
    target_value: targetValue,
    unit,
    archived: false,
    goal_id: input.goal_id || null,
  }
}

export const noteColors = ['yellow', 'pink', 'blue', 'green', 'lavender']

export function validateNote(input) {
  const title = String(input.title ?? '').trim()
  if (title.length > 160) throw new Error('Note title must be 160 characters or fewer.')
  const content = String(input.content ?? '')
  if (content.length > 20000) throw new Error('Notes must be 20,000 characters or fewer.')
  const note = { title, content, pinned: Boolean(input.pinned) }
  if (input.goal_id !== undefined) note.goal_id = input.goal_id || null
  // Sent only when present, so notes keep saving before the color migration runs.
  if (input.color !== undefined) {
    if (!noteColors.includes(input.color)) throw new Error('Choose a valid note color.')
    note.color = input.color
  }
  // Board components (migration 10). Each is sent only when present.
  if (input.kind !== undefined) {
    if (!noteKinds.includes(input.kind)) throw new Error('Choose a valid board item type.')
    note.kind = input.kind
  }
  if (input.mark !== undefined) {
    if (input.mark !== null && !noteMarks.includes(input.mark)) throw new Error('Choose a valid marker.')
    note.mark = input.mark
  }
  if (input.image_path !== undefined) note.image_path = validateImagePath(input.image_path)
  if (input.details !== undefined) note.details = validateNoteDetails(input.details)
  return note
}

export const noteKinds = ['sticky', 'photo', 'clipping', 'person']
export const noteMarks = ['circle', 'cross']

// A storage path ("<user id>/<file>.jpg"), or in the local demo a small
// inline image.
function validateImagePath(value) {
  if (value === null) return null
  const path = String(value)
  if (path.startsWith('data:image/') && path.length <= 400_000) return path
  if (/^[0-9a-f-]{36}\/[\w.-]{1,120}$/i.test(path)) return path
  throw new Error('That photo could not be attached. Try uploading it again.')
}

const detailLimits = { role: 80, contact: 120, source: 120 }

function validateNoteDetails(value) {
  const details = {}
  Object.entries(detailLimits).forEach(([key, limit]) => {
    const text = String(value?.[key] ?? '').trim()
    if (text.length > limit) throw new Error(`${key[0].toUpperCase()}${key.slice(1)} must be ${limit} characters or fewer.`)
    if (text) details[key] = text
  })
  return details
}

// A sticky's place on the Knowledge board; null clears it back to the grid.
export function validateNotePosition(input) {
  const read = (value) => {
    if (value === null) return null
    const number = Math.round(Number(value))
    if (!Number.isFinite(number) || number < 0 || number > 20000) throw new Error('That board position is out of range.')
    return number
  }
  return { board_x: read(input.board_x), board_y: read(input.board_y) }
}

export function validateTransaction(input) {
  if (!['income', 'expense'].includes(input.kind)) throw new Error('Choose income or expense.')
  const amount = Math.round(Number(input.amount) * 100) / 100
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e12) {
    throw new Error('Amount must be a number greater than zero.')
  }
  const occurredOn = String(input.occurred_on ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || Number.isNaN(Date.parse(`${occurredOn}T00:00:00`))) {
    throw new Error('Choose a valid date.')
  }
  const note = String(input.note ?? '').trim()
  if (note.length > 500) throw new Error('Notes must be 500 characters or fewer.')
  return {
    kind: input.kind,
    amount,
    category: requiredText(input.category || 'Other', 'Category', 40),
    note,
    occurred_on: occurredOn,
    goal_id: input.goal_id || null,
  }
}

export function validateGoal(input) {
  const progress = Number(input.progress ?? 0)
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
    throw new Error('Goal progress must be a whole number from 0 to 100.')
  }
  const targetDate = input.target_date || null
  if (targetDate && Number.isNaN(Date.parse(`${targetDate}T00:00:00`))) {
    throw new Error('Goal target date is invalid.')
  }
  const status = input.status || 'active'
  if (!['active', 'completed', 'paused'].includes(status)) {
    throw new Error('Choose a valid goal status.')
  }
  if (status === 'completed' && progress !== 100) {
    throw new Error('Set goal progress to 100% before marking it completed.')
  }
  return {
    title: requiredText(input.title, 'Goal title', limits.goal),
    description: optionalText(input.description),
    target_date: targetDate,
    status,
    progress,
  }
}
