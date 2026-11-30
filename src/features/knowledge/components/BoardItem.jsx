import { ImageOff, Pin } from 'lucide-react'
import { noteColors } from '../../../lib/productivityValidation.js'
import { plainText, tagLabels } from '../links.js'
import { initials, kindOf } from '../noteKinds.js'
import useNoteImage from '../useNoteImage.js'

const tilts = [-1.6, 1.1, -0.6, 1.7, -1.2, 0.5]
const dayLabel = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: '2-digit' })

export function hashOf(value) {
  return [...String(value)].reduce((sum, character) => sum + character.charCodeAt(0), 0)
}

// Notes saved before colors existed get a stable color from their id.
export function stickyColor(note) {
  if (noteColors.includes(note.color)) return note.color
  return noteColors[hashOf(note.id) % noteColors.length]
}

function Photo({ path, className, fallback }) {
  const url = useNoteImage(path)
  if (url) return <img alt="" className={className} draggable={false} src={url} />
  return <span className={`${className} is-empty`}>{fallback}</span>
}

function Face({ note }) {
  const kind = kindOf(note)
  const details = note.details ?? {}
  const text = plainText(note.content)

  if (kind === 'photo') {
    return (
      <>
        <Photo className="polaroid-photo" fallback={<ImageOff size={22} strokeWidth={1.5} />} path={note.image_path} />
        <span className="polaroid-caption">{note.title || 'Untitled'}</span>
        <span className="polaroid-date">{note.created_at ? dayLabel.format(new Date(note.created_at)) : ''}</span>
      </>
    )
  }

  if (kind === 'clipping') {
    return (
      <>
        <span className="clipping-kicker">{details.source || 'Clipping'}</span>
        <strong className="clipping-headline">{note.title || 'Untitled'}</strong>
        <span className="clipping-body">{text || 'Paste the passage worth keeping.'}</span>
      </>
    )
  }

  if (kind === 'person') {
    return (
      <>
        <Photo className="person-photo" fallback={initials(note.title)} path={note.image_path} />
        <span className="person-copy">
          <strong>{note.title || 'Unnamed'}</strong>
          {details.role && <span className="person-role">{details.role}</span>}
          {details.contact && <small>{details.contact}</small>}
        </span>
      </>
    )
  }

  return (
    <>
      <strong>{note.title || 'Untitled'}</strong>
      <span className="sticky-body">{text || 'Empty note'}</span>
    </>
  )
}

// A red marker drawn by hand: a loose double loop, or two strokes.
function Mark({ type }) {
  if (type === 'circle') {
    return (
      <svg className="board-mark is-circle" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M54 4 C20 2 2 24 4 52 C6 84 34 98 60 95 C88 91 99 68 96 44 C93 18 72 4 44 7" />
        <path className="is-second" d="M44 7 C30 9 20 14 14 22" />
      </svg>
    )
  }
  if (type === 'cross') {
    return (
      <svg className="board-mark is-cross" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M10 12 C34 38 62 64 90 90" />
        <path d="M88 10 C62 36 38 62 12 88" />
      </svg>
    )
  }
  return null
}

export default function BoardItem({ note, width, height, scale, x, y, moving, handlers, onOpen, onFocusChange, onKeyMove }) {
  const kind = kindOf(note)
  const tags = tagLabels(note.content).slice(0, 2)
  const marked = note.mark === 'circle' || note.mark === 'cross' ? note.mark : null

  return (
    <div
      className={`board-item is-${kind}${moving ? ' is-moving' : ''}${marked ? ` has-${marked}` : ''}`}
      style={{
        left: x * scale,
        top: y * scale,
        width: width * scale,
        height: height * scale,
        '--tilt': `${tilts[hashOf(note.id) % tilts.length]}deg`,
      }}
      {...handlers}
    >
      <button
        aria-label={`${note.title || 'Untitled'}${marked === 'circle' ? ', marked urgent' : marked === 'cross' ? ', crossed out' : ''}. Arrow keys move it.`}
        className={`board-card ${kind === 'sticky' || kind === 'person' ? `sticky-${stickyColor(note)}` : ''} card-${kind}`}
        onBlur={() => onFocusChange(null)}
        onClick={onOpen}
        onContextMenu={(event) => event.preventDefault()}
        onFocus={() => onFocusChange(note.id)}
        onKeyDown={onKeyMove}
        type="button"
      >
        {note.pinned && <Pin className="sticky-starred" size={14} aria-label="Pinned to the top" />}
        <Face note={note} />
      </button>
      <Mark type={marked} />
      {tags.length > 0 && (
        <span className="board-hangtags" aria-hidden="true">
          {tags.map((tag, index) => <span className="board-hangtag" key={tag} style={{ '--swing': `${index ? 7 : -5}deg` }}>#{tag}</span>)}
        </span>
      )}
    </div>
  )
}
