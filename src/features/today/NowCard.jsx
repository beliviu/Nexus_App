import { useEffect, useState } from 'react'
import { ArrowRightLeft, Check, Clock3, Wand2 } from 'lucide-react'
import { formatClock } from '../../lib/dateUtils.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { guideNow, replanDay, todayScore, withDoneTasks } from './dayGuide.js'
import { loadDay } from './daySettings.js'
import useDay from './useDay.js'

// What to do this hour, with one tap for done, later or something else.
export default function NowCard({ onPlan, className = '' }) {
  const { tasks, schedules, updateSchedule, toggleTask, saving } = useProductivity()
  const [now, setNow] = useState(() => new Date())
  const [note, setNote] = useState('')
  const [working, setWorking] = useState(false)
  // Brings the account's day settings to this device.
  useDay()
  const marked = withDoneTasks(schedules, tasks)
  const { current, next, missed, minutesLeft } = guideNow(marked, now)
  const score = todayScore(marked, now)
  const busy = saving || working

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  async function run(task) {
    setWorking(true)
    setNote('')
    try {
      await task()
      setNow(new Date())
    } catch (error) {
      setNote(error.message)
    } finally {
      setWorking(false)
    }
  }

  async function replan(options) {
    const { moves, dropped } = replanDay({ schedules: marked, now: new Date(), day: loadDay(), ...options })
    for (const move of moves) {
      const block = schedules.find((item) => item.id === move.id)
      await updateSchedule(move.id, { ...block, starts_at: move.starts_at, ends_at: move.ends_at })
    }
    if (dropped.length) {
      const names = schedules.filter((item) => dropped.includes(item.id)).map((item) => item.title)
      setNote(`No room left today for: ${names.join(', ')}.`)
    } else if (!moves.length) {
      setNote('Nothing needed to move.')
    }
  }

  async function finish(block) {
    await updateSchedule(block.id, { ...block, done_at: new Date().toISOString() })
    const task = tasks.find((item) => item.id === block.task_id)
    if (task && !task.completed) await toggleTask(task)
  }

  const flexible = current?.kind === 'focus'

  return (
    <section className={`now-card${current ? ' is-live' : ''}${className ? ` ${className}` : ''}`} aria-label="What to do now">
      <div className="now-copy">
        <span className="now-label">
          <Clock3 size={13} />
          {current ? `Now · until ${formatClock(current.ends_at)} · ${minutesLeft} min left` : next ? `Free until ${formatClock(next.starts_at)}` : 'Now'}
        </span>
        <strong>{current ? current.title : next ? 'Free time' : 'Nothing planned for the rest of today'}</strong>
        {next && <span className="now-next">Next {formatClock(next.starts_at)}: {next.title}</span>}
        {!current && !next && score.total > 0 && (
          <span className="now-next">{score.done} of {score.total} planned blocks done today.</span>
        )}
        {missed.length > 0 && (
          <span className="now-next">
            {missed.length === 1 ? `“${missed[0].title}” slipped.` : `${missed.length} blocks slipped.`}{' '}
            <button className="text-button" disabled={busy} onClick={() => run(() => replan({}))} type="button">Find a new time</button>
          </span>
        )}
        {note && <span className="now-note" role="status">{note}</span>}
      </div>

      <div className="now-actions">
        {flexible && (
          <>
            <button className="primary-button" disabled={busy} onClick={() => run(() => finish(current))} type="button"><Check size={15} /> Done</button>
            <button className="secondary-button" disabled={busy} onClick={() => run(() => replan({ delayMinutes: 15 }))} type="button">+15 min</button>
            <button className="secondary-button" disabled={busy} onClick={() => run(() => replan({ swapId: current.id }))} type="button"><ArrowRightLeft size={14} /> Swap</button>
          </>
        )}
        {!current && !next && (
          <button className="primary-button" onClick={onPlan} type="button"><Wand2 size={15} /> Plan my day</button>
        )}
      </div>
    </section>
  )
}
