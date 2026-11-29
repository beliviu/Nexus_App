import { Pin, Plus } from 'lucide-react'
import { noteColors } from '../../../lib/productivityValidation.js'

// Notes saved before colors existed get a stable color from their id.
export function stickyColor(note) {
  if (noteColors.includes(note.color)) return note.color
  const hash = [...String(note.id)].reduce((sum, character) => sum + character.charCodeAt(0), 0)
  return noteColors[hash % noteColors.length]
}

const tilts = [-1.6, 1.1, -0.6, 1.7, -1.2, 0.5]

export default function StickyBoard({ notes, onOpen, onNew }) {
  return (
    <div className="sticky-board">
      <button className="sticky-note sticky-new" onClick={onNew} type="button">
        <Plus size={22} strokeWidth={1.6} />
        <span>New sticky</span>
      </button>
      {notes.map((note, index) => (
        <button
          className={`sticky-note sticky-${stickyColor(note)}${note.pinned ? ' is-pinned' : ''}`}
          key={note.id}
          onClick={() => onOpen(note)}
          style={{ '--tilt': `${tilts[index % tilts.length]}deg` }}
          type="button"
        >
          {note.pinned ? <Pin className="sticky-pin" size={18} aria-label="Pinned" /> : <span className="sticky-tape" aria-hidden="true" />}
          <strong>{note.title || 'Untitled'}</strong>
          <span className="sticky-body">{note.content || 'Empty note'}</span>
        </button>
      ))}
    </div>
  )
}
