import { useState } from 'react'
import { BookOpen, Check, CheckCircle2, Droplets, Dumbbell, Plus, Sparkles } from 'lucide-react'
import Badge from '../../../components/ui/Badge.jsx'
import Card from '../../../components/ui/Card.jsx'
import { Link } from 'react-router-dom'

const habitIcons = {
  water: Droplets,
  reading: BookOpen,
  movement: Dumbbell,
}

export default function HabitOverview({ habits, onToggle }) {
  const completedCount = habits.filter((habit) => habit.done).length
  const [actionError, setActionError] = useState('')

  async function toggleHabit(habitId) {
    setActionError('')
    try {
      await onToggle(habitId)
    } catch (error) {
      setActionError(error.message)
    }
  }

  return (
    <Card className="habits-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">SMALL STEPS, EVERY DAY</span>
          <h2>Your habits</h2>
        </div>
        <Badge><CheckCircle2 size={12} /> {completedCount} / {habits.length} done</Badge>
      </div>
      <div className="habit-list">
        {habits.length === 0 && <p className="empty-copy">No habits yet. Create one in Growth.</p>}
        {habits.map((habit) => {
          const Icon = habitIcons[habit.icon] ?? Sparkles
          return (
            <div className="habit-row" key={habit.id}>
              <span className={`habit-icon habit-icon-${habit.icon}`}><Icon size={16} /></span>
              <div className="habit-copy">
                <strong>{habit.title}</strong>
                <span>{habit.detail}</span>
              </div>
              <div className="habit-progress" aria-label={`${habit.progress}% complete`}>
                <span style={{ width: `${habit.progress}%` }} />
              </div>
              <button
                className={`habit-check${habit.done ? ' checked' : ''}`}
                type="button"
                onClick={() => toggleHabit(habit.id)}
                aria-label={`${habit.done ? 'Undo' : 'Complete'} ${habit.title}`}
                aria-pressed={habit.done}
              >
                {habit.done ? <Check size={13} /> : <Plus size={13} />}
              </button>
            </div>
          )
        })}
      </div>
      <div className="habit-footer">
        <span>{completedCount} of {habits.length} completed today</span>
        <Link className="habit-growth-link" to="/growth">Track progress</Link>
      </div>
      {actionError && <p className="inline-form-error" role="alert">{actionError}</p>}
    </Card>
  )
}
