import { useEffect, useState } from 'react'
import { Check, Clock3, Flag, Target, Wand2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../components/ui/Card.jsx'
import { formatClock, getLocalDateKey } from '../../lib/dateUtils.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import PlanDayDialog from './PlanDayDialog.jsx'
import { countdownLabel, deadlineLabel, nextEvent, rankTasks, upcomingDeadlines } from './planDay.js'

const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export default function TodayPanel() {
  const { tasks, schedules, toggleTask, saving } = useProductivity()
  const [now, setNow] = useState(() => new Date())
  const [planning, setPlanning] = useState(false)
  const [error, setError] = useState('')
  const event = nextEvent(schedules, now)
  const suggestion = rankTasks(tasks, now)[0]
  const deadlines = upcomingDeadlines(tasks, now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  async function complete(task) {
    setError('')
    try {
      await toggleTask(task)
    } catch (toggleError) {
      setError(toggleError.message)
    }
  }

  return (
    <section className="today-panel" aria-label="What to do now">
      <Card className="today-card">
        <span className="today-label"><Clock3 size={15} /> Next up</span>
        {event ? (
          <>
            <strong>{event.title}</strong>
            <span className="today-detail">
              {getLocalDateKey(new Date(event.starts_at)) !== getLocalDateKey(now) && `${shortDay.format(new Date(event.starts_at))} · `}
              {formatClock(event.starts_at)} – {formatClock(event.ends_at)}
            </span>
            <span className="today-chip">{countdownLabel(event, now)}</span>
          </>
        ) : (
          <>
            <strong>Nothing scheduled</strong>
            <span className="today-detail">Your calendar is open.</span>
          </>
        )}
      </Card>

      <Card className="today-card">
        <span className="today-label"><Target size={15} /> Work on this</span>
        {suggestion ? (
          <>
            <strong>{suggestion.task.title}</strong>
            <span className="today-detail">{suggestion.reason}</span>
            <div className="today-actions">
              <button className="secondary-button" disabled={saving} onClick={() => complete(suggestion.task)} type="button">
                <Check size={14} /> Done
              </button>
              <button className="primary-button" onClick={() => setPlanning(true)} type="button">
                <Wand2 size={14} /> Plan my day
              </button>
            </div>
          </>
        ) : (
          <>
            <strong>You are clear</strong>
            <span className="today-detail">No open tasks right now.</span>
          </>
        )}
        {error && <p className="inline-form-error" role="alert">{error}</p>}
      </Card>

      <Card className="today-card">
        <span className="today-label"><Flag size={15} /> Deadlines, next 7 days</span>
        {deadlines.length ? (
          <ul className="deadline-list">
            {deadlines.slice(0, 4).map((task) => {
              const label = deadlineLabel(task.due_at, now)
              const soon = ['Past due', 'Today', 'Tomorrow'].includes(label)
              return (
                <li key={task.id}>
                  <Link to={`/planner?date=${getLocalDateKey(new Date(task.due_at))}`}>{task.title}</Link>
                  <span className={soon ? 'is-soon' : ''}>{label}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <span className="today-detail">No deadlines this week.</span>
        )}
        {deadlines.length > 4 && <Link className="text-link" to="/planner">+{deadlines.length - 4} more</Link>}
      </Card>

      {planning && <PlanDayDialog onClose={() => setPlanning(false)} />}
    </section>
  )
}
