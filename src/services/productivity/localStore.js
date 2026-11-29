import { getLocalDateKey } from '../../lib/dateUtils.js'

const STORAGE_KEY = 'nexus-productivity-demo-v1'

function localDateTime(hour, minute) {
  const date = new Date()
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

function makeSeedData() {
  const today = getLocalDateKey()

  return {
    tasks: [
      { id: 'demo-task-1', title: 'Review biology lecture notes', description: '', due_at: localDateTime(9, 30), priority: 'high', completed: false, goal_id: null },
      { id: 'demo-task-2', title: 'Send project update to Maya', description: '', due_at: localDateTime(11, 0), priority: 'medium', completed: false, goal_id: null },
      { id: 'demo-task-3', title: 'Read 20 pages', description: '', due_at: localDateTime(15, 30), priority: 'low', completed: true, completed_at: new Date().toISOString(), goal_id: null },
    ],
    schedules: [
      { id: 'demo-schedule-1', title: 'Deep work · Biology', description: 'Study block', starts_at: localDateTime(9, 0), ends_at: localDateTime(10, 30) },
      { id: 'demo-schedule-2', title: 'Project check-in', description: 'With Maya', starts_at: localDateTime(11, 0), ends_at: localDateTime(11, 30) },
      { id: 'demo-schedule-3', title: 'Gym session', description: 'Strength training', starts_at: localDateTime(14, 30), ends_at: localDateTime(15, 30) },
    ],
    habits: [
      { id: 'demo-habit-water', title: 'Drink 2L water', description: '', target_value: 2, unit: 'liters', archived: false },
      { id: 'demo-habit-reading', title: 'Read for 20 min', description: '', target_value: 20, unit: 'minutes', archived: false },
      { id: 'demo-habit-movement', title: 'Move your body', description: '', target_value: 30, unit: 'minutes', archived: false },
    ],
    habit_logs: [
      { id: 'demo-log-water', habit_id: 'demo-habit-water', log_date: today, value: 1.2, completed: false },
      { id: 'demo-log-reading', habit_id: 'demo-habit-reading', log_date: today, value: 20, completed: true },
    ],
    goals: [
      { id: 'demo-goal-1', title: 'Finish the semester strong', description: 'Keep your study rhythm consistent through December.', target_date: `${today.slice(0, 4)}-12-18`, status: 'active', progress: 68 },
    ],
    notes: makeSeedNotes(),
    transactions: makeSeedTransactions(today),
  }
}

function makeSeedNotes() {
  const now = new Date().toISOString()
  return [
    { id: 'demo-note-1', title: 'Biology: cell respiration', content: 'Glycolysis → Krebs cycle → electron transport chain.\n\nReview the ATP yield of each stage before Friday.', pinned: true, created_at: now, updated_at: now },
    { id: 'demo-note-2', title: 'Ideas for the project', content: '- Weekly review ritual\n- Calm reminders instead of streak pressure', pinned: false, created_at: now, updated_at: now },
  ]
}

function makeSeedTransactions(today) {
  const month = today.slice(0, 8)
  return [
    { id: 'demo-tx-1', kind: 'income', amount: 3500000, category: 'Allowance', note: '', occurred_on: `${month}01` },
    { id: 'demo-tx-2', kind: 'expense', amount: 450000, category: 'Food', note: 'Groceries', occurred_on: `${month}03` },
    { id: 'demo-tx-3', kind: 'expense', amount: 150000, category: 'Transport', note: '', occurred_on: `${month}05` },
    { id: 'demo-tx-4', kind: 'expense', amount: 95000, category: 'Books', note: 'Biology workbook', occurred_on: today },
  ]
}

function validateData(data) {
  const collections = ['tasks', 'schedules', 'habits', 'habit_logs', 'goals']
  if (!data || collections.some((collection) => !Array.isArray(data[collection]))) {
    throw new Error('Local demo data is invalid. Clear this site’s local storage to restart the demo.')
  }
  return {
    ...data,
    // Added later; older demo data in this browser does not have them yet.
    notes: Array.isArray(data.notes) ? data.notes : makeSeedNotes(),
    transactions: Array.isArray(data.transactions) ? data.transactions : makeSeedTransactions(getLocalDateKey()),
    tasks: data.tasks.map((task) => ({
      ...task,
      description: task.description ?? '',
      due_at: task.due_at ?? null,
      priority: task.priority ?? 'medium',
      completed: task.completed ?? false,
      goal_id: task.goal_id ?? null,
    })),
    schedules: data.schedules.map((event) => ({
      ...event,
      description: event.description ?? '',
    })),
    habits: data.habits.map((habit) => ({
      ...habit,
      description: habit.description ?? '',
      archived: habit.archived ?? false,
    })),
    goals: data.goals.map((goal) => ({
      ...goal,
      description: goal.description ?? '',
      progress: goal.progress ?? 0,
    })),
  }
}

function readData() {
  let serialized
  try {
    serialized = window.localStorage.getItem(STORAGE_KEY)
  } catch (error) {
    throw new Error(`Local demo storage is unavailable: ${error.message}`)
  }

  if (!serialized) {
    const seed = makeSeedData()
    writeData(seed)
    return seed
  }

  try {
    return validateData(JSON.parse(serialized))
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('Local demo data could not be read. Clear this site’s local storage to restart the demo.')
    }
    throw error
  }
}

function writeData(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (error) {
    throw new Error(`Could not save local demo data: ${error.message}`)
  }
}

export function getLocalProductivityData() {
  return readData()
}

export function updateLocalProductivityData(update) {
  const data = readData()
  const updatedData = update(data) ?? data
  writeData(updatedData)
  return updatedData
}
