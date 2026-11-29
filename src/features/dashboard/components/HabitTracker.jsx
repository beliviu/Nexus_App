import { useState } from 'react'
import { ArrowRight, Check, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'
import { getLocalDateKey } from '../../../lib/dateUtils.js'
import { currentWeek } from '../../analytics/metrics.js'

const weekday = new Intl.DateTimeFormat('en', { weekday: 'short' })
const longDay = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric' })

export default function HabitTracker({ habits, logs, onToggle }) {
  const [error, setError] = useState('')
  const week = currentWeek()
  const today = getLocalDateKey()
  const visible = habits.slice(0, 5)

  async function toggle(habit, dateKey) {
    setError('')
    try {
      await onToggle(habit, dateKey)
    } catch (toggleError) {
      setError(toggleError.message)
    }
  }

  return (
    <Card className="dash-card">
      <div className="card-heading">
        <h2><Sprout size={18} /> Habit tracker</h2>
        <Link className="text-link" to="/growth">View all <ArrowRight size={14} /></Link>
      </div>
      {visible.length === 0 ? (
        <p className="empty-copy">No habits yet. <Link to="/growth">Start a small one</Link></p>
      ) : (
        <div className="habit-grid" role="table" aria-label="Habits this week">
          <div className="habit-grid-row habit-grid-head" role="row">
            <span role="columnheader"><span className="sr-only">Habit</span></span>
            {week.map((date) => (
              <span className={getLocalDateKey(date) === today ? 'is-today' : ''} key={date.toISOString()} role="columnheader">
                {weekday.format(date)}
              </span>
            ))}
          </div>
          {visible.map((habit) => (
            <div className="habit-grid-row" key={habit.id} role="row">
              <span className="habit-grid-name" role="rowheader">{habit.title}</span>
              {week.map((date) => {
                const dateKey = getLocalDateKey(date)
                const done = logs.some((log) => log.habit_id === habit.id && log.log_date === dateKey && log.completed)
                return (
                  <span key={dateKey} role="cell">
                    <button
                      aria-label={`${habit.title}, ${longDay.format(date)}: ${done ? 'done' : 'not done'}`}
                      aria-pressed={done}
                      className={`habit-dot${done ? ' is-done' : ''}${dateKey === today ? ' is-today' : ''}`}
                      disabled={dateKey > today}
                      onClick={() => toggle(habit, dateKey)}
                      type="button"
                    >
                      {done && <Check size={13} strokeWidth={2.6} />}
                    </button>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {error && <p className="inline-form-error" role="alert">{error}</p>}
    </Card>
  )
}
