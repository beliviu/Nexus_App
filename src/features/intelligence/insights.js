import { formatClock, formatDate, getLocalDateKey, overlaps } from '../../lib/dateUtils.js'
import { money } from '../../lib/format.js'
import { scheduledHoursPerDay, streakForHabit } from '../analytics/metrics.js'
import { daysUntil, deadlineLabel } from '../today/planDay.js'

// Everything here is worked out on the device from data already loaded, so
// insights cost no AI request and never invent numbers. The AI is only
// called when the user picks an insight's "Ask" action.

const day = 86_400_000
const toneOrder = { attention: 0, suggest: 1, good: 2 }
const dayFormat = { weekday: 'short', month: 'short', day: 'numeric' }

function addDays(date, amount) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() + amount)
  return result
}

const sum = (values) => values.reduce((total, value) => total + value, 0)

export function formatHours(hours) {
  const minutes = Math.round(hours * 60)
  if (minutes < 60) return `${minutes}m`
  return minutes % 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes / 60}h`
}

const compactMoney = new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', notation: 'compact', maximumFractionDigits: 1,
})

// The four numbers at the top of the Core view.
export function systemOverview({ tasks, schedules, habits, habit_logs: logs, transactions }, now = new Date()) {
  const today = getLocalDateKey(now)
  const due = tasks.filter((task) => !task.completed && task.due_at && getLocalDateKey(new Date(task.due_at)) <= today)
  const overdue = due.filter((task) => new Date(task.due_at) < now).length
  const hours = scheduledHoursPerDay(schedules, now, 1)[0].value
  const doneToday = new Set(logs.filter((log) => log.log_date === today && log.completed).map((log) => log.habit_id))
  const habitsDone = habits.filter((habit) => doneToday.has(habit.id)).length
  const month = today.slice(0, 7)
  const spent = sum(transactions
    .filter((item) => item.kind === 'expense' && item.occurred_on.startsWith(month))
    .map((item) => Number(item.amount)))

  return [
    { id: 'tasks', label: 'Due today', value: String(due.length), detail: overdue ? `${overdue} past due` : 'Open tasks', to: '/planner' },
    { id: 'hours', label: 'Scheduled', value: hours ? formatHours(hours) : '0h', detail: 'Today', to: `/planner?date=${today}` },
    { id: 'habits', label: 'Habits', value: habits.length ? `${habitsDone}/${habits.length}` : '–', detail: 'Done today', to: '/growth' },
    { id: 'spent', label: 'Spent', value: compactMoney.format(spent), detail: 'This month', to: '/finance' },
  ]
}

function scheduleConflicts(schedules, now) {
  const horizon = now.getTime() + 7 * day
  const upcoming = schedules
    .filter((event) => new Date(event.ends_at) > now && new Date(event.starts_at).getTime() < horizon)
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))
  const pairs = []
  upcoming.forEach((event, index) => {
    upcoming.slice(index + 1).forEach((other) => {
      if (overlaps(event.starts_at, event.ends_at, other.starts_at, other.ends_at)) pairs.push([event, other])
    })
  })
  if (!pairs.length) return null
  const [first, second] = pairs[0]
  const range = (event) => `${formatClock(event.starts_at)}–${formatClock(event.ends_at)}`
  const more = pairs.length > 1 ? ` ${pairs.length - 1} more overlap${pairs.length > 2 ? 's' : ''} this week.` : ''
  return {
    id: `conflict-${first.id}-${second.id}`,
    tone: 'attention',
    module: 'Planner',
    title: 'Schedule conflict',
    detail: `“${first.title}” and “${second.title}” overlap on ${formatDate(second.starts_at, dayFormat)}.${more}`,
    action: {
      label: 'Ask NEXUS',
      ask: `Two events in my schedule overlap on ${formatDate(second.starts_at, dayFormat)}: “${first.title}” (${range(first)}) and “${second.title}” (${range(second)}). Look at my schedule that week and suggest which one to move, and to when.`,
    },
  }
}

function taskInsights(tasks, now) {
  const open = tasks.filter((task) => !task.completed && task.due_at)
  const pastDue = open.filter((task) => new Date(task.due_at) < now)
    .sort((left, right) => new Date(left.due_at) - new Date(right.due_at))
  const soon = open.filter((task) => new Date(task.due_at) >= now && daysUntil(task.due_at, now) <= 2)
    .sort((left, right) => new Date(left.due_at) - new Date(right.due_at))
  const items = []
  if (pastDue.length) {
    items.push({
      id: 'past-due',
      tone: 'attention',
      module: 'Planner',
      title: pastDue.length === 1 ? 'A task is past due' : `${pastDue.length} tasks are past due`,
      detail: `The oldest is “${pastDue[0].title}”. Finish, reschedule, or drop ${pastDue.length === 1 ? 'it' : 'them'} so the list stays honest.`,
      action: { label: 'Open Planner', to: '/planner' },
    })
  }
  if (soon.length) {
    const next = soon[0]
    const when = deadlineLabel(next.due_at, now).toLowerCase()
    items.push({
      id: `deadline-${next.id}`,
      tone: 'suggest',
      module: 'Planner',
      title: `Deadline ${when}`,
      detail: `“${next.title}” is due ${when} at ${formatClock(next.due_at)}.${soon.length > 1 ? ` ${soon.length - 1} more due within two days.` : ''}`,
      action: {
        label: 'Find time',
        ask: `My task “${next.title}” is due ${when} at ${formatClock(next.due_at)}. Look at my schedule and propose a time block to finish it.`,
      },
    })
  }
  return items
}

function dayInsight(tasks, schedules, now) {
  const open = tasks.filter((task) => !task.completed)
  const [today, ...next] = scheduledHoursPerDay(schedules, now, 3).map((point) => point.value)
  if (today >= 6) {
    return {
      id: 'busy-day',
      tone: 'suggest',
      module: 'Planner',
      title: 'A full day',
      detail: `${formatHours(today)} is scheduled today. Leave short breaks between blocks.`,
      action: { label: 'Review my day', ask: 'My schedule today is full. Look at it and suggest where I can take breaks or what could move to another day.' },
    }
  }
  if (open.length && today + sum(next) === 0) {
    return {
      id: 'empty-days',
      tone: 'suggest',
      module: 'Planner',
      title: 'Nothing scheduled',
      detail: `There are no time blocks for the next three days, and ${open.length} open task${open.length === 1 ? '' : 's'}.`,
      action: { label: 'Plan my day', ask: 'Plan my day. Look at my schedule for today and my open tasks, then propose time blocks I can approve.' },
    }
  }
  return null
}

function habitInsights(habits, logs, now) {
  const today = getLocalDateKey(now)
  const start = getLocalDateKey(addDays(now, -6))
  const previousStart = getLocalDateKey(addDays(now, -13))
  const daysIn = (habit, from, to) => new Set(logs
    .filter((log) => log.habit_id === habit.id && log.completed && log.log_date >= from && log.log_date <= to)
    .map((log) => log.log_date)).size
  const items = []

  // Only habits older than two weeks can have slipped.
  const slipped = habits
    .filter((habit) => !habit.created_at || getLocalDateKey(new Date(habit.created_at)) <= previousStart)
    .map((habit) => ({
      habit,
      current: daysIn(habit, start, today),
      previous: daysIn(habit, previousStart, getLocalDateKey(addDays(now, -7))),
    }))
    .filter((entry) => entry.previous - entry.current >= 2)
    .sort((left, right) => (right.previous - right.current) - (left.previous - left.current))[0]
  if (slipped) {
    items.push({
      id: `habit-slip-${slipped.habit.id}`,
      tone: 'attention',
      module: 'Growth',
      title: `“${slipped.habit.title}” slipped`,
      detail: `${slipped.current} of the last 7 days, down from ${slipped.previous} the week before.`,
      action: {
        label: 'Ask why',
        ask: `My habit “${slipped.habit.title}” dropped from ${slipped.previous} to ${slipped.current} days this week. Look at my habits and my schedule and suggest a realistic way to get back on track.`,
      },
    })
  }

  const best = habits
    .map((habit) => ({ habit, streak: streakForHabit(habit.id, logs, now) }))
    .sort((left, right) => right.streak - left.streak)[0]
  if (best && best.streak >= 5) {
    items.push({
      id: `habit-streak-${best.habit.id}`,
      tone: 'good',
      module: 'Growth',
      title: `${best.streak}-day streak`,
      detail: `“${best.habit.title}” is holding steady. Keep the same time of day.`,
      action: { label: 'Open Growth', to: '/growth' },
    })
  }
  return items
}

function adaptiveHabitInsight(habits, logs, now) {
  const today = getLocalDateKey(now)
  const start = getLocalDateKey(addDays(now, -27))
  const candidates = habits
    .filter((habit) => {
      const created = new Date(habit.created_at)
      return Number.isFinite(created.getTime()) && now - created >= 28 * day
    })
    .map((habit) => {
      const target = Number(habit.target_value)
      const recorded = logs
        .filter((log) => log.habit_id === habit.id && log.log_date >= start && log.log_date <= today && Number(log.value) > 0)
      const values = [...new Set(recorded.map((log) => log.log_date))]
        .map((date) => Number(recorded.find((log) => log.log_date === date)?.value))
        .sort((left, right) => left - right)
      if (!Number.isFinite(target) || target <= 0 || values.length < 10) return null
      const middle = Math.floor(values.length / 2)
      const typical = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
      if (typical >= target * 0.7) return null
      const suggested = Math.round(typical * 10) / 10
      return suggested > 0 && suggested < target
        ? { habit, target, typical, suggested, count: values.length }
        : null
    })
    .filter(Boolean)
    .sort((left, right) => left.typical / left.target - right.typical / right.target)[0]

  if (!candidates) return null
  const { habit, target, typical, suggested, count } = candidates
  return {
    id: `adaptive-habit-${habit.id}`,
    tone: 'suggest',
    module: 'Growth',
    title: 'A target worth adjusting',
    detail: `Over 28 days, the typical recorded amount for “${habit.title}” was ${typical} of ${target} ${habit.unit} (${count} logged days). A smaller target may fit better.`,
    action: {
      label: 'Review adjustment',
      ask: `I want to review the target for my habit “${habit.title}”. Over the last 28 days, the typical recorded amount was ${typical} ${habit.unit} across ${count} logged days, against a target of ${target}. Consider a target of ${suggested} ${habit.unit}; if that is a reasonable adjustment, propose the change for my approval. Do not apply it automatically.`,
    },
  }
}

function goalInsight(goals, now) {
  const active = goals.filter((goal) => goal.status === 'active')
  const pressed = active
    .filter((goal) => goal.target_date && goal.progress < 70)
    .map((goal) => ({ goal, left: daysUntil(`${goal.target_date}T12:00:00`, now) }))
    .filter((entry) => entry.left >= 0 && entry.left <= 14)
    .sort((left, right) => left.left - right.left)[0]
  if (pressed) {
    const { goal, left } = pressed
    return {
      id: `goal-${goal.id}`,
      tone: 'attention',
      module: 'Growth',
      title: 'Goal running out of time',
      detail: `“${goal.title}” is at ${goal.progress}% with ${left} day${left === 1 ? '' : 's'} left.`,
      action: {
        label: 'Plan next steps',
        ask: `My goal “${goal.title}” is at ${goal.progress}% with ${left} days left before its target date. Help me plan the next steps and propose tasks I can approve.`,
      },
    }
  }
  const stalled = active
    .filter((goal) => goal.progress < 100 && goal.updated_at && now - new Date(goal.updated_at) > 21 * day)
    .sort((left, right) => new Date(left.updated_at) - new Date(right.updated_at))[0]
  if (!stalled) return null
  return {
    id: `goal-stalled-${stalled.id}`,
    tone: 'suggest',
    module: 'Growth',
    title: 'A quiet goal',
    detail: `“${stalled.title}” has not moved in ${Math.floor((now - new Date(stalled.updated_at)) / day)} days.`,
    action: {
      label: 'Restart it',
      ask: `My goal “${stalled.title}” has not progressed in weeks. Suggest one small next step and propose it as a task.`,
    },
  }
}

// This month so far, the month before up to the same day, and the running balance.
export function moneySnapshot(transactions, now = new Date()) {
  const today = getLocalDateKey(now)
  const month = today.slice(0, 7)
  const previous = getLocalDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
  const sameDay = `${previous}-${today.slice(8)}`
  const signed = (item) => (item.kind === 'income' ? 1 : -1) * Number(item.amount)
  const inMonth = transactions.filter((item) => item.occurred_on.startsWith(month))
  const expenses = inMonth.filter((item) => item.kind === 'expense')
  const spent = sum(expenses.map((item) => Number(item.amount)))
  const income = sum(inMonth.filter((item) => item.kind === 'income').map((item) => Number(item.amount)))
  const carriedOver = sum(transactions.filter((item) => item.occurred_on < `${month}-01`).map(signed))
  const spentBefore = sum(transactions
    .filter((item) => item.kind === 'expense' && item.occurred_on.startsWith(previous) && item.occurred_on <= sameDay)
    .map((item) => Number(item.amount)))
  const categories = Object.entries(expenses.reduce((totals, item) => (
    { ...totals, [item.category]: (totals[item.category] ?? 0) + Number(item.amount) }
  ), {}))
    .sort((left, right) => right[1] - left[1])
    .map(([name, amount]) => ({ name, amount, share: spent ? amount / spent : 0 }))

  return {
    month,
    income,
    spent,
    carriedOver,
    balance: carriedOver + income - spent,
    spentBefore,
    change: spentBefore ? (spent - spentBefore) / spentBefore : null,
    categories,
    count: inMonth.length,
  }
}

function moneyInsight(transactions, now) {
  const snapshot = moneySnapshot(transactions, now)
  if (snapshot.balance < 0) {
    return {
      id: 'money-negative',
      tone: 'attention',
      module: 'Finance',
      title: 'Balance below zero',
      detail: `You are ${money.format(-snapshot.balance)} short this month, counting what carried over.`,
      action: { label: 'View report', report: 'money' },
    }
  }
  if (snapshot.change !== null && snapshot.change >= 0.2 && snapshot.categories.length) {
    return {
      id: 'money-up',
      tone: 'attention',
      module: 'Finance',
      title: `Spending up ${Math.round(snapshot.change * 100)}%`,
      detail: `Compared with last month at this point, mostly ${snapshot.categories[0].name}.`,
      action: { label: 'View report', report: 'money' },
    }
  }
  return null
}

export function buildInsights(data, now = new Date()) {
  return [
    scheduleConflicts(data.schedules, now),
    ...taskInsights(data.tasks, now),
    dayInsight(data.tasks, data.schedules, now),
    ...habitInsights(data.habits, data.habit_logs, now),
    adaptiveHabitInsight(data.habits, data.habit_logs, now),
    goalInsight(data.goals, now),
    moneyInsight(data.transactions, now),
  ]
    .filter(Boolean)
    .sort((left, right) => toneOrder[left.tone] - toneOrder[right.tone])
    .slice(0, 5)
}
