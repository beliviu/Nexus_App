import { formatClock, getLocalDateKey } from '../../lib/dateUtils.js'

const soonWindow = 60 * 60 * 1000
const habitReminderHour = 18

export function buildNotifications({ tasks, schedules, habits, habit_logs: logs }, now = new Date()) {
  const today = getLocalDateKey(now)
  const items = []

  schedules
    .filter((event) => {
      const startsIn = new Date(event.starts_at) - now
      return startsIn >= 0 && startsIn <= soonWindow
    })
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))
    .forEach((event) => items.push({
      id: `soon-${event.id}`,
      title: event.title,
      detail: `Starts at ${formatClock(event.starts_at)}`,
      to: `/planner?date=${getLocalDateKey(new Date(event.starts_at))}`,
    }))

  tasks
    .filter((task) => !task.completed && task.due_at && getLocalDateKey(new Date(task.due_at)) <= today)
    .sort((left, right) => new Date(left.due_at) - new Date(right.due_at))
    .forEach((task) => items.push({
      id: `task-${task.id}`,
      title: task.title,
      detail: new Date(task.due_at) < now ? 'Still open from earlier' : `Due today at ${formatClock(task.due_at)}`,
      to: `/planner?date=${today}`,
    }))

  if (now.getHours() >= habitReminderHour) {
    const doneToday = new Set(logs.filter((log) => log.log_date === today && log.completed).map((log) => log.habit_id))
    habits
      .filter((habit) => !doneToday.has(habit.id))
      .forEach((habit) => items.push({
        id: `habit-${habit.id}`,
        title: habit.title,
        detail: 'Still time for this today',
        to: '/growth',
      }))
  }

  return items
}
