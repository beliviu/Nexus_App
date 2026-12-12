import { useState } from 'react'
import { ArrowDown, ArrowUp, BarChart3, ChevronLeft, ChevronRight, Lightbulb, Minus } from 'lucide-react'
import { ScreenHeader, ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useSwipe, useTabsId } from '../../../components/layout/OneScreen.jsx'
import { money } from '../../../lib/format.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import ColumnChart from '../components/ColumnChart.jsx'
import { completedPerDay, habitConsistency, openTasksByPriority, scheduledHoursPerDay, weeklyReview } from '../metrics.js'

function Meter({ label, detail, percent }) {
  return (
    <div className="meter-row">
      <div className="meter-copy">
        <strong>{label}</strong>
        <span>{detail}</span>
      </div>
      <div className="meter-track" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
    </div>
  )
}

// How this week compares with the one before, as a small arrow and amount.
function Change({ current, previous, format, lowerIsBetter = false }) {
  const difference = Math.round((current - previous) * 10) / 10
  if (difference === 0) return <span className="review-change"><Minus size={12} /> Same</span>
  const better = lowerIsBetter ? difference < 0 : difference > 0
  const Icon = difference > 0 ? ArrowUp : ArrowDown
  return (
    <span className={`review-change ${better ? 'is-better' : 'is-worse'}`}>
      <Icon size={12} aria-label={difference > 0 ? 'Up' : 'Down'} /> {format(Math.abs(difference))}
    </span>
  )
}

const weekItems = [
  { key: 'tasks', label: 'Tasks done', format: (value) => String(value) },
  { key: 'hours', label: 'Hours scheduled', format: (value) => `${value} h` },
  { key: 'habits', label: 'Habit check-ins', format: (value) => `${value}%` },
  // For spending a rise is the thing to watch; for the rest it is good news.
  { key: 'spending', label: 'Spent', format: (value) => money.format(value), lowerIsBetter: true },
]

