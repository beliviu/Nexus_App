import { getLocalProductivityData, updateLocalProductivityData } from './localStore.js'
import { getSupabaseClient, supabaseConfigState } from '../supabase/client.js'
import {
  validateGoal,
  validateHabit,
  validateNote,
  validateNotePosition,
  validateSchedule,
  validateTask,
  validateTransaction,
} from '../../lib/productivityValidation.js'
import { expandWeekly } from '../../lib/recurrence.js'

async function requireSupabaseUser(userId) {
  if (!userId) throw new Error('Sign in before saving productivity data.')
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured. Check your environment settings.')
  return client
}

function throwOnSupabaseError(error, operation) {
  if (error) throw new Error(`${operation} failed: ${error.message}`)
}

function createId() {
  return crypto.randomUUID()
}

export function getProductivityMode() {
  return supabaseConfigState
}

export async function loadProductivityData(userId) {
  if (supabaseConfigState === 'demo') return getLocalProductivityData()
  if (supabaseConfigState === 'incomplete') {
    throw new Error('Supabase setup is incomplete. Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }
  const client = await requireSupabaseUser(userId)

  const results = await Promise.all([
    // Newest first so the row limit trims old history; views sort for display.
    client.from('tasks').select('*').order('created_at', { ascending: false }).limit(500),
    client.from('schedules').select('*').order('starts_at', { ascending: false }).limit(500),
    client.from('habits').select('*').eq('archived', false).order('created_at', { ascending: true }).limit(100),
    client.from('habit_logs').select('*').gte('log_date', getRecentDate()).order('log_date', { ascending: false }).limit(3000),
    client.from('goals').select('*').order('target_date', { ascending: true, nullsFirst: false }).limit(100),
  ])
  const names = ['Tasks', 'Schedules', 'Habits', 'Habit logs', 'Goals']
  results.forEach((result, index) => throwOnSupabaseError(result.error, `Loading ${names[index].toLowerCase()}`))

  // Knowledge and Finance load separately so a missing migration does not
  // take down the rest of the app.
  const [notesResult, transactionsResult] = await Promise.all([
    client.from('notes').select('*').order('updated_at', { ascending: false }).limit(500),
    client.from('finance_transactions').select('*').order('occurred_on', { ascending: false }).limit(2000),
  ])
  const warning = notesResult.error || transactionsResult.error
    ? 'Knowledge and Finance could not load. Apply the latest database migration (npx supabase db push --remote), then refresh.'
    : ''

  return {
    tasks: results[0].data ?? [],
    schedules: results[1].data ?? [],
    habits: results[2].data ?? [],
    habit_logs: results[3].data ?? [],
    goals: results[4].data ?? [],
    notes: notesResult.data ?? [],
    transactions: transactionsResult.data ?? [],
    warning,
  }
}

function getRecentDate() {
  const date = new Date()
  date.setDate(date.getDate() - 90)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// Mirrors the database triggers for updated_at and tasks.completed_at.
function withCompletionTime(collection, input, previous) {
  const record = { ...input, updated_at: new Date().toISOString() }
  if (collection !== 'tasks') return record
  if (!record.completed) return { ...record, completed_at: null }
  return {
    ...record,
    completed_at: previous?.completed ? previous.completed_at ?? null : new Date().toISOString(),
  }
}

function addLocalRecord(collection, input) {
  const record = withCompletionTime(collection, { id: createId(), created_at: new Date().toISOString(), ...input })
  updateLocalProductivityData((data) => ({
    ...data,
    [collection]: [...data[collection], record],
  }))
  return record
}

function updateLocalRecord(collection, id, updates) {
  let updatedRecord
  updateLocalProductivityData((data) => ({
    ...data,
    [collection]: data[collection].map((record) => {
      if (record.id !== id) return record
      updatedRecord = withCompletionTime(collection, { ...record, ...updates }, record)
      // Like the notes trigger: moving a sticky is not an edit.
      if (collection === 'notes' && !['title', 'content', 'pinned', 'color'].some((field) => field in updates)) {
        updatedRecord.updated_at = record.updated_at
      }
      return updatedRecord
    }),
  }))
  if (!updatedRecord) throw new Error('That item could not be found. Refresh and try again.')
  return updatedRecord
}

function deleteLocalRecord(collection, id) {
  let found = false
  updateLocalProductivityData((data) => {
    const records = data[collection].filter((record) => {
      if (record.id === id) found = true
      return record.id !== id
    })
    const nextData = { ...data, [collection]: records }
    if (collection === 'goals') {
      ;['tasks', 'schedules', 'habits', 'notes', 'transactions'].forEach((name) => {
        nextData[name] = data[name].map((record) =>
          record.goal_id === id ? { ...record, goal_id: null } : record,
        )
      })
    }
    if (collection === 'habits') {
      nextData.habit_logs = data.habit_logs.filter((log) => log.habit_id !== id)
    }
    return nextData
  })
  if (!found) throw new Error('That item could not be found. Refresh and try again.')
}

async function insertRecord(table, collection, input, userId) {
  if (supabaseConfigState === 'demo') return addLocalRecord(collection, input)
  const client = await requireSupabaseUser(userId)
  const { data, error } = await client
    .from(table)
    .insert({ ...input, user_id: userId })
    .select()
    .single()
  throwOnSupabaseError(error, `Creating ${collection.replaceAll('_', ' ')}`)
  return data
}

async function updateRecord(table, collection, id, input, userId) {
  if (supabaseConfigState === 'demo') return updateLocalRecord(collection, id, input)
  const client = await requireSupabaseUser(userId)
  const { data, error } = await client
    .from(table)
    .update(input)
    .eq('id', id)
    .select()
    .single()
  throwOnSupabaseError(error, `Updating ${collection.replaceAll('_', ' ')}`)
  return data
}

async function deleteRecord(table, collection, id, userId) {
  if (supabaseConfigState === 'demo') return deleteLocalRecord(collection, id)
  const client = await requireSupabaseUser(userId)
  const { data, error } = await client.from(table).delete().eq('id', id).select('id').single()
  throwOnSupabaseError(error, `Deleting ${collection.replaceAll('_', ' ')}`)
  if (!data) throw new Error(`Deleting ${collection.replaceAll('_', ' ')} failed: no matching record was found.`)
}

export function createTask(input, userId) {
  return insertRecord('tasks', 'tasks', validateTask(input), userId)
}

export function updateTask(id, updates, userId) {
  if (Object.keys(updates).length === 1 && typeof updates.completed === 'boolean') {
    return updateRecord('tasks', 'tasks', id, { completed: updates.completed }, userId)
  }
  // How long a task takes, remembered from the day planner.
  if (Object.keys(updates).length === 1 && Number.isInteger(updates.estimated_minutes)) {
    return updateRecord('tasks', 'tasks', id, { estimated_minutes: updates.estimated_minutes }, userId)
  }
  const task = validateTask(updates)
  if (typeof updates.completed !== 'boolean') {
    throw new Error('Task completion state must be true or false.')
  }
  return updateRecord('tasks', 'tasks', id, { ...task, completed: updates.completed }, userId)
}

export function removeTask(id, userId) {
  return deleteRecord('tasks', 'tasks', id, userId)
}

export async function createSchedule(input, userId) {
  const events = expandWeekly(validateSchedule(input), input.repeat_weeks)
  // A single event needs no series id, so it saves even before that migration.
  if (events.length === 1) return insertRecord('schedules', 'schedules', events[0], userId)

  const seriesId = createId()
  const rows = events.map((event) => ({ ...event, series_id: seriesId }))
  if (supabaseConfigState === 'demo') return rows.map((row) => addLocalRecord('schedules', row))[0]
  const client = await requireSupabaseUser(userId)
  // One insert statement, so the whole series is saved or none of it.
  const { data, error } = await client
    .from('schedules')
    .insert(rows.map((row) => ({ ...row, user_id: userId })))
    .select()
  throwOnSupabaseError(error, 'Creating weekly schedule')
  return data[0]
}

export async function removeScheduleSeries(seriesId, userId) {
  if (!seriesId) throw new Error('That event is not part of a weekly series.')
  if (supabaseConfigState === 'demo') {
    updateLocalProductivityData((data) => ({
      ...data,
      schedules: data.schedules.filter((event) => event.series_id !== seriesId),
    }))
    return
  }
  const client = await requireSupabaseUser(userId)
  const { error } = await client.from('schedules').delete().eq('series_id', seriesId)
  throwOnSupabaseError(error, 'Deleting weekly schedule')
}

export function updateSchedule(id, input, userId) {
  return updateRecord('schedules', 'schedules', id, validateSchedule(input), userId)
}

export function removeSchedule(id, userId) {
  return deleteRecord('schedules', 'schedules', id, userId)
}

export function createHabit(input, userId) {
  return insertRecord('habits', 'habits', validateHabit(input), userId)
}

export function updateHabit(id, input, userId) {
  return updateRecord('habits', 'habits', id, validateHabit(input), userId)
}

export async function saveHabitLog(input, userId) {
  const logDate = String(input.log_date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate) || Number.isNaN(Date.parse(`${logDate}T00:00:00`))) {
    throw new Error('Habit log date is invalid.')
  }
  const value = Number(input.value)
  if (!Number.isFinite(value) || value < 0) throw new Error('Habit progress cannot be negative.')
  if (typeof input.completed !== 'boolean') throw new Error('Habit completion state must be true or false.')
  const record = {
    habit_id: requiredHabitId(input.habit_id),
    log_date: logDate,
    value,
    completed: input.completed,
  }

  if (supabaseConfigState === 'demo') {
    let updatedLog
    updateLocalProductivityData((data) => {
      const existing = data.habit_logs.find((log) =>
        log.habit_id === record.habit_id && log.log_date === record.log_date,
      )
      updatedLog = existing
        ? { ...existing, ...record }
        : { id: createId(), ...record }
      return {
        ...data,
        habit_logs: existing
          ? data.habit_logs.map((log) => log.id === existing.id ? updatedLog : log)
          : [...data.habit_logs, updatedLog],
      }
    })
    return updatedLog
  }

  const client = await requireSupabaseUser(userId)
  const { data, error } = await client
    .from('habit_logs')
    .upsert({ ...record, user_id: userId }, { onConflict: 'habit_id,log_date' })
    .select()
    .single()
  throwOnSupabaseError(error, 'Saving habit progress')
  return data
}

function requiredHabitId(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Choose a habit to update.')
  return value
}

export function removeHabit(id, userId) {
  return deleteRecord('habits', 'habits', id, userId)
}

export function createGoal(input, userId) {
  return insertRecord('goals', 'goals', validateGoal(input), userId)
}

export function updateGoal(id, input, userId) {
  return updateRecord('goals', 'goals', id, validateGoal(input), userId)
}

export function removeGoal(id, userId) {
  return deleteRecord('goals', 'goals', id, userId)
}


export function createNote(input, userId) {
  return insertRecord('notes', 'notes', validateNote(input), userId)
}

export function updateNote(id, input, userId) {
  return updateRecord('notes', 'notes', id, validateNote(input), userId)
}

// Moves stickies on the board. Only the position is written, so a move
// never counts as an edit of the note.
export async function moveNotes(moves, userId) {
  const updates = moves.map(({ id, ...position }) => ({ id, position: validateNotePosition(position) }))
  if (supabaseConfigState === 'demo') return updates.map(({ id, position }) => updateLocalRecord('notes', id, position))
  const client = await requireSupabaseUser(userId)
  const results = await Promise.all(updates.map(({ id, position }) =>
    client.from('notes').update(position).eq('id', id).select('id').single()))
  results.forEach(({ error }) => throwOnSupabaseError(error, 'Moving notes'))
  return results.map(({ data }) => data)
}

export function removeNote(id, userId) {
  return deleteRecord('notes', 'notes', id, userId)
}

export function createTransaction(input, userId) {
  return insertRecord('finance_transactions', 'transactions', validateTransaction(input), userId)
}

export function updateTransaction(id, input, userId) {
  return updateRecord('finance_transactions', 'transactions', id, validateTransaction(input), userId)
}

export function removeTransaction(id, userId) {
  return deleteRecord('finance_transactions', 'transactions', id, userId)
}

const assistantActions = {
  task: { table: 'tasks', collection: 'tasks', validate: validateTask },
  schedule: { table: 'schedules', collection: 'schedules', validate: validateSchedule },
  habit: { table: 'habits', collection: 'habits', validate: validateHabit },
  goal: { table: 'goals', collection: 'goals', validate: validateGoal },
  transaction: { table: 'finance_transactions', collection: 'transactions', validate: validateTransaction },
  note: { table: 'notes', collection: 'notes', validate: validateNote },
}

export async function applyAssistantUpdate(entity, id, changes, expectedUpdatedAt, userId) {
  const action = assistantActions[entity]
  if (!action) throw new Error('That record type cannot be updated by NEXUS.')
  if (!expectedUpdatedAt) throw new Error('The preview is missing its record version. Ask NEXUS to prepare it again.')

  if (supabaseConfigState === 'demo') {
    const records = getLocalProductivityData()[action.collection]
    const current = records.find((record) => record.id === id)
    if (!current) throw new Error('That item could not be found. Refresh and try again.')
    if (current.updated_at !== expectedUpdatedAt) {
      throw new Error('This item changed after NEXUS prepared the preview. Refresh and ask again.')
    }
    return updateLocalRecord(action.collection, id, action.validate({ ...current, ...changes }))
  }

  const client = await requireSupabaseUser(userId)
  const { data: current, error: readError } = await client
    .from(action.table)
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle()
  throwOnSupabaseError(readError, 'Checking the record before applying the proposal')
  if (!current) throw new Error('That item could not be found. Refresh and try again.')
  if (current.updated_at !== expectedUpdatedAt) {
    throw new Error('This item changed after NEXUS prepared the preview. Refresh and ask again.')
  }

  const updates = action.validate({ ...current, ...changes })
  const { data, error } = await client
    .from(action.table)
    .update(updates)
    .eq('id', id)
    .eq('user_id', userId)
    .eq('updated_at', expectedUpdatedAt)
    .select()
    .maybeSingle()
  throwOnSupabaseError(error, 'Applying the approved proposal')
  if (!data) throw new Error('This item changed while the proposal was being applied. Refresh and ask again.')
  return data
}

export async function applyAssistantDelete(entity, id, expectedUpdatedAt, userId) {
  const action = assistantActions[entity]
  if (!action) throw new Error('That record type cannot be deleted by NEXUS.')
  if (!expectedUpdatedAt) throw new Error('The preview is missing its record version. Ask NEXUS to prepare it again.')

  if (supabaseConfigState === 'demo') {
    const current = getLocalProductivityData()[action.collection].find((record) => record.id === id)
    if (!current) throw new Error('That item could not be found. Refresh and try again.')
    if (current.updated_at !== expectedUpdatedAt) {
      throw new Error('This item changed after NEXUS prepared the preview. Refresh and ask again.')
    }
    return deleteLocalRecord(action.collection, id)
  }

  const client = await requireSupabaseUser(userId)
  const { data, error } = await client
    .from(action.table)
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .eq('updated_at', expectedUpdatedAt)
    .select('id')
    .maybeSingle()
  throwOnSupabaseError(error, 'Applying the approved deletion')
  if (!data) throw new Error('This item changed or was deleted after NEXUS prepared the preview. Refresh and ask again.')
}
