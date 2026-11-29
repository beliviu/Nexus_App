import { useState } from 'react'
import { CalendarDays, Check, CircleCheck, ListTodo, NotebookPen, Target, Wallet, X } from 'lucide-react'
import { formatDate } from '../../../lib/dateUtils.js'
import { money } from '../../../lib/format.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { findConflicts, saveProposal } from '../proposals.js'

const kinds = {
  task: { label: 'Task', icon: ListTodo },
  schedule: { label: 'Schedule block', icon: CalendarDays },
  habit: { label: 'Habit', icon: CircleCheck },
  goal: { label: 'Goal', icon: Target },
  transaction: { label: 'Money', icon: Wallet },
  note: { label: 'Note', icon: NotebookPen },
}

const dateTimeFormat = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
const dayFormat = { weekday: 'short', month: 'short', day: 'numeric' }

function heading({ type, data }) {
  if (type === 'transaction') return `${data.category} · ${money.format(data.amount)}`
  return data.title || 'Untitled'
}

function describe({ type, data }) {
  if (type === 'task') {
    const due = data.due_at ? formatDate(data.due_at, dateTimeFormat) : 'No due date'
    return `${due} · ${data.priority} priority`
  }
  if (type === 'schedule') {
    const weekly = data.repeat_weeks > 1 ? ` · weekly × ${data.repeat_weeks}` : ''
    return `${formatDate(data.starts_at, dateTimeFormat)} – ${formatDate(data.ends_at, dateTimeFormat)}${weekly}`
  }
  if (type === 'habit') return `${data.target_value} ${data.unit} daily`
  if (type === 'transaction') {
    const day = data.occurred_on ? formatDate(data.occurred_on, dayFormat) : 'Today'
    return `${data.kind === 'income' ? 'Income' : 'Expense'} · ${day}${data.note ? ` · ${data.note}` : ''}`
  }
  if (type === 'note') return data.content
  return data.target_date
    ? `Target · ${formatDate(data.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : 'No target date'
}

export default function ProposalCard({ action, onResolve, disabled = false }) {
  const productivity = useProductivity()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const kind = kinds[action.type]
  if (!kind) return null
  const Icon = kind.icon
  const conflicts = action.status === 'pending' ? findConflicts(action, productivity.schedules) : []

  async function save() {
    setSaving(true)
    setError('')
    try {
      await saveProposal(productivity, action)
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
        <strong>{heading(action)}</strong>
        <span>{describe(action)}</span>
        {action.type !== 'note' && action.type !== 'transaction' && action.data.description && <span>{action.data.description}</span>}
        {conflicts.length > 0 && (
          <span className="proposal-warning">Overlaps {[...new Set(conflicts.map((event) => event.title))].join(', ')}.</span>
        )}
        {error && <span className="proposal-warning" role="alert">{error}</span>}
      </div>
      {action.status === 'pending' ? (
        <div className="proposal-actions">
          <button className="primary-button" disabled={saving || disabled} onClick={save} type="button">
            <Check size={13} /> {saving ? 'Saving…' : conflicts.length ? 'Save anyway' : 'Save'}
          </button>
          <button className="secondary-button" disabled={saving || disabled} onClick={() => onResolve('dismissed')} type="button">
            <X size={13} /> Dismiss
          </button>
        </div>
      ) : (
        <span className="proposal-status" role="status">{action.status === 'saved' ? 'Saved' : 'Dismissed'}</span>
      )}
    </div>
  )
}
