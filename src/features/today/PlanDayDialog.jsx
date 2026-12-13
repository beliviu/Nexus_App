import { useEffect, useRef, useState } from 'react'
import { Wand2, X } from 'lucide-react'
import { formatClock } from '../../lib/dateUtils.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { lengthChoices, planFullDay } from './dayGuide.js'
import RoutineEditor from './RoutineEditor.jsx'
import useDay from './useDay.js'

export default function PlanDayDialog({ onClose }) {
  const { tasks, schedules, createSchedule, updateTask } = useProductivity()
  // Frozen at open so blocks do not shift while they are being reviewed or saved.
  const [snapshot] = useState(() => ({ tasks, schedules, now: new Date() }))
  const [durations, setDurations] = useState({})
  const { day, changeDay, syncError } = useDay()
  const [skipped, setSkipped] = useState({})
  const [saving, setSaving] = useState(false)
  const [savedCount, setSavedCount] = useState(null)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const { blocks, unplaced } = planFullDay({ ...snapshot, durations, day })
  const chosen = blocks.filter((block) => !skipped[block.key])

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
          description: '',
          starts_at: block.starts_at,
          ends_at: block.ends_at,
          kind: block.kind,
          task_id: block.task_id ?? null,
        })
        if (durations[block.task_id]) await updateTask(block.task_id, { estimated_minutes: durations[block.task_id] })
        count += 1
        setSkipped((current) => ({ ...current, [block.key]: true }))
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
            {savedCount} {savedCount === 1 ? 'block' : 'blocks'} added. NEXUS will guide you from here.
          </p>
          <div className="capture-actions">
            <button className="primary-button" onClick={onClose} type="button">Done</button>
          </div>
        </>
      ) : (
        <>
          <div className="plan-day-settings">
            <label><span>Wake</span><input onChange={(event) => event.target.value && changeDay({ wake: event.target.value })} type="time" value={day.wake} /></label>
            <label><span>Sleep</span><input onChange={(event) => event.target.value && changeDay({ sleep: event.target.value })} type="time" value={day.sleep} /></label>
            <label>
              <span>Focus at most</span>
              <select onChange={(event) => changeDay({ focusHours: Number(event.target.value) })} value={day.focusHours}>
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((hours) => <option key={hours} value={hours}>{hours} h</option>)}
              </select>
            </label>
          </div>
          <RoutineEditor onChange={(routines) => changeDay({ routines })} routines={day.routines} />
          {syncError && <p className="inline-form-error" role="alert">{syncError}</p>}
          {blocks.length === 0 ? (
            <p className="empty-copy">
              {unplaced.length
                ? 'There is no free time left today for another block. Tomorrow is a fine place for it.'
                : 'There are no open tasks that still need time today.'}
            </p>
          ) : (
            <p className="plan-intro">Built around what is already on your calendar, with meals and breathing room. Untick anything you would rather leave out.</p>
          )}
          <ul className="plan-list">
            {blocks.map((block) => (
              <li className={`plan-item${skipped[block.key] ? ' is-skipped' : ''}`} key={block.key}>
                <label>
                  <input
                    checked={!skipped[block.key]}
                    onChange={(event) => setSkipped((current) => ({ ...current, [block.key]: !event.target.checked }))}
                    type="checkbox"
                  />
                  <span>
                    <time>{formatClock(block.starts_at)} – {formatClock(block.ends_at)}</time>
                    <strong>{block.title}</strong>
                    <small>{block.reason}</small>
                  </span>
                </label>
                {block.task_id && (
                  <select
                    aria-label={`Length of ${block.title}`}
                    onChange={(event) => setDurations((current) => ({ ...current, [block.task_id]: Number(event.target.value) }))}
                    value={block.minutes}
                  >
                    {[...new Set([...lengthChoices, block.minutes])].sort((left, right) => left - right).map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
          {unplaced.length > 0 && (
            <p className="plan-intro">Left for another day, to keep this one realistic: {unplaced.map((task) => task.title).join(', ')}.</p>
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
