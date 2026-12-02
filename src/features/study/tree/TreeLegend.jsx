import { X } from 'lucide-react'
import { understandingStatuses } from '../utils/studyConstants.js'
import { markers } from './RelationEdge.jsx'

const lines = [
  { id: 'parent_of', label: 'Part of (hierarchy)' },
  { id: 'related_to', label: 'Related to' },
  { id: 'prerequisite_of', label: 'Learn first' },
  { id: 'example_of', label: 'Example of' },
  { id: 'contrasts_with', label: 'Contrasts with' },
]

export default function TreeLegend({ onClose }) {
  return (
    <aside aria-label="Legend" className="tree-legend" id="tree-legend">
      <div className="tree-legend-head">
        <strong>How to read the tree</strong>
        <button aria-label="Close the legend" className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={15} />
        </button>
      </div>
      <p>Solid lines run from a big idea to its parts. Lighter lines are free relations between any two concepts.</p>
      <ul className="tree-legend-lines">
        {lines.map((line) => (
          <li key={line.id}>
            <svg aria-hidden="true" className={`tree-edge is-${line.id}`} height="10" viewBox="0 0 34 10" width="34">
              <path className="react-flow__edge-path" d="M2 5H30" markerEnd={markers[line.id]} />
            </svg>
            {line.label}
          </li>
        ))}
      </ul>
      <ul className="tree-legend-status">
        {understandingStatuses.map((status) => (
          <li className={`is-${status.id}`} key={status.id}>
            <i aria-hidden="true" className="tree-status-dot" />{status.label}
          </li>
        ))}
      </ul>
    </aside>
  )
}
