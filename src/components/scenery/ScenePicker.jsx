import { useEffect, useRef } from 'react'
import { Check, Image, X } from 'lucide-react'
import Landscape from '../ui/Landscape.jsx'
import { scenes } from './scenes.jsx'

export default function ScenePicker({ scene, now, onChoose, onClose }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog aria-label="Choose scenery" className="sheet-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2><Image size={17} /> Scenery</h2>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close scenery"><X size={17} /></button>
      </div>
      <p className="plan-intro">The sun, moon, and sky follow your local time.</p>
      <div className="scene-grid" role="radiogroup" aria-label="Scenery">
        {scenes.map((item) => (
          <button
            aria-checked={scene === item.id}
            className="scene-option"
            key={item.id}
            onClick={() => { onChoose(item.id); onClose() }}
            role="radio"
            type="button"
          >
            <span className="scene-preview"><Landscape now={now} scene={item.id} /></span>
            <span className="scene-name">{item.label}{scene === item.id && <Check size={14} />}</span>
          </button>
        ))}
      </div>
    </dialog>
  )
}
