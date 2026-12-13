import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Maximize2, Minimize2 } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { formatClock, getLocalDateKey } from '../../../lib/dateUtils.js'

const tones = ['lavender', 'sage', 'peach', 'sky']
const weekday = new Intl.DateTimeFormat('en', { weekday: 'short' })
const monthYear = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const shortMonth = new Intl.DateTimeFormat('en', { month: 'short' })
const slotLabel = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric' })

function dateFromKey(key) {
  return new Date(`${key}T00:00:00`)
}

function shiftKey(key, days) {
  const date = dateFromKey(key)
  date.setDate(date.getDate() + days)
  return getLocalDateKey(date)
}

function weekKeys(key) {
  const date = dateFromKey(key)
  const monday = shiftKey(key, -((date.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => shiftKey(monday, index))
}

function hoursOf(date, dayStart) {
  return (date - dayStart) / 3_600_000
}

function toneFor(id) {
  const hash = [...String(id)].reduce((sum, character) => sum + character.charCodeAt(0), 0)
  return tones[hash % tones.length]
}

function hourLabel(hour) {
  const date = new Date(2000, 0, 1, hour)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).format(date)
}

// Places overlapping events side by side, like a paper diary split into lanes.
function layoutDay(events) {
  const placed = []
  let cluster = []
  let clusterEnd = -Infinity
  const finishCluster = () => {
    const laneCount = Math.max(1, ...cluster.map((item) => item.lane + 1))
    cluster.forEach((item) => placed.push({ ...item, laneCount }))
    cluster = []
  }
  events.forEach((event) => {
    if (event.start >= clusterEnd && cluster.length) finishCluster()
    const laneEnds = []
    cluster.forEach((item) => { laneEnds[item.lane] = Math.max(laneEnds[item.lane] ?? -Infinity, item.end) })
    let lane = laneEnds.findIndex((end) => end <= event.start)
    if (lane === -1) lane = laneEnds.length
    cluster.push({ ...event, lane })
    clusterEnd = Math.max(clusterEnd, event.end)
  })
  if (cluster.length) finishCluster()
  return placed
}

export default function CalendarView({ schedules, tasks, selectedDate, onSelectDate, onPickSlot, onOpenEvent }) {
  const [view, setView] = useState(() => (window.matchMedia('(min-width: 900px)').matches ? 'week' : 'day'))
  const [now, setNow] = useState(() => new Date())
  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const scrollRef = useRef(null)
  // Full screen uses a modal dialog, so it covers the menus on every screen.
  const [full, setFull] = useState(false)
  const dialogRef = useRef(null)
  const hourHeight = full ? 76 : 64
  const todayKey = getLocalDateKey(now)
  const dayKeys = view === 'week' ? weekKeys(selectedDate) : [selectedDate]

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const days = useMemo(() => dayKeys.map((key) => {
    const dayStart = dateFromKey(key)
    const dayEnd = dateFromKey(shiftKey(key, 1))
    const events = schedules
      .filter((event) => new Date(event.starts_at) < dayEnd && new Date(event.ends_at) > dayStart)
      .map((event) => ({
        event,
        start: Math.max(0, hoursOf(new Date(event.starts_at), dayStart)),
        end: Math.min(24, hoursOf(new Date(event.ends_at), dayStart)),
      }))
      .sort((left, right) => left.start - right.start || right.end - left.end)
    const dueTasks = tasks
      .filter((task) => task.due_at && getLocalDateKey(new Date(task.due_at)) === key)
      .sort((left, right) => Number(left.completed) - Number(right.completed) || new Date(left.due_at) - new Date(right.due_at))
    return { key, date: dayStart, events: layoutDay(events), dueTasks }
  }), [dayKeys.join(), schedules, tasks])

  const allEvents = days.flatMap((day) => day.events)
  const startHour = Math.min(7, ...allEvents.map((item) => Math.floor(item.start)))
  const endHour = Math.max(22, ...allEvents.map((item) => Math.ceil(item.end)))
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index)

  // Today opens around the current time; other days on their first block,
  // so a 9 AM meeting is never hidden.
  useEffect(() => {
    const firstBlock = allEvents.length ? Math.floor(Math.min(...allEvents.map((item) => item.start))) : 8
    const focusHour = dayKeys.includes(todayKey) ? now.getHours() - 1 : firstBlock
    if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, (focusHour - startHour) * hourHeight)
  }, [view, selectedDate, full])

  useEffect(() => {
    if (full && !dialogRef.current.open) dialogRef.current.showModal()
  }, [full])

  const first = dateFromKey(dayKeys[0])
  const last = dateFromKey(dayKeys.at(-1))
  const title = first.getMonth() === last.getMonth()
    ? monthYear.format(first)
    : `${shortMonth.format(first)} – ${monthYear.format(last)}`
  const nowOffset = (hoursOf(now, dateFromKey(todayKey)) - startHour) * hourHeight

  const card = (
    <Card className="calendar-card">
      <div className="calendar-toolbar">
        <h2><CalendarDays size={18} /> {title}</h2>
        <div className="calendar-controls">
          <button className="secondary-button calendar-today" onClick={() => onSelectDate(getLocalDateKey())} type="button">Today</button>
          <button className="icon-button" onClick={() => onSelectDate(shiftKey(selectedDate, view === 'week' ? -7 : -1))} type="button" aria-label={view === 'week' ? 'Previous week' : 'Previous day'}><ChevronLeft size={17} /></button>
          <button className="icon-button" onClick={() => onSelectDate(shiftKey(selectedDate, view === 'week' ? 7 : 1))} type="button" aria-label={view === 'week' ? 'Next week' : 'Next day'}><ChevronRight size={17} /></button>
          <div className="segmented calendar-views" role="radiogroup" aria-label="Calendar view">
            {['day', 'week'].map((option) => (
              <button aria-checked={view === option} key={option} onClick={() => setView(option)} role="radio" type="button">
                {option === 'day' ? 'Day' : 'Week'}
              </button>
            ))}
          </div>
          <button aria-label={full ? 'Exit full screen' : 'Full screen'} aria-pressed={full} className="icon-button" onClick={() => setFull((value) => !value)} type="button">
            {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </div>

      {view === 'day' && (
        // Phones only: a week at a glance for jumping between days.
        <div className="calendar-week-strip" role="group" aria-label="Days this week">
          {weekKeys(selectedDate).map((key) => {
            const date = dateFromKey(key)
            const busy = schedules.some((event) => getLocalDateKey(new Date(event.starts_at)) === key)
            return (
              <button
                aria-label={`${slotLabel.format(date)}${busy ? ', has events' : ''}`}
                aria-pressed={key === selectedDate}
                className={`calendar-strip-day${key === todayKey ? ' is-today' : ''}`}
                key={key}
                onClick={() => onSelectDate(key)}
                type="button"
              >
                <small>{weekday.format(date)}</small>
                <strong>{date.getDate()}</strong>
                <i className={busy ? 'is-busy' : ''} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}

      <div className={`calendar-frame is-${view}`}>
        <div className="calendar-head" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}>
          <span />
          {days.map((day) => (
            <button
              className={`calendar-day-head${day.key === selectedDate ? ' is-selected' : ''}${day.key === todayKey ? ' is-today' : ''}`}
              key={day.key}
              onClick={() => onSelectDate(day.key)}
              type="button"
            >
              <small>{weekday.format(day.date)}</small>
              <strong>{day.date.getDate()}</strong>
            </button>
          ))}
          {/* No deadlines in view: the row would only take room from the day. */}
          {days.some((day) => day.dueTasks.length > 0) && (
            <>
              <span className="calendar-gutter-label">Tasks</span>
              {days.map((day) => (
                <div className="calendar-task-lane" key={day.key}>
                  {day.dueTasks.slice(0, view === 'week' ? 2 : 6).map((task) => (
                    <span className={`calendar-task${task.completed ? ' is-done' : ''}`} key={task.id} title={`${task.title} · ${formatClock(task.due_at)}`}>
                      <CircleCheck size={11} /> {task.title}
                    </span>
                  ))}
                  {view === 'week' && day.dueTasks.length > 2 && <span className="calendar-more">+{day.dueTasks.length - 2} more</span>}
                </div>
              ))}
            </>
          )}
        </div>

        <div className="calendar-scroll" ref={scrollRef}>
          <div className="calendar-grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="calendar-hours">
              {hours.map((hour) => (
                <span key={hour} style={{ height: hourHeight }}>{hourLabel(hour)}</span>
              ))}
            </div>
            {days.map((day) => (
              <div className={`calendar-day${day.key === todayKey ? ' is-today' : ''}`} key={day.key}>
                {hours.map((hour) => (
                  <button
                    aria-label={`Add event on ${slotLabel.format(day.date)} at ${hourLabel(hour)}`}
                    className="calendar-slot"
                    key={hour}
                    onClick={() => onPickSlot(day.key, hour)}
                    style={{ height: hourHeight }}
                    type="button"
                  />
                ))}
                {day.events.map(({ event, start, end, lane, laneCount }) => {
                  const height = Math.max((end - start) * hourHeight - 3, 24)
                  return (
                    <button
                      className={`calendar-event tone-${toneFor(event.id)}${height < 44 ? ' is-short' : ''}${event.kind === 'rest' ? ' is-rest' : ''}${event.done_at ? ' is-done' : ''}`}
                      key={event.id}
                      onClick={() => onOpenEvent(event)}
                      style={{
                        top: (start - startHour) * hourHeight + 1,
                        height,
                        left: `calc(${(lane / laneCount) * 100}% + 3px)`,
                        width: `calc(${100 / laneCount}% - 6px)`,
                      }}
                      title={`${event.title} · ${formatClock(event.starts_at)} – ${formatClock(event.ends_at)}`}
                      type="button"
                    >
                      <strong>{event.done_at ? '✓ ' : ''}{event.title}</strong>
                      <small>{formatClock(event.starts_at)} – {formatClock(event.ends_at)}</small>
                    </button>
                  )
                })}
                {day.key === todayKey && nowOffset >= 0 && nowOffset <= hours.length * hourHeight && (
                  <span className="calendar-now" style={{ top: nowOffset }} aria-label={`Now, ${formatClock(now)}`} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="calendar-hint">{touch ? 'Tap' : 'Click'} an empty hour to plan something there · {touch ? 'tap' : 'click'} a block to edit it</p>
    </Card>
  )

  if (!full) return card
  return (
    <dialog aria-label="Calendar, full screen" className="calendar-full" onClose={() => setFull(false)} ref={dialogRef}>
      {card}
    </dialog>
  )
}