export default function AnalyticsPage() {
  const productivity = useProductivity()
  const { tasks, schedules, habits, habit_logs: habitLogs, goals, loading } = productivity
  const [page, setPage] = useState('done')
  const tabsId = useTabsId('analytics')

  const review = weeklyReview(productivity)
  const completions = completedPerDay(tasks)
  const completedTotal = completions.reduce((total, day) => total + day.value, 0)
  const priorities = openTasksByPriority(tasks)
  const openTotal = priorities.reduce((total, row) => total + row.open, 0)
  const overdueTotal = priorities.reduce((total, row) => total + row.overdue, 0)
  const largestPriority = Math.max(...priorities.map((row) => row.open), 1)
  const consistency = habitConsistency(habits, habitLogs)
  const hours = scheduledHoursPerDay(schedules)
  const hoursTotal = Math.round(hours.reduce((total, day) => total + day.value, 0) * 10) / 10
  const trackedGoals = goals.filter((goal) => goal.status !== 'paused')

  // One chart at a time; the arrows, the tabs and a swipe page through them.
  const pages = [
    {
      id: 'done', label: 'Done', eyebrow: 'Last 14 days', title: 'Tasks completed per day', summary: `${completedTotal} completed`,
      body: completedTotal
        ? <ColumnChart caption="Tasks completed per day, last 14 days" points={completions} unit="tasks" />
        : <p className="empty-copy">Complete a task and it will show up here.</p>,
    },
    {
      id: 'hours', label: 'Hours', eyebrow: 'Next 7 days', title: 'Scheduled hours', summary: `${hoursTotal} h planned`,
      body: hoursTotal
        ? <ColumnChart caption="Scheduled hours per day, next 7 days" points={hours} unit="hours" />
        : <p className="empty-copy">Add time blocks in Planner to see your week.</p>,
    },
    {
      id: 'workload', label: 'Workload', eyebrow: 'Open tasks', title: 'Open tasks by priority', summary: `${openTotal} open`,
      body: openTotal ? priorities.map((row) => (
        <Meter
          detail={`${row.open} open · ${row.overdue} overdue`}
          key={row.priority}
          label={`${row.priority[0].toUpperCase()}${row.priority.slice(1)}`}
          percent={(row.open / largestPriority) * 100}
        />
      )) : <p className="empty-copy">No open tasks.</p>,
    },
    {
      id: 'habits', label: 'Habits', eyebrow: 'Last 30 days', title: 'Habit consistency', summary: `${consistency.length} habits`,
      body: consistency.length ? consistency.map((habit) => (
        <Meter
          detail={`${habit.percent}% · ${habit.completedDays} of ${habit.trackedDays} days`}
          key={habit.id}
          label={habit.title}
          percent={habit.percent}
        />
      )) : <p className="empty-copy">Create a habit in Growth to track consistency.</p>,
    },
    {
      id: 'goals', label: 'Goals', eyebrow: 'Direction', title: 'Goal progress', summary: `${trackedGoals.length} tracked`,
      body: trackedGoals.length ? trackedGoals.map((goal) => (
        <Meter
          detail={goal.status === 'completed' ? 'Completed' : `${goal.progress}%`}
          key={goal.id}
          label={goal.title}
          percent={goal.progress}
        />
      )) : <p className="empty-copy">No active or completed goals yet.</p>,
    },
    {
      id: 'tips', label: 'Tips', eyebrow: 'This week', title: 'What to try next', summary: `${review.suggestions.length} ${review.suggestions.length === 1 ? 'idea' : 'ideas'}`,
      body: review.suggestions.length ? (
        <ul className="review-suggestions">
          {review.suggestions.map((suggestion) => (
            <li key={suggestion}><Lightbulb size={15} /> {suggestion}</li>
          ))}
        </ul>
      ) : <p className="empty-copy">Nothing stands out this week. Keep going.</p>,
    },
  ]
  const index = Math.max(0, pages.findIndex((item) => item.id === page))
  const current = pages[index]
  const go = (step) => setPage(pages[(index + step + pages.length) % pages.length].id)
  const swipe = useSwipe({ onPrev: () => go(-1), onNext: () => go(1) })

  if (loading) return <div className="page-loading" role="status">Loading your analytics…</div>

  return (
    <ScreenPage className="analytics-page">
      <ScreenHeader
        eyebrow="Analytics"
        icon={<BarChart3 size={14} />}
        subtitle="How your tasks, time, habits, and goals are moving."
        title="Your patterns"
      />

      <dl className="analytics-summary" aria-label="Summary, last 7 days compared with the 7 before">
        {weekItems.map((item) => (
          <div className="analytics-stat" key={item.key}>
            <dt>{item.label}</dt>
            <dd>{item.format(review[item.key].current)}</dd>
            <dd className="review-delta"><Change {...review[item.key]} format={item.format} lowerIsBetter={item.lowerIsBetter} /></dd>
          </div>
        ))}
        <div className="analytics-stat">
          <dt>Open tasks</dt>
          <dd>{openTotal}</dd>
          <dd className="review-delta">still to do</dd>
        </div>
        <div className={`analytics-stat${overdueTotal ? ' is-warning' : ''}`}>
          <dt>Past due</dt>
          <dd>{overdueTotal}</dd>
          <dd className="review-delta">after the due date</dd>
        </div>
      </dl>

      <section className="screen-card screen-body analytics-pager is-swipeable" aria-label="Charts" {...swipe}>
        <div className="analytics-pager-bar">
          <button className="icon-button" onClick={() => go(-1)} type="button" aria-label="Previous chart"><ChevronLeft size={18} /></button>
          <div className="analytics-pager-title">
            <span className="eyebrow">{current.eyebrow} · {index + 1} of {pages.length}</span>
            <h2>{current.title}</h2>
          </div>
          <span className="muted-label analytics-pager-summary">{current.summary}</span>
          <button className="icon-button" onClick={() => go(1)} type="button" aria-label="Next chart"><ChevronRight size={18} /></button>
        </div>
        <ScreenTabs className="analytics-dots" idBase={tabsId} label="Charts" onChange={setPage} tabs={pages.map(({ id, label }) => ({ id, label }))} value={current.id} />
        {pages.map((item) => (
          <ScreenPanel className="analytics-slide is-sliding" id={item.id} idBase={tabsId} key={item.id} value={current.id}>
            <ScrollArea className="analytics-slide-body is-capped">{item.body}</ScrollArea>
          </ScreenPanel>
        ))}
      </section>
    </ScreenPage>
  )
}
