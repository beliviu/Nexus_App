import { useEffect, useRef, useState } from 'react'
import { Wand2, X } from 'lucide-react'
import { formatClock } from '../../lib/dateUtils.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { durationChoices, planDay } from './planDay.js'

export default function PlanDayDialog({ onClose }) {
  const { tasks, schedules, createSchedule } = useProductivity()
  // Frozen at open so blocks do not shift while they are being reviewed or saved.
  const [snapshot] = useState(() => ({ tasks, schedules, now: new Date() }))
  const [durations, setDurations] = useState({})
  const [skipped, setSkipped] = useState({})
  const [saving, setSaving] = useState(false)
  const [savedCount, setSavedCount] = useState(null)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const { blocks, unplaced } = planDay({ ...snapshot, durations })
  const chosen = blocks.filter((block) => !skipped[block.taskId])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function save() {
    setSaving(true)
    setError('')
    let count = 0
    try {
      for (const block of chosen) {
        await createSchedule({
          title: block.title,
          description: 'Planned from your tasks',
          starts_at: block.starts_at,
          ends_at: block.ends_at,
        })
        count += 1
        setSkipped((current) => ({ ...current, [block.taskId]: true }))
      }
      setSavedCount(count)
    } catch (saveError) {
      setError(count ? `${count} saved, then: ${saveError.message}` : saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog aria-label="Plan my day" className="sheet-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2><Wand2 size={17} /> Plan my day</h2>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close plan"><X size={17} /></button>
      </div>

      {savedCount !== null ? (
        <>
          <p className="capture-reply" role="status">
            {savedCount} focus {savedCount === 1 ? 'block' : 'blocks'} added to today’s calendar.
          </p>
          <div className="capture-actions">
            <button className="primary-button" onClick={onClose} type="button">Done</button>
          </div>
        </>
      ) : blocks.length === 0 ? (
        <p className="empty-copy">
          {unplaced.length
            ? 'There is no free time left today for another block. Tomorrow is a fine place for it.'
            : 'There are no open tasks that still need time today.'}
        </p>
      ) : (
        <>
          <p className="plan-intro">Suggested around what is already on your calendar. Untick anything you would rather leave out.</p>
          <ul className="plan-list">
            {blocks.map((block) => (
              <li className={`plan-item${skipped[block.taskId] ? ' is-skipped' : ''}`} key={block.taskId}>
                <label>
                  <input
                    checked={!skipped[block.taskId]}
                    onChange={(event) => setSkipped((current) => ({ ...current, [block.taskId]: !event.target.checked }))}
                    type="checkbox"
                  />
                  <span>
                    <time>{formatClock(block.starts_at)} – {formatClock(block.ends_at)}</time>
                    <strong>{block.taskTitle}</strong>
                    <small>{block.reason}</small>
                  </span>
                </label>
                <select
                  aria-label={`Length of ${block.taskTitle}`}
                  onChange={(event) => setDurations((current) => ({ ...current, [block.taskId]: Number(event.target.value) }))}
                  value={block.minutes}
                >
                  {durationChoices.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                </select>
              </li>
            ))}
          </ul>
          {unplaced.length > 0 && (
            <p className="plan-intro">Not enough time today for: {unplaced.map((task) => task.title).join(', ')}.</p>
          )}
          {error && <p className="inline-form-error" role="alert">{error}</p>}
          <div className="capture-actions">
            <button className="primary-button" disabled={saving || !chosen.length} onClick={save} type="button">
              {saving ? 'Saving…' : `Add ${chosen.length} to calendar`}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
