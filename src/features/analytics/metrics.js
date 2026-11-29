import { getLocalDateKey } from '../../lib/dateUtils.js'

function addDays(date, amount) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() + amount)
  return result
}

function dayRange(start, length) {
  return Array.from({ length }, (_, index) => addDays(start, index))
}

export function completedPerDay(tasks, now = new Date(), length = 14) {
  const counts = new Map()
  tasks.forEach((task) => {
    if (!task.completed || !task.completed_at) return
    const key = getLocalDateKey(new Date(task.completed_at))
    counts.set(key, (counts.get(key) ?? 0) + 1)
  })
  return dayRange(addDays(now, 1 - length), length).map((date) => {
    const key = getLocalDateKey(date)
    return { key, date, value: counts.get(key) ?? 0 }
  })
}

export function openTasksByPriority(tasks, now = new Date()) {
  return ['high', 'medium', 'low'].map((priority) => {
    const open = tasks.filter((task) => !task.completed && task.priority === priority)
    return {
      priority,
      open: open.length,
      overdue: open.filter((task) => task.due_at && new Date(task.due_at) < now).length,
    }
  })
}

// Share of days with a completed log, counted from the habit's first day in the window.
export function habitConsistency(habits, logs, now = new Date(), length = 30) {
  const today = getLocalDateKey(now)
  const windowStart = getLocalDateKey(addDays(now, 1 - length))
  return habits.map((habit) => {
    const completedDates = logs
      .filter((log) => log.habit_id === habit.id && log.completed && log.log_date >= windowStart && log.log_date <= today)
      .map((log) => log.log_date)
    const knownDates = [...completedDates, habit.created_at ? getLocalDateKey(new Date(habit.created_at)) : windowStart]
    const earliest = knownDates.sort()[0]
    const firstDay = earliest > windowStart ? earliest : windowStart
    const trackedDays = Math.max(1, dayRange(addDays(now, 1 - length), length)
      .filter((date) => getLocalDateKey(date) >= firstDay).length)
    const completedDays = new Set(completedDates).size
    return {
      id: habit.id,
      title: habit.title,
      completedDays,
      trackedDays,
      percent: Math.round((completedDays / trackedDays) * 100),
    }
  })
}

// Overlapping blocks are merged so a double-booked hour counts once.
export function scheduledHoursPerDay(schedules, now = new Date(), length = 7) {
  return dayRange(now, length).map((date) => {
    const dayStart = date.getTime()
    const dayEnd = addDays(date, 1).getTime()
    const blocks = schedules
      .map((event) => [
        Math.max(dayStart, new Date(event.starts_at).getTime()),
        Math.min(dayEnd, new Date(event.ends_at).getTime()),
      ])
      .filter(([start, end]) => end > start)
      .sort((left, right) => left[0] - right[0])
    let covered = 0
    let coveredUntil = dayStart
    blocks.forEach(([start, end]) => {
      covered += Math.max(0, end - Math.max(start, coveredUntil))
      coveredUntil = Math.max(coveredUntil, end)
    })
    return { key: getLocalDateKey(date), date, value: Math.round((covered / 3_600_000) * 10) / 10 }
  })
}

