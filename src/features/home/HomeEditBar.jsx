import { Check, Minus, Plus, RotateCcw } from 'lucide-react'
import { clockChoices } from './HomeClock.jsx'
import { maxScale, minScale } from './homeLayout.js'

const itemNames = { clock: 'Clock', cards: 'Cards' }

// The controls while Home is being arranged: done and reset at the top, the
// clock designs and the size of the chosen piece at the bottom.
export default function HomeEditBar({ design, onDesign, selected, onSelect, scale, onScale, onReset, onDone, deviceLabel, note }) {
  const step = (delta) => onScale(Math.min(maxScale, Math.max(minScale, Math.round((scale + delta) * 20) / 20)))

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

      <div className="home-edit-sheet" aria-label="Clock and size">
        {note && <p className="home-edit-note" role="status">{note}</p>}
        <div className="home-edit-size">
          <div className="home-edit-which" role="radiogroup" aria-label="Piece to resize">
            {Object.entries(itemNames).map(([id, label]) => (
              <button aria-checked={selected === id} key={id} onClick={() => onSelect(id)} role="radio" type="button">{label}</button>
            ))}
          </div>
          <button aria-label="Smaller" className="home-edit-step" disabled={scale <= minScale} onClick={() => step(-0.1)} type="button"><Minus size={16} /></button>
          <input
            aria-label={`${itemNames[selected]} size`}
            max={maxScale}
            min={minScale}
            onChange={(event) => onScale(Number(event.target.value))}
            step="0.05"
            type="range"
            value={scale}
          />
          <button aria-label="Bigger" className="home-edit-step" disabled={scale >= maxScale} onClick={() => step(0.1)} type="button"><Plus size={16} /></button>
          <output className="home-edit-percent">{Math.round(scale * 100)}%</output>
        </div>

        <div className="home-edit-designs" role="radiogroup" aria-label="Clock design">
          {clockChoices.map((choice) => (
            <button aria-checked={design === choice.id} className={`home-edit-design design-${choice.id}`} key={choice.id} onClick={() => onDesign(choice.id)} role="radio" type="button">
              <span aria-hidden="true" className="home-edit-sample">
                <span>{choice.id === 'dual' ? <><b>08</b>:14</> : choice.id === 'stacked' ? <>08<br />14</> : choice.id === 'thin' ? '08.14' : '08:14'}</span>
              </span>
              <small>{choice.label}</small>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
