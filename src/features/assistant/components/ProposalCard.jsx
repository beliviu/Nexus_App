import { useState } from 'react'
import { CalendarDays, Check, CircleCheck, Clock3, ListTodo, NotebookPen, Pencil, Target, Wallet, X } from 'lucide-react'
import { formatDate } from '../../../lib/dateUtils.js'
import { money } from '../../../lib/format.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { findConflicts, isExpired, saveProposal } from '../proposals.js'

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
const statusLabels = { saved: 'Saved', dismissed: 'Dismissed', expired: 'Expired' }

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

// The fields a user can change before saving, per proposal type.
const fields = {
  task: [
    { key: 'title', label: 'Title', maxLength: 200 },
    { key: 'due_at', label: 'Due', type: 'datetime-local' },
    { key: 'priority', label: 'Priority', options: ['low', 'medium', 'high'] },
  ],
  schedule: [
    { key: 'title', label: 'Title', maxLength: 160 },
    { key: 'starts_at', label: 'Starts', type: 'datetime-local', required: true },
    { key: 'ends_at', label: 'Ends', type: 'datetime-local', required: true },
  ],
  habit: [
    { key: 'title', label: 'Title', maxLength: 120 },
    { key: 'target_value', label: 'Daily target', type: 'number' },
    { key: 'unit', label: 'Unit', maxLength: 32 },
  ],
  goal: [
    { key: 'title', label: 'Title', maxLength: 120 },
    { key: 'target_date', label: 'Target date', type: 'date' },
  ],
  transaction: [
    { key: 'kind', label: 'Type', options: ['expense', 'income'] },
    { key: 'amount', label: 'Amount', type: 'number' },
    { key: 'category', label: 'Category', maxLength: 40 },
    { key: 'occurred_on', label: 'Date', type: 'date' },
  ],
  note: [
    { key: 'title', label: 'Title', maxLength: 160 },
    { key: 'content', label: 'Note', multiline: true, maxLength: 5000 },
  ],
}

function ProposalEditor({ action, onDone, onCancel }) {
  const [draft, setDraft] = useState(action.data)
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }))

  function submit(event) {
    event.preventDefault()
    const next = { ...draft }
    ;['target_value', 'amount'].forEach((key) => { if (key in next) next[key] = Number(next[key]) })
    ;['due_at', 'target_date', 'occurred_on'].forEach((key) => { if (key in next && !next[key]) next[key] = null })
    onDone(next)
  }

  return (
    <form className="proposal-editor" onSubmit={submit}>
      {fields[action.type].map((field) => {
        const id = `${action.id}-${field.key}`
        const value = draft[field.key] ?? ''
        return (
          <label className={field.multiline ? 'is-wide' : ''} htmlFor={id} key={field.key}>
            <span>{field.label}</span>
            {field.options ? (
              <select id={id} onChange={(event) => set(field.key, event.target.value)} value={value}>
                {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : field.multiline ? (
              <textarea id={id} maxLength={field.maxLength} onChange={(event) => set(field.key, event.target.value)} rows={4} value={value} />
            ) : (
              <input
                id={id}
                maxLength={field.maxLength}
                min={field.type === 'number' ? 0 : undefined}
                onChange={(event) => set(field.key, event.target.value)}
                required={field.required || field.key === 'title' || field.type === 'number'}
                step={field.type === 'number' ? 'any' : undefined}
                type={field.type ?? 'text'}
                value={value}
              />
            )}
          </label>
        )
      })}
      <div className="proposal-actions">
        <button className="primary-button" type="submit"><Check size={13} /> Done</button>
        <button className="secondary-button" onClick={onCancel} type="button">Cancel</button>
      </div>
    </form>
  )
}

export default function ProposalCard({ action, createdAt, onResolve, disabled = false }) {
  const productivity = useProductivity()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [edited, setEdited] = useState(null)
  const kind = kinds[action.type]
  if (!kind) return null
  const Icon = kind.icon
  const current = edited ? { ...action, data: edited } : action
  const expired = isExpired(current, edited ? null : createdAt)
  const status = expired ? 'expired' : current.status
  const conflicts = status === 'pending' ? findConflicts(current, productivity.schedules) : []

  async function save() {
    setSaving(true)
    setError('')
    try {
      await saveProposal(productivity, current)
      await onResolve('saved')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`proposal-card is-${status}`}>
      <span className="proposal-icon"><Icon size={15} /></span>
      <div className="proposal-copy">
        <small>{kind.label}{edited ? ' · edited' : ''}</small>
        {editing ? (
          <ProposalEditor
            action={current}
            onCancel={() => setEditing(false)}
            onDone={(data) => { setEdited(data); setEditing(false); setError('') }}
          />
        ) : (
          <>
            <strong>{heading(current)}</strong>
            <span>{describe(current)}</span>
            {current.type !== 'note' && current.type !== 'transaction' && current.data.description && <span>{current.data.description}</span>}
          </>
        )}
        {conflicts.length > 0 && !editing && (
          <span className="proposal-warning">Overlaps {[...new Set(conflicts.map((event) => event.title))].join(', ')}.</span>
        )}
        {expired && !editing && (
          <span className="proposal-warning"><Clock3 size={12} /> This time has passed. Edit it to use it.</span>
        )}
        {error && <span className="proposal-warning" role="alert">{error}</span>}
      </div>
      {!editing && (status === 'pending' || status === 'expired') ? (
        <div className="proposal-actions">
          {status === 'pending' && (
            <button className="primary-button" disabled={saving || disabled} onClick={save} type="button">
              <Check size={13} /> {saving ? 'Saving…' : conflicts.length ? 'Save anyway' : 'Save'}
            </button>
          )}
          <button className="secondary-button" disabled={saving || disabled} onClick={() => setEditing(true)} type="button">
            <Pencil size={13} /> Edit
          </button>
          <button className="secondary-button" disabled={saving || disabled} onClick={() => onResolve('dismissed')} type="button" aria-label="Dismiss">
            <X size={13} /> <span className="proposal-dismiss-label">Dismiss</span>
          </button>
        </div>
      ) : !editing && (
        <span className="proposal-status" role="status">{statusLabels[status]}</span>
      )}
    </div>
  )
}
