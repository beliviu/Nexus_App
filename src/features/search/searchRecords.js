import { formatClock, formatDate, getLocalDateKey } from '../../lib/dateUtils.js'

const maxResults = 20

function plannerLink(value) {
  return value ? `/planner?date=${getLocalDateKey(new Date(value))}` : '/planner'
}

export function searchRecords({ tasks, schedules, habits, goals, notes }, query) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const matches = (record) => {
    const text = `${record.title} ${record.description ?? ''}`.toLocaleLowerCase()
    return words.every((word) => text.includes(word))
  }
  const shortDate = (value) => formatDate(value, { month: 'short', day: 'numeric' })

  return [
    ...tasks.filter(matches).map((task) => ({
      id: `task-${task.id}`,
      kind: 'Task',
      title: task.title,
      detail: [task.completed ? 'Done' : 'Open', task.due_at && shortDate(task.due_at)].filter(Boolean).join(' · '),
      to: plannerLink(task.due_at),
    })),
    ...schedules.filter(matches).map((event) => ({
      id: `schedule-${event.id}`,
      kind: 'Schedule',
      title: event.title,
      detail: `${shortDate(event.starts_at)} · ${formatClock(event.starts_at)}`,
      to: plannerLink(event.starts_at),
    })),
    ...habits.filter(matches).map((habit) => ({
      id: `habit-${habit.id}`,
      kind: 'Habit',
      title: habit.title,
      detail: `${habit.target_value} ${habit.unit} daily`,
      to: '/growth',
    })),
    ...goals.filter(matches).map((goal) => ({
      id: `goal-${goal.id}`,
      kind: 'Goal',
      title: goal.title,
      detail: `${goal.status} · ${goal.progress}%`,
      to: '/growth',
    })),
    ...(notes ?? []).filter((note) => matches({ title: note.title, description: note.content })).map((note) => ({
      id: `note-${note.id}`,
      kind: 'Note',
      title: note.title || 'Untitled',
      detail: note.content.split('\n').find((line) => line.trim())?.slice(0, 60) ?? '',
      to: '/knowledge',
    })),
  ].slice(0, maxResults)
}
