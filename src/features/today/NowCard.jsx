import { useEffect, useState } from 'react'
import { ArrowRightLeft, Check, Clock3, Wand2 } from 'lucide-react'
import { formatClock } from '../../lib/dateUtils.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { guideNow, replanDay, todayScore, withDoneTasks } from './dayGuide.js'
import { loadDay } from './daySettings.js'
import useDay from './useDay.js'

// What to do this hour, with one tap for done, later or something else.
// `variant`: 'card' (the full card), 'pill' (one line) or 'countdown'.
export default function NowCard({ onPlan, className = '', variant = 'card' }) {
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
  const slipped = missed.length > 0 && (
    <span className="now-next">
      {missed.length === 1 ? `“${missed[0].title}” slipped.` : `${missed.length} blocks slipped.`}{' '}
      <button className="text-button" disabled={busy} onClick={() => run(() => replan({}))} type="button">Find a new time</button>
    </span>
  )

  // One line with a thin progress edge: the quietest way to show the hour.
  if (variant === 'pill') {
    const elapsed = current ? Math.min(100, Math.max(0, ((now - new Date(current.starts_at)) / (new Date(current.ends_at) - new Date(current.starts_at))) * 100)) : 0
    return (
      <section className={`now-pill${current ? ' is-live' : ''}${className ? ` ${className}` : ''}`} aria-label="What to do now">
        <div className="now-pill-row">
          <span aria-hidden="true" className="now-pill-dot" />
          <span className="now-pill-text">
            <strong>{current ? current.title : next ? 'Free time' : 'Nothing planned'}</strong>
            <small>{current ? `until ${formatClock(current.ends_at)} · ${minutesLeft} min left` : next ? `Next ${formatClock(next.starts_at)}: ${next.title}` : score.total ? `${score.done} of ${score.total} blocks done` : 'for the rest of today'}</small>
          </span>
          {flexible && (
            <button aria-label={`Done: ${current.title}`} className="now-pill-action" disabled={busy} onClick={() => run(() => finish(current))} type="button"><Check size={17} /></button>
          )}
          {!current && !next && (
            <button aria-label="Plan my day" className="now-pill-action" onClick={onPlan} type="button"><Wand2 size={16} /></button>
          )}
        </div>
        {current && <span aria-hidden="true" className="now-pill-progress" style={{ width: `${elapsed}%` }} />}
        {(slipped || note) && (
          <div className="now-pill-extra">
            {slipped}
            {note && <span className="now-note" role="status">{note}</span>}
          </div>
        )}
      </section>
    )
  }

  // The minutes left, big: for people who work against the clock.
  if (variant === 'countdown') {
    const until = current ? new Date(current.ends_at) : next ? new Date(next.starts_at) : null
    const left = until ? Math.max(0, Math.round((until - now) / 60_000)) : 0
    return (
      <section className={`now-countdown${current ? ' is-live' : ''}${className ? ` ${className}` : ''}`} aria-label="What to do now">
        {until ? (
          <>
            <p className="now-countdown-number">
              {left < 100 ? <>{left}<small>min</small></> : <>{Math.floor(left / 60)}<small>h</small>{String(left % 60).padStart(2, '0')}<small>m</small></>}
            </p>
            <p className="now-countdown-label">
              {current ? <>left for <strong>{current.title}</strong></> : <>until <strong>{next.title}</strong></>}
            </p>
            <p className="now-next">{current ? `Until ${formatClock(current.ends_at)}${next ? ` · then ${next.title}` : ''}` : `Free until ${formatClock(next.starts_at)}`}</p>
          </>
        ) : (
          <p className="now-countdown-label"><strong>Nothing planned</strong> for the rest of today{score.total ? ` · ${score.done} of ${score.total} done` : ''}</p>
        )}
        {slipped}
        {note && <span className="now-note" role="status">{note}</span>}
        <div className="now-actions">
          {flexible && (
            <>
              <button className="primary-button" disabled={busy} onClick={() => run(() => finish(current))} type="button"><Check size={15} /> Done</button>
              <button className="secondary-button" disabled={busy} onClick={() => run(() => replan({ delayMinutes: 15 }))} type="button">+15 min</button>
              <button aria-label="Swap" className="secondary-button" disabled={busy} onClick={() => run(() => replan({ swapId: current.id }))} type="button"><ArrowRightLeft size={14} /></button>
            </>
          )}
          {!current && !next && (
            <button className="primary-button" onClick={onPlan} type="button"><Wand2 size={15} /> Plan my day</button>
          )}
        </div>
      </section>
    )
  }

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
        {slipped}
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
