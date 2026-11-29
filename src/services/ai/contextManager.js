import { getLocalDateKey } from '../../lib/dateUtils.js'

function formatTask(task) {
  return `“${task.title}” (${task.priority} priority)`
}

export function createLocalFallback(message, data) {
  const lowerMessage = message.toLocaleLowerCase()
  const today = getLocalDateKey()

  if (/\b(habit|habits|routine|routines|kebiasaan|streak)\b/.test(lowerMessage)) {
    const completed = data.habits.filter((habit) =>
      data.habit_logs.some((log) =>
        log.habit_id === habit.id && log.log_date === today && log.completed,
      ),
    ).length
    return `Local-only guidance (no AI was used): ${completed} of ${data.habits.length} habits are marked complete today. Open Growth to update progress.`
  }

  if (/\b(goal|goals|target|targets|objective|objectives|tujuan)\b/.test(lowerMessage)) {
    const activeGoals = data.goals.filter((goal) => goal.status === 'active')
    const firstGoal = activeGoals[0]
    return firstGoal
      ? `Local-only guidance (no AI was used): you have ${activeGoals.length} active goal${activeGoals.length === 1 ? '' : 's'}. “${firstGoal.title}” is at ${firstGoal.progress}% progress. Review it in Growth and choose one concrete next step.`
      : 'Local-only guidance (no AI was used): there are no active goals yet. Add a goal in Growth, then break it into planner tasks.'
  }

  if (/\b(schedule|calendar|agenda|planner|plan|time|today|tomorrow|week|jadwal|rencana|hari)\b/.test(lowerMessage)) {
    const upcoming = data.schedules
      .filter((event) => new Date(event.ends_at) >= new Date())
      .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))[0]
    return upcoming
      ? `Local-only guidance (no AI was used): your next scheduled block is “${upcoming.title}”. Check Planner for the full day and leave room around that commitment.`
      : 'Local-only guidance (no AI was used): there are no upcoming schedule blocks in your loaded planner data. Add a time block in Planner before committing to more.'
  }

  const openTasks = data.tasks.filter((task) => !task.completed)
  const highestPriority = openTasks.find((task) => task.priority === 'high') ?? openTasks[0]
  return highestPriority
    ? `Local-only guidance (no AI was used): you have ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'}. A reasonable next step is ${formatTask(highestPriority)}. Confirm your available time in Planner before scheduling it.`
    : 'Local-only guidance (no AI was used): there are no open tasks in your loaded data. Add one in Planner, or review your goals in Growth.'
}
