import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Brain, CalendarDays, Check, CircleCheck, Clock3, ListTodo, NotebookPen, Pencil, Target, Trash2, Wallet, X } from 'lucide-react'
import { formatDate } from '../../../lib/dateUtils.js'
import { money } from '../../../lib/format.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { applyProposal, findConflicts, isExpired, saveProposal } from '../proposals.js'

const kinds = {
  task: { label: 'Task', icon: ListTodo },
  schedule: { label: 'Schedule block', icon: CalendarDays },
  habit: { label: 'Habit', icon: CircleCheck },
  goal: { label: 'Goal', icon: Target },
  transaction: { label: 'Money', icon: Wallet },
  note: { label: 'Note', icon: NotebookPen },
  memory: { label: 'Memory', icon: Brain },
  update: { label: 'Proposed change', icon: Pencil },
  delete: { label: 'Proposed deletion', icon: Trash2 },
}

const dateTimeFormat = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
const dayFormat = { weekday: 'short', month: 'short', day: 'numeric' }
const statusLabels = { saved: 'Saved', applied: 'Applied', dismissed: 'Dismissed', expired: 'Expired' }
const memoryTypeLabels = { profile: 'Profile', project: 'Project', experience: 'Experience' }

function heading(action) {
  if (action.type === 'update') return action.targetTitle
  if (action.type === 'delete') return action.targetTitle || heading({ type: action.entity, data: action.data })
  const { type, data } = action
  if (type === 'transaction') return `${data.category} · ${money.format(data.amount)}`
  if (type === 'memory') return data.title || 'Untitled memory'
  return data.title || 'Untitled'
}

