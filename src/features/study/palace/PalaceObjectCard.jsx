import { ArrowRight, BookOpen, Network, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { treePath } from '../components/studyFormat.js'
import { nodeTypeById, statusById } from '../utils/studyConstants.js'

// What the selected object is, and where it leads: its note, or its place
// in the Knowledge Tree when it has no note yet.
export default function PalaceObjectCard({ object, room, onOpen, onClose }) {
  const isNote = object.kind === 'note'
  const status = isNote ? null : statusById[object.status ?? 'new']
  const type = isNote ? 'Note' : nodeTypeById[object.nodeType]?.label ?? 'Concept'
  return (
    <section aria-label={object.title} className="palace-card" role="region">
      <div className="palace-card-head">
        <div className="palace-card-title">
          <span className="palace-card-kind">{type} · {room.title}</span>
          <h2>{object.title}</h2>
        </div>
        <button aria-label="Close" className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={17} />
        </button>
      </div>
      <div className="palace-card-meta">
        {status && (
          <span className={`palace-status is-${status.id}`}>
            <i aria-hidden="true" className="palace-status-dot" />{status.label}
          </span>
        )}
        {object.noteId && <span className="palace-card-hint">Tap it again to open</span>}
        {!object.noteId && <span className="palace-card-hint">No note yet</span>}
      </div>
      <div className="palace-card-actions">
        {object.noteId && (
          <button className="primary-button" onClick={() => onOpen(object)} type="button">
            <BookOpen aria-hidden="true" size={16} />Open note
          </button>
        )}
        {object.nodeId && (
          <Link
            className={object.noteId ? 'secondary-button' : 'primary-button'}
            to={treePath(object.courseId, object.nodeId)}
          >
            <Network aria-hidden="true" size={16} />Open in Knowledge Tree
            {!object.noteId && <ArrowRight aria-hidden="true" size={15} />}
          </Link>
        )}
      </div>
    </section>
  )
}