// Consecutive days with at least one completed habit. Today only counts once
// something is done, so an unfinished morning does not break the streak.
export function habitStreak(logs, now = new Date()) {
  const doneDays = new Set(logs.filter((log) => log.completed).map((log) => log.log_date))
  let cursor = addDays(now, doneDays.has(getLocalDateKey(now)) ? 0 : -1)
  let streak = 0
  while (doneDays.has(getLocalDateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function currentWeek(now = new Date()) {
  const offset = (now.getDay() + 6) % 7
  return dayRange(addDays(now, -offset), 7)
}

export function streakForHabit(habitId, logs, now = new Date()) {
  return habitStreak(logs.filter((log) => log.habit_id === habitId), now)
}

// Monday-aligned weeks ending with the current week, oldest first.
export function habitHeatmap(habits, logs, now = new Date(), weeks = 12) {
  const start = addDays(currentWeek(now)[0], -7 * (weeks - 1))
  const today = getLocalDateKey(now)
  const habitIds = new Set(habits.map((habit) => habit.id))
  const doneByDay = new Map()
  logs.forEach((log) => {
    if (!log.completed || !habitIds.has(log.habit_id)) return
    doneByDay.set(log.log_date, (doneByDay.get(log.log_date) ?? 0) + 1)
  })
  return Array.from({ length: weeks }, (_, week) => dayRange(addDays(start, week * 7), 7).map((date) => {
    const key = getLocalDateKey(date)
    const done = doneByDay.get(key) ?? 0
    return { key, date, done, future: key > today, ratio: habits.length ? done / habits.length : 0 }
  }))
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0)
}

// The last seven days, including today, compared with the seven before them.
export function weeklyReview({ tasks, schedules, habits, habit_logs: logs, transactions }, now = new Date()) {
  const start = getLocalDateKey(addDays(now, -6))
  const previousStart = getLocalDateKey(addDays(now, -13))
  const today = getLocalDateKey(now)
  const inCurrent = (key) => key >= start && key <= today
  const inPrevious = (key) => key >= previousStart && key < start

  const completions = completedPerDay(tasks, now, 14).map((point) => point.value)
  const hours = scheduledHoursPerDay(schedules, addDays(now, -13), 14).map((point) => point.value)
  const habitIds = new Set(habits.map((habit) => habit.id))
  const checkIns = (within) => logs
    .filter((log) => log.completed && habitIds.has(log.habit_id) && within(log.log_date)).length
  const habitRate = (within) => (habits.length ? Math.round((checkIns(within) / (habits.length * 7)) * 100) : 0)
  const expenses = (within) => transactions.filter((item) => item.kind === 'expense' && within(item.occurred_on))
  const spentOn = (items) => sum(items.map((item) => Number(item.amount)))
  const oneDecimal = (value) => Math.round(value * 10) / 10

  const metrics = {
    tasks: { current: sum(completions.slice(7)), previous: sum(completions.slice(0, 7)) },
    hours: { current: oneDecimal(sum(hours.slice(7))), previous: oneDecimal(sum(hours.slice(0, 7))) },
    habits: { current: habitRate(inCurrent), previous: habitRate(inPrevious) },
    spending: { current: spentOn(expenses(inCurrent)), previous: spentOn(expenses(inPrevious)) },
  }

  const suggestions = []
  const pastDue = tasks.filter((task) => !task.completed && task.due_at && new Date(task.due_at) < now).length
  if (pastDue) {
    const subject = pastDue === 1 ? 'task is' : 'tasks are'
    suggestions.push(`${pastDue} ${subject} past due. Finish, reschedule, or drop ${pastDue === 1 ? 'it' : 'them'} so the list stays honest.`)
  }
  const { current: spent, previous: spentBefore } = metrics.spending
  if (spentBefore > 0 && spent >= spentBefore * 1.2) {
    const byCategory = expenses(inCurrent).reduce((totals, item) => (
      { ...totals, [item.category]: (totals[item.category] ?? 0) + Number(item.amount) }
    ), {})
    const [category] = Object.entries(byCategory).sort((left, right) => right[1] - left[1])[0]
    suggestions.push(`Spending is up ${Math.round(((spent - spentBefore) / spentBefore) * 100)}% from the week before, mostly ${category}.`)
  }
  const weakest = habits
    .map((habit) => ({
      title: habit.title,
      done: new Set(logs
        .filter((log) => log.habit_id === habit.id && log.completed && inCurrent(log.log_date))
        .map((log) => log.log_date)).size,
    }))
    .sort((left, right) => left.done - right.done)[0]
  if (weakest && weakest.done < 4) {
    suggestions.push(`“${weakest.title}” happened ${weakest.done} of 7 days. Try a smaller target or a fixed time for it.`)
  }
  if (metrics.tasks.current < metrics.tasks.previous) {
    suggestions.push('Fewer tasks were finished than the week before. Use Plan my day to give the important ones a time.')
  }
  const openTasks = tasks.some((task) => !task.completed)
  if (openTasks && sum(scheduledHoursPerDay(schedules, addDays(now, 1), 3).map((point) => point.value)) === 0) {
    suggestions.push('Nothing is scheduled for the next three days. Block some time for your open tasks.')
  }
  if (!suggestions.length) suggestions.push('A steady week. Keep the same rhythm.')

  return { ...metrics, suggestions: suggestions.slice(0, 3) }
}
