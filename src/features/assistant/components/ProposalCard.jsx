import { useState } from 'react'
import { CalendarDays, Check, CircleCheck, ListTodo, Target, X } from 'lucide-react'
import { formatDate, overlaps } from '../../../lib/dateUtils.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'

const kinds = {
  task: { label: 'Task', icon: ListTodo, create: 'createTask' },
  schedule: { label: 'Schedule block', icon: CalendarDays, create: 'createSchedule' },
  habit: { label: 'Habit', icon: CircleCheck, create: 'createHabit' },
  goal: { label: 'Goal', icon: Target, create: 'createGoal' },
}

const dateTimeFormat = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }

function describe({ type, data }) {
  if (type === 'task') {
    const due = data.due_at ? formatDate(data.due_at, dateTimeFormat) : 'No due date'
    return `${due} · ${data.priority} priority`
  }
  if (type === 'schedule') {
    return `${formatDate(data.starts_at, dateTimeFormat)} – ${formatDate(data.ends_at, dateTimeFormat)}`
  }
  if (type === 'habit') return `${data.target_value} ${data.unit} daily`
  return data.target_date
    ? `Target · ${formatDate(data.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : 'No target date'
}

export default function ProposalCard({ action, onResolve }) {
  const productivity = useProductivity()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const kind = kinds[action.type]
  if (!kind) return null
  const Icon = kind.icon
  const conflicts = action.type === 'schedule' && action.status === 'pending'
    ? productivity.schedules.filter((event) =>
        overlaps(action.data.starts_at, action.data.ends_at, event.starts_at, event.ends_at))
    : []

  async function save() {
    setSaving(true)
    setError('')
    try {
      await productivity[kind.create](action.data)
      onResolve('saved')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`proposal-card is-${action.status}`}>
      <span className="proposal-icon"><Icon size={15} /></span>
      <div className="proposal-copy">
        <small>{kind.label}</small>
        <strong>{action.data.title}</strong>
        <span>{describe(action)}</span>
        {action.data.description && <span>{action.data.description}</span>}
        {conflicts.length > 0 && (
          <span className="proposal-warning">Overlaps {conflicts.map((event) => event.title).join(', ')}.</span>
        )}
        {error && <span className="proposal-warning" role="alert">{error}</span>}
      </div>
      {action.status === 'pending' ? (
        <div className="proposal-actions">
          <button className="primary-button" disabled={saving} onClick={save} type="button">
            <Check size={13} /> {saving ? 'Saving…' : conflicts.length ? 'Save anyway' : 'Save'}
          </button>
          <button className="secondary-button" disabled={saving} onClick={() => onResolve('dismissed')} type="button">
            <X size={13} /> Dismiss
          </button>
        </div>
      ) : (
        <span className="proposal-status" role="status">{action.status === 'saved' ? 'Saved' : 'Dismissed'}</span>
      )}
    </div>
  )
}
