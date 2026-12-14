import { BatteryMedium, CalendarClock, Check, EyeOff, Minus, Plus, RotateCcw, Sprout } from 'lucide-react'
import { clockChoices } from './HomeClock.jsx'
import { widgetChoices } from './HomeWidget.jsx'
import { maxScale, minScale } from './homeLayout.js'

const tabs = [
  { id: 'clock', label: 'Clock' },
  { id: 'cards', label: 'Cards' },
  { id: 'widget', label: 'Widget' },
]

const reminderChoices = [
  { id: 'card', label: 'Card' },
  { id: 'pill', label: 'Pill' },
  { id: 'countdown', label: 'Countdown' },
]

const widgetIcons = { none: EyeOff, plant: Sprout, battery: BatteryMedium, countdown: CalendarClock }

function ClockSample({ id }) {
  if (id === 'dual') return <span><b>08</b>:14</span>
  if (id === 'stacked') return <span>08<br />14</span>
  return <span>{id === 'thin' ? '08.14' : '08:14'}</span>
}

function ReminderSample({ id }) {
  if (id === 'pill') return <span className="sample-pill"><i /><b /></span>
  if (id === 'countdown') return <span className="sample-count">79<small>min</small></span>
  return <span className="sample-card"><i /><b /></span>
}

// The controls while Home is being arranged: done and reset at the top; at
// the bottom, the piece being edited, its size and its designs.
export default function HomeEditBar({ look, onClock, onReminder, onWidget, selected, onSelect, scale, onScale, onReset, onDone, deviceLabel, note }) {
  const step = (delta) => onScale(Math.min(maxScale, Math.max(minScale, Math.round((scale + delta) * 20) / 20)))
  const noWidget = selected === 'widget' && look.widget === 'none'
  const choices = selected === 'clock'
    ? clockChoices.map((choice) => ({ ...choice, picked: look.clock === choice.id, pick: () => onClock(choice.id), sample: <ClockSample id={choice.id} /> }))
    : selected === 'cards'
      ? reminderChoices.map((choice) => ({ ...choice, picked: look.reminder === choice.id, pick: () => onReminder(choice.id), sample: <ReminderSample id={choice.id} /> }))
      : widgetChoices.map((choice) => {
        const Icon = widgetIcons[choice.id]
        return { ...choice, picked: look.widget === choice.id, pick: () => onWidget(choice.id), sample: <Icon size={22} strokeWidth={1.8} /> }
      })

  return (
    <>
      <div className="home-edit-top" role="toolbar" aria-label="Arrange Home">
        <button className="home-edit-pill" onClick={onReset} type="button"><RotateCcw size={15} /> Reset</button>
        <span className="home-edit-title">
          <strong>Arrange Home</strong>
          <small>{deviceLabel}</small>
        </span>
        <button className="home-edit-pill is-done" onClick={onDone} type="button"><Check size={16} /> Done</button>
      </div>

      <div className="home-edit-sheet" aria-label="Designs and size">
        {note && <p className="home-edit-note" role="status">{note}</p>}
        <div className="home-edit-size">
          <div className="home-edit-which" role="radiogroup" aria-label="Piece to edit">
            {tabs.map((tab) => (
              <button aria-checked={selected === tab.id} key={tab.id} onClick={() => onSelect(tab.id)} role="radio" type="button">{tab.label}</button>
            ))}
          </div>
          <button aria-label="Smaller" className="home-edit-step" disabled={noWidget || scale <= minScale} onClick={() => step(-0.1)} type="button"><Minus size={16} /></button>
          <input
            aria-label="Size"
            disabled={noWidget}
            max={maxScale}
            min={minScale}
            onChange={(event) => onScale(Number(event.target.value))}
            step="0.05"
            type="range"
            value={scale}
          />
          <button aria-label="Bigger" className="home-edit-step" disabled={noWidget || scale >= maxScale} onClick={() => step(0.1)} type="button"><Plus size={16} /></button>
          <output className="home-edit-percent">{Math.round(scale * 100)}%</output>
        </div>

        <div className="home-edit-designs" role="radiogroup" aria-label={`${tabs.find((tab) => tab.id === selected)?.label} design`}>
          {choices.map((choice) => (
            <button aria-checked={choice.picked} className={`home-edit-design design-${selected}-${choice.id}`} key={choice.id} onClick={choice.pick} role="radio" type="button">
              <span aria-hidden="true" className="home-edit-sample">{choice.sample}</span>
              <small>{choice.label}</small>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