function describe({ type, data }) {
  if (type === 'task') {
    const due = data.due_at ? formatDate(data.due_at, dateTimeFormat) : 'No due date'
    return `${due} · ${data.priority} priority${data.completed ? ' · completed' : ''}`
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
  if (type === 'memory') return `${memoryTypeLabels[data.memory_type] ?? 'Memory'} · ${data.content}`
  return data.target_date
    ? `Target · ${formatDate(data.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : 'No target date'
}

// The fields a user can change before saving, per proposal type.
const fields = {
  task: [
    { key: 'title', label: 'Title', maxLength: 200 },
    { key: 'description', label: 'Description', maxLength: 2000, multiline: true },
    { key: 'due_at', label: 'Due', type: 'datetime-local' },
    { key: 'priority', label: 'Priority', options: ['low', 'medium', 'high'] },
  ],
  schedule: [
    { key: 'title', label: 'Title', maxLength: 160 },
    { key: 'description', label: 'Description', maxLength: 2000, multiline: true },
    { key: 'starts_at', label: 'Starts', type: 'datetime-local', required: true },
    { key: 'ends_at', label: 'Ends', type: 'datetime-local', required: true },
  ],
  habit: [
    { key: 'title', label: 'Title', maxLength: 120 },
    { key: 'description', label: 'Description', maxLength: 2000, multiline: true },
    { key: 'target_value', label: 'Daily target', type: 'number' },
    { key: 'unit', label: 'Unit', maxLength: 32 },
  ],
  goal: [
    { key: 'title', label: 'Title', maxLength: 120 },
    { key: 'description', label: 'Description', maxLength: 2000, multiline: true },
    { key: 'target_date', label: 'Target date', type: 'date' },
    { key: 'progress', label: 'Progress', type: 'number', min: 0, max: 100 },
    { key: 'status', label: 'Status', options: ['active', 'paused', 'completed'] },
  ],
  transaction: [
    { key: 'kind', label: 'Type', options: ['expense', 'income'] },
    { key: 'amount', label: 'Amount', type: 'number' },
    { key: 'category', label: 'Category', maxLength: 40 },
    { key: 'note', label: 'Note', maxLength: 500, multiline: true },
    { key: 'occurred_on', label: 'Date', type: 'date' },
  ],
  note: [
    { key: 'title', label: 'Title', maxLength: 160 },
    { key: 'content', label: 'Note', multiline: true, maxLength: 5000 },
    { key: 'pinned', label: 'Pinned', type: 'checkbox' },
  ],
  memory: [
    { key: 'memory_type', label: 'Memory type', options: ['profile', 'project', 'experience'] },
    { key: 'title', label: 'Title', maxLength: 120 },
    { key: 'content', label: 'Details', multiline: true, maxLength: 2000 },
  ],
}

function ProposalEditor({ action, onDone, onCancel }) {
  const [draft, setDraft] = useState(action.data)
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }))
  const entity = action.entity ?? action.type
  const actionFields = fields[entity].filter((field) => action.type !== 'update' || field.key in action.data)

  function submit(event) {
    event.preventDefault()
    const next = { ...draft }
    ;['target_value', 'amount', 'progress'].forEach((key) => { if (key in next) next[key] = Number(next[key]) })
    ;['due_at', 'target_date', 'occurred_on'].forEach((key) => { if (key in next && !next[key]) next[key] = null })
    onDone(next)
  }

  return (
    <form className="proposal-editor" onSubmit={submit}>
      {actionFields.map((field) => {
        const id = `${action.id}-${field.key}`
        const maxLength = field.key === 'content' && action.type === 'update' ? 3000 : field.maxLength
        const value = draft[field.key] ?? ''
        return (
          <label className={field.multiline ? 'is-wide' : ''} htmlFor={id} key={field.key}>
            <span>{field.label}</span>
            {field.options ? (
              <select id={id} onChange={(event) => set(field.key, event.target.value)} value={value}>
                {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : field.type === 'checkbox' ? (
              <input
                checked={Boolean(value)}
                id={id}
                onChange={(event) => set(field.key, event.target.checked)}
                type="checkbox"
              />
            ) : field.multiline ? (
              <textarea id={id} maxLength={maxLength} onChange={(event) => set(field.key, event.target.value)} rows={4} value={value} />
            ) : (
              <input
                id={id}
                maxLength={maxLength}
                min={field.type === 'number' ? field.min ?? 0 : undefined}
                max={field.type === 'number' ? field.max : undefined}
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

const fieldLabels = {
  title: 'Title',
  description: 'Description',
  due_at: 'Due',
  priority: 'Priority',
  starts_at: 'Starts',
  ends_at: 'Ends',
  target_value: 'Daily target',
  unit: 'Unit',
  target_date: 'Target date',
  status: 'Status',
  progress: 'Progress',
  kind: 'Type',
  amount: 'Amount',
  category: 'Category',
  note: 'Note',
  occurred_on: 'Date',
  content: 'Note content',
  pinned: 'Pinned',
}

function previewValue(key, value) {
  if (value === null || value === '') return 'None'
  if (['due_at', 'starts_at', 'ends_at'].includes(key)) return formatDate(value, dateTimeFormat)
  if (['target_date', 'occurred_on'].includes(key)) return formatDate(value, dayFormat)
  if (key === 'amount') return money.format(value)
  if (key === 'pinned') return value ? 'Yes' : 'No'
  const text = String(value)
  return text.length > 180 ? `${text.slice(0, 180)}…` : text
}

export default function ProposalCard({ action, createdAt, onResolve, disabled = false, registerSaver, hidden = false }) {
  const productivity = useProductivity()
  const { user, mode } = useAuth()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [edited, setEdited] = useState(null)
  const saveRef = useRef(null)
  useEffect(() => registerSaver?.(action.id, (options) => saveRef.current?.(options) ?? 'skipped'), [registerSaver, action.id])
  const kind = kinds[action.type]
  if (!kind) return null
  const Icon = kind.icon
  const current = edited ? { ...action, data: edited } : action
  const expired = isExpired(current, edited ? null : createdAt)
  const status = expired ? 'expired' : current.status
  const scheduleAction = current.type === 'update' && current.entity === 'schedule'
    ? { type: 'schedule', data: { ...current.before, ...current.data, repeat_weeks: 1 } }
    : current
  const checkConflicts = current.type === 'schedule' ||
    (current.type === 'update' && current.entity === 'schedule' && ('starts_at' in current.data || 'ends_at' in current.data))
  const conflicts = status === 'pending' && checkConflicts
    ? findConflicts(scheduleAction, productivity.schedules).filter((event) => event.id !== current.targetId)
    : []

  // In a batch ("Save all") deletions, edits in progress and expired cards
  // are left for the user to handle one by one.
  async function save({ batch = false } = {}) {
    if (batch && (status !== 'pending' || editing || saving || current.type === 'delete')) return 'skipped'
    setSaving(true)
    setError('')
    try {
      if (current.type === 'delete' && !window.confirm(`Delete “${heading(current)}”? This cannot be undone.${current.entity === 'goal' ? ' Records linked to this goal will be unlinked.' : ''}`)) {
        return 'skipped'
      }
      if (current.type === 'update' || current.type === 'delete') {
        await applyProposal(productivity, current)
        await onResolve('applied')
      } else {
        await saveProposal(productivity, current, { userId: user?.id, mode })
        await onResolve('saved')
      }
      return 'done'
    } catch (saveError) {
      setError(saveError.message || 'This suggestion could not be saved.')
      return 'failed'
    } finally {
      setSaving(false)
    }
  }

  saveRef.current = save

  return (
    <div className={`proposal-card is-${status}`} hidden={hidden}>
      <span className="proposal-icon"><Icon size={15} /></span>
      <div className="proposal-copy">
        <small>{current.type === 'update' || current.type === 'delete' ? `${kind.label} · ${kinds[current.entity]?.label ?? current.entity}` : kind.label}{edited ? ' · edited' : ''}</small>
        {editing ? (
          <ProposalEditor
            action={current}
            onCancel={() => setEditing(false)}
            onDone={(data) => { setEdited(data); setEditing(false); setError('') }}
          />
        ) : (
          <>
            <strong>{heading(current)}</strong>
            {current.type === 'update' ? (
              <>
                <ul className="proposal-change-preview">
                  {Object.keys(current.data).map((key) => (
                    <li key={key}>
                      <small>{fieldLabels[key] ?? key}</small>
                      <span>{previewValue(key, current.before[key])}</span>
                      <span aria-hidden="true">→</span>
                      <strong>{previewValue(key, current.data[key])}</strong>
                    </li>
                  ))}
                </ul>
                {current.isRecurring && <span className="proposal-warning">Only this occurrence will change; the weekly series stays the same.</span>}
              </>
            ) : current.type === 'delete' ? (
              <>
                <span>
                  {current.entity === 'transaction' && `${money.format(current.data.amount)} · `}
                  {describe({ type: current.entity, data: current.data })}
                </span>
                <span className="proposal-warning"><AlertTriangle size={12} /> This deletion cannot be undone.</span>
                {current.entity === 'goal' && <span className="proposal-warning">Linked records will remain but lose this goal link.</span>}
                {current.entity === 'habit' && <span className="proposal-warning">This also removes the habit’s check-in history.</span>}
                {current.isRecurring && <span className="proposal-warning">Only this occurrence will be deleted; the weekly series stays the same.</span>}
              </>
            ) : (
              <>
                <span>{describe(current)}</span>
                {current.type !== 'note' && current.type !== 'transaction' && current.data.description && <span>{current.data.description}</span>}
              </>
            )}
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
            <button className="primary-button" disabled={saving || disabled} onClick={() => save()} type="button">
              <Check size={13} /> {saving ? 'Applying…' : current.type === 'delete' ? 'Delete' : current.type === 'update' ? 'Apply changes' : conflicts.length ? 'Save anyway' : 'Save'}
            </button>
          )}
          {current.type !== 'delete' && (
            <button className="secondary-button" disabled={saving || disabled} onClick={() => setEditing(true)} type="button">
              <Pencil size={13} /> Edit
            </button>
          )}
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
