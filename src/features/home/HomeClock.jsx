import { Battery, BatteryCharging, BatteryFull, BatteryLow, BatteryMedium } from 'lucide-react'
import { dayProgress, isoWeek } from './homeLayout.js'
import useBattery from './useBattery.js'

export const clockChoices = [
  { id: 'thin', label: 'Thin' },
  { id: 'hud', label: 'Chrono-HUD' },
  { id: 'dual', label: 'Dual-Weight' },
  { id: 'stacked', label: 'Stacked' },
  { id: 'glass', label: 'Glass' },
]

function timeOf(now, seconds = false) {
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
  }).formatToParts(now)
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? ''
  return { hour: pick('hour'), minute: pick('minute'), second: pick('second'), period: pick('dayPeriod') }
}

function BatteryMark({ battery }) {
  if (!battery) return null
  const Icon = battery.charging ? BatteryCharging : battery.level > 80 ? BatteryFull : battery.level > 45 ? BatteryMedium : battery.level > 15 ? BatteryLow : Battery
  return (
    <span className="clock-battery" title={`Battery ${battery.level}%`}>
      <Icon aria-hidden="true" size={15} strokeWidth={1.8} />
      <span>{battery.level}%</span>
    </span>
  )
}

// The time on Home, in the design the owner picked. Every design shows the
// date, the time and the greeting; some add the day's progress or what is next.
export default function HomeClock({ design = 'thin', now, greeting, day, blocks, line }) {
  const battery = useBattery(design === 'stacked' || design === 'glass')
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)
  const time = timeOf(now, design === 'hud')

  if (design === 'hud') {
    const progress = dayProgress(now, day, blocks)
    return (
      <div className="home-clock-face clock-hud">
        <p className="clock-hud-meta">W{isoWeek(now)} · {date} · {now.getFullYear()}</p>
        <p className="clock-hud-time">
          <span>{time.hour}</span><span className="clock-hud-colon">:</span><span>{time.minute}</span>
          <span className="clock-hud-side">
            <span className="clock-hud-sec">:{time.second}</span>
            {time.period && <span className="clock-hud-period">{time.period}</span>}
          </span>
        </p>
        <p className="clock-hud-label">Day progress · {progress.percent}%</p>
        <span className="clock-hud-bar" aria-hidden="true">
          <span className="clock-hud-fill" style={{ width: `${progress.percent}%` }} />
          {progress.marks.map((mark, index) => (
            <span className={`clock-hud-mark${mark * 100 <= progress.percent ? ' is-past' : ''}`} key={`${mark}-${index}`} style={{ left: `${mark * 100}%` }} />
          ))}
        </span>
        <p className="clock-greeting">{greeting}</p>
      </div>
    )
  }

  if (design === 'dual') {
    return (
      <div className="home-clock-face clock-dual">
        <p className="clock-dual-date">{date}</p>
        <p className="clock-dual-time">
          <b>{time.hour}</b><span className="clock-dual-colon">:</span><span>{time.minute}</span>
          {time.period && <small>{time.period}</small>}
        </p>
        <p className="clock-greeting">{greeting}</p>
      </div>
    )
  }

  if (design === 'stacked') {
    return (
      <div className="home-clock-face clock-stacked">
        <p className="clock-stacked-time">
          <span>{time.hour}</span>
          <span className="clock-stacked-low">{time.minute}</span>
        </p>
        <div className="clock-stacked-side">
          <BatteryMark battery={battery} />
          <p className="clock-stacked-date">{date}{time.period ? ` · ${time.period}` : ''}</p>
          <p className="clock-stacked-greeting">{greeting}</p>
        </div>
      </div>
    )
  }

  if (design === 'glass') {
    return (
      <div className="home-clock-face clock-glass">
        <p className="clock-glass-date">{date}</p>
        <BatteryMark battery={battery} />
        <p className="clock-glass-time">{time.hour}:{time.minute}{time.period && <small>{time.period}</small>}</p>
        <p className="clock-greeting">{greeting}</p>
        {line && <p className="clock-glass-line">{line}</p>}
      </div>
    )
  }

  // Thin: the original look, in the device's own time format.
  const parts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now)
  const clock = parts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim()
  return (
    <div className="home-clock-face clock-thin">
      <p className="home-date">{date}</p>
      <p className="home-clock">{clock}{time.period && <small>{time.period}</small>}</p>
      <p className="home-greeting">{greeting}</p>
    </div>
  )
}
