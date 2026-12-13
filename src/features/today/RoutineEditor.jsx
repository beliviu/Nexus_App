import { useState } from 'react'
import { Plus, Repeat, Trash2 } from 'lucide-react'
import { maxRoutines } from './dayGuide.js'

// Monday first; the numbers are what Date.getDay() returns.
const week = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

function describeDays(days) {
  if (days.length === 7) return 'Every day'
  if (days.join() === '1,2,3,4,5') return 'Weekdays'
  if (days.join() === '0,6') return 'Weekends'
  return week.filter(([number]) => days.includes(number)).map(([, name]) => name).join(', ')
}

// The things that happen anyway (work, class, prayer, exercise), entered once
// and planned around every time.
export default function RoutineEditor({ routines, onChange }) {
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('17:00')
  const [days, setDays] = useState([1, 2, 3, 4, 5])
  const [error, setError] = useState('')

  function add(event) {
    event.preventDefault()
    if (!title.trim() || !days.length) return setError('Give it a name and at least one day.')
    if (end <= start) return setError('The end has to be after the start.')
    onChange([...routines, { id: crypto.randomUUID(), title: title.trim(), start, end, days }])
    setTitle('')
    setError('')
  }

  return (
    <details className="routine-box">
      <summary><Repeat size={14} /> Daily routines{routines.length > 0 && ` (${routines.length})`}</summary>
      {routines.length > 0 && (
        <ul>
          {routines.map((routine) => (
            <li key={routine.id}>
              <span>
                <strong>{routine.title}</strong>
                <small>{routine.start}–{routine.end} · {describeDays(routine.days)}</small>
              </span>
              <button aria-label={`Remove ${routine.title}`} className="row-icon-button" onClick={() => onChange(routines.filter((item) => item.id !== routine.id))} type="button"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {routines.length < maxRoutines && (
        <form className="routine-form" onSubmit={add}>
          <input aria-label="Routine name" maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Work, class, prayer, exercise…" value={title} />
          <label><span>From</span><input onChange={(event) => setStart(event.target.value)} required type="time" value={start} /></label>
          <label><span>To</span><input onChange={(event) => setEnd(event.target.value)} required type="time" value={end} /></label>
          <div aria-label="Days" className="routine-days" role="group">
            {week.map(([number, name]) => (
              <button
                aria-pressed={days.includes(number)}
                key={number}
                onClick={() => setDays((current) => (current.includes(number) ? current.filter((day) => day !== number) : [...current, number]))}
                type="button"
              >
                {name}
              </button>
            ))}
          </div>
          {error && <p className="inline-form-error" role="alert">{error}</p>}
          <button className="secondary-button" type="submit"><Plus size={15} /> Add routine</button>
        </form>
      )}
    </details>
  )
}
