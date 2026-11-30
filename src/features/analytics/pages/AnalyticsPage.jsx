import { BarChart3 } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import ColumnChart from '../components/ColumnChart.jsx'
import WeeklyReview from '../components/WeeklyReview.jsx'
import { completedPerDay, habitConsistency, openTasksByPriority, scheduledHoursPerDay } from '../metrics.js'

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

// `summary` shows only on phones, where the matching stat card is hidden.
function Panel({ eyebrow, title, summary, children }) {
  return (
    <Card className="module-card">
      <div className="module-card-heading">
        <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>
        {summary && <span className="muted-label phone-only">{summary}</span>}
      </div>
      {children}
    </Card>
  )
}

export default function AnalyticsPage() {
  const { tasks, schedules, habits, habit_logs: habitLogs, goals, loading } = useProductivity()

  if (loading) return <div className="page-loading" role="status">Loading your analytics…</div>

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

  const stats = [
    // On phones the Weekly Review and the charts below already carry these two.
    { label: 'Completed', value: completedTotal, note: 'Tasks in the last 14 days', wideOnly: true },
    { label: 'Open', value: openTotal, note: 'Tasks still to do' },
    { label: 'Past due', value: overdueTotal, note: 'Still open after the due date' },
    { label: 'Planned', value: `${hoursTotal}h`, note: 'Next 7 days', wideOnly: true },
  ]

  return (
    <div className="module-page">
      <div className="module-heading">
        <div>
          <span className="eyebrow"><BarChart3 size={14} /> Analytics</span>
          <h1>Your patterns</h1>
          <p>How your tasks, time, habits, and goals are moving.</p>
        </div>
      </div>

      <WeeklyReview />

      <section className="stats-grid" aria-label="Summary">
        {stats.map((stat) => (
          <Card className={`stat-card${stat.wideOnly ? ' wide-only' : ''}`} key={stat.label}>
            <span className="stat-label">{stat.label}</span>
            <strong>{stat.value}</strong>
            <span className="stat-footnote">{stat.note}</span>
          </Card>
        ))}
      </section>

      <div className="module-grid">
        <div className="module-column">
          <Panel eyebrow="Last 14 days" summary={`${completedTotal} completed`} title="Tasks completed per day">
            {completedTotal ? (
              <ColumnChart caption="Tasks completed per day, last 14 days" points={completions} unit="tasks" />
            ) : (
              <p className="empty-copy">Complete a task and it will show up here.</p>
            )}
          </Panel>
          <Panel eyebrow="Next 7 days" summary={`${hoursTotal} h planned`} title="Scheduled hours">
            {hoursTotal ? (
              <ColumnChart caption="Scheduled hours per day, next 7 days" points={hours} unit="hours" />
            ) : (
              <p className="empty-copy">Add time blocks in Planner to see your week.</p>
            )}
          </Panel>
          <Panel eyebrow="Workload" title="Open tasks by priority">
            {openTotal ? priorities.map((row) => (
              <Meter
                detail={`${row.open} open · ${row.overdue} overdue`}
                key={row.priority}
                label={`${row.priority[0].toUpperCase()}${row.priority.slice(1)}`}
                percent={(row.open / largestPriority) * 100}
              />
            )) : <p className="empty-copy">No open tasks.</p>}
          </Panel>
        </div>

        <div className="module-column">
          <Panel eyebrow="Last 30 days" title="Habit consistency">
            {consistency.length ? consistency.map((habit) => (
              <Meter
                detail={`${habit.percent}% · ${habit.completedDays} of ${habit.trackedDays} days`}
                key={habit.id}
                label={habit.title}
                percent={habit.percent}
              />
            )) : <p className="empty-copy">Create a habit in Growth to track consistency.</p>}
          </Panel>
          <Panel eyebrow="Direction" title="Goal progress">
            {trackedGoals.length ? trackedGoals.map((goal) => (
              <Meter
                detail={goal.status === 'completed' ? 'Completed' : `${goal.progress}%`}
                key={goal.id}
                label={goal.title}
                percent={goal.progress}
              />
            )) : <p className="empty-copy">No active or completed goals yet.</p>}
          </Panel>
        </div>
      </div>
    </div>
  )
}
