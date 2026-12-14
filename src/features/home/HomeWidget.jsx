import { CalendarClock } from 'lucide-react'
import { todayScore } from '../today/dayGuide.js'
import { countdownTarget, dayBattery, formatSpan, plantStage } from './widgets.js'

export const widgetChoices = [
  { id: 'none', label: 'None' },
  { id: 'plant', label: 'Plant' },
  { id: 'battery', label: 'Day battery' },
  { id: 'countdown', label: 'Countdown' },
]

// A small plant that grows with the planned blocks finished today, and
// starts again from a seed tomorrow.
function Plant({ stage }) {
  const stem = [0, 16, 30, 44, 56, 62][stage]
  const top = 108 - stem
  const leaves = [
    { at: 0.35, side: -1, min: 1 },
    { at: 0.45, side: 1, min: 1 },
    { at: 0.62, side: -1, min: 3 },
    { at: 0.7, side: 1, min: 3 },
    { at: 0.86, side: -1, min: 4 },
  ]
  return (
    <svg aria-hidden="true" className="widget-plant-art" data-stage={stage} viewBox="0 0 120 140">
      <ellipse className="plant-shadow" cx="60" cy="136" rx="30" ry="3.5" />
      {stage > 0 && (
        <g className="plant-sway">
          <path className="plant-stem" d={`M60 108 C 58 ${108 - stem * 0.4}, 62 ${108 - stem * 0.7}, 60 ${top}`} />
          {leaves.filter((leaf) => stage >= leaf.min).map((leaf, index) => {
            const y = 108 - stem * leaf.at
            const size = stage === 1 ? 0.7 : 1
            return (
              <path
                className="plant-leaf"
                d={`M60 ${y} q ${leaf.side * 14 * size} ${-12 * size} ${leaf.side * 26 * size} ${-6 * size} q ${leaf.side * -10 * size} ${12 * size} ${leaf.side * -26 * size} ${6 * size} z`}
                key={index}
                style={{ animationDelay: `${index * 90}ms` }}
              />
            )
          })}
          {stage === 4 && <ellipse className="plant-bud" cx="60" cy={top - 4} rx="5" ry="7" />}
          {stage === 5 && (
            <g className="plant-flower" transform={`translate(60 ${top - 6})`}>
              {[0, 72, 144, 216, 288].map((turn) => (
                <ellipse className="plant-petal" cx="0" cy="-8" key={turn} rx="6" ry="9" transform={`rotate(${turn})`} />
              ))}
              <circle className="plant-heart" r="5" />
            </g>
          )}
        </g>
      )}
      <path className="plant-pot" d="M38 108 h44 l-5 28 h-34 z" />
      <rect className="plant-rim" height="8" rx="3" width="52" x="34" y="104" />
      <ellipse className="plant-soil" cx="60" cy="105" rx="22" ry="3" />
      {stage === 0 && <ellipse className="plant-seed" cx="60" cy="101.5" rx="5" ry="3.6" />}
    </svg>
  )
}

export default function HomeWidget({ kind, now, day, blocks, tasks }) {
  if (kind === 'plant') {
    const score = todayScore(blocks, now)
    const { stage, label } = plantStage(score)
    return (
      <div className="home-widget widget-plant">
        <Plant stage={stage} />
        <span className="widget-text">
          <strong>{label}</strong>
          <small>{score.total ? `${score.done} of ${score.total} blocks done today` : 'Plan your day to plant it'}</small>
        </span>
      </div>
    )
  }

  if (kind === 'battery') {
    const battery = dayBattery(now, day, blocks)
    const windowMinutes = battery.percent ? battery.minutesLeft / (battery.percent / 100) : 1
    const planned = Math.min(battery.percent, (battery.plannedLeft / windowMinutes) * 100)
    const level = battery.percent > 50 ? 'is-high' : battery.percent > 20 ? 'is-mid' : 'is-low'
    return (
      <div className={`home-widget widget-battery ${level}`}>
        <span className="widget-battery-head">
          <strong>Day battery</strong>
          <small>{battery.percent}%</small>
        </span>
        <span aria-hidden="true" className="widget-battery-cell">
          <span className="widget-battery-fill" style={{ width: `${battery.percent}%` }} />
          <span className="widget-battery-planned" style={{ width: `${planned}%` }} />
        </span>
        <small className="widget-battery-line">
          {battery.minutesLeft ? `${formatSpan(battery.minutesLeft)} left · ${formatSpan(battery.freeLeft)} still free` : 'The day is done. Rest well.'}
        </small>
      </div>
    )
  }

  if (kind === 'countdown') {
    const target = countdownTarget(tasks, now)
    return (
      <div className="home-widget widget-countdown">
        {target ? (
          <>
            <p className="widget-countdown-number">
              {target.days === 0 ? 'Today' : target.days === 1 ? 'Tomorrow' : <>{target.days}<small>days</small></>}
            </p>
            <span className="widget-text">
              <strong>{target.title}</strong>
              <small>
                <CalendarClock aria-hidden="true" size={12} />
                {new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(target.due)}
              </small>
            </span>
          </>
        ) : (
          <span className="widget-text">
            <strong>No deadlines ahead</strong>
            <small>Add a due date to a task to count down to it.</small>
          </span>
        )}
      </div>
    )
  }

  return null
}
