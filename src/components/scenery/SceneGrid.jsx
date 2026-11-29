import { Check } from 'lucide-react'
import Landscape from '../ui/Landscape.jsx'
import { scenes } from './scenes.jsx'

export default function SceneGrid({ scene, onChoose }) {
  const now = new Date()
  return (
    <div className="scene-grid" role="radiogroup" aria-label="Scenery">
      {scenes.map((item) => (
        <button
          aria-checked={scene === item.id}
          className="scene-option"
          key={item.id}
          onClick={() => onChoose(item.id)}
          role="radio"
          type="button"
        >
          <span className="scene-preview"><Landscape now={now} scene={item.id} /></span>
          <span className="scene-name">{item.label}{scene === item.id && <Check size={14} />}</span>
        </button>
      ))}
    </div>
  )
}
