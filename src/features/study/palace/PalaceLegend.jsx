import { X } from 'lucide-react'
import { understandingStatuses } from '../utils/studyConstants.js'

// Tiny drawings of the 3D shapes, so the legend reads like the scene.
const shapes = [
  { id: 'concept', label: 'Concept', glyph: <polygon points="8,1.5 14,5 14,11 8,14.5 2,11 2,5" /> },
  { id: 'definition', label: 'Definition', glyph: <rect height="12" rx="1" width="8" x="4" y="2" /> },
  { id: 'formula', label: 'Formula', glyph: <polygon points="8,2 14.5,14 1.5,14" /> },
  { id: 'example', label: 'Example', glyph: <polygon points="4.5,2.5 11.5,2.5 15,8 11.5,13.5 4.5,13.5 1,8" /> },
  { id: 'process', label: 'Process', glyph: <circle cx="8" cy="8" fill="none" r="4.6" strokeWidth="2.6" /> },
  { id: 'reference', label: 'Reference', glyph: <rect height="5" rx="2.5" width="14" x="1" y="5.5" /> },
  { id: 'note', label: 'Note (book)', glyph: <rect height="6" rx="1" width="13" x="1.5" y="5" /> },
]

export default function PalaceLegend({ onClose }) {
  return (
    <aside aria-label="Legend" className="palace-panel palace-legend">
      <div className="palace-legend-head">
        <strong>How to read the palace</strong>
        <button aria-label="Close the legend" className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={15} />
        </button>
      </div>
      <p>Each course is a building, each topic a room. Concepts and notes stand inside on pedestals.</p>
      <ul className="palace-legend-grid">
        {understandingStatuses.map((status) => (
          <li className={`is-${status.id}`} key={status.id}>
            <i aria-hidden="true" className="palace-status-dot" />{status.label}
          </li>
        ))}
      </ul>
      <ul className="palace-legend-grid is-shapes">
        {shapes.map((shape) => (
          <li key={shape.id}>
            <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16">{shape.glyph}</svg>
            {shape.label}
          </li>
        ))}
      </ul>
      <p className="palace-legend-row">
        <svg aria-hidden="true" className="palace-legend-marker" height="16" viewBox="0 0 16 16" width="16">
          <polygon points="8,1 14,8 8,15 2,8" />
        </svg>
        Above a building: concepts there need review.
      </p>
      <p className="palace-legend-hint">Drag to look around · pinch or scroll to zoom · two fingers or right-drag to move.</p>
    </aside>
  )
}
