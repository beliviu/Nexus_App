import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pin, Plus } from 'lucide-react'
import { noteColors } from '../../../lib/productivityValidation.js'
import { noteConnections, plainText } from '../links.js'

// Notes saved before colors existed get a stable color from their id.
export function stickyColor(note) {
  if (noteColors.includes(note.color)) return note.color
  const hash = [...String(note.id)].reduce((sum, character) => sum + character.charCodeAt(0), 0)
  return noteColors[hash % noteColors.length]
}

const tilts = [-1.6, 1.1, -0.6, 1.7, -1.2, 0.5]
const pinOffset = 12

// A string hung between two pins sags a little under its own weight. One
// running nearly straight down bows to the side instead, so it does not
// lie along the middle of the notes it passes.
function stringPath(from, to) {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const sag = Math.min(70, length * 0.18) + 10
  const steep = Math.abs(to.x - from.x) < length * 0.35
  const midX = (from.x + to.x) / 2 + (steep ? Math.min(90, length * 0.3) : 0)
  const midY = (from.y + to.y) / 2 + (steep ? 0 : sag)
  return `M${from.x} ${from.y} Q${midX} ${midY} ${to.x} ${to.y}`
}

export default function StickyBoard({ notes, onOpen, onNew }) {
  const boardRef = useRef(null)
  const noteRefs = useRef(new Map())
  const [pins, setPins] = useState({})
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [active, setActive] = useState(null)
  const edges = useMemo(() => noteConnections(notes), [notes])

  // Pins sit at the top centre of each note; measure them from the real
  // layout so strings follow the grid at any screen width.
  useLayoutEffect(() => {
    const board = boardRef.current
    if (!board) return undefined
    function measure() {
      const next = {}
      noteRefs.current.forEach((element, id) => {
        next[id] = { x: element.offsetLeft + element.offsetWidth / 2, y: element.offsetTop + pinOffset }
      })
      setPins(next)
      setSize({ width: board.scrollWidth, height: board.scrollHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    return () => observer.disconnect()
  }, [notes])

  const touches = (edge) => active && (edge.from === active || edge.to === active)

  return (
    <>
      <div className={`sticky-board${active ? ' has-active' : ''}`} ref={boardRef}>
        <button className="sticky-note sticky-new" onClick={onNew} type="button">
          <Plus size={22} strokeWidth={1.6} />
          <span>New sticky</span>
        </button>
        {notes.map((note, index) => (
          <button
            className={`sticky-note sticky-${stickyColor(note)}`}
            key={note.id}
            onBlur={() => setActive(null)}
            onClick={() => onOpen(note)}
            onFocus={() => setActive(note.id)}
            onMouseEnter={() => setActive(note.id)}
            onMouseLeave={() => setActive(null)}
            ref={(element) => {
              if (element) noteRefs.current.set(note.id, element)
              else noteRefs.current.delete(note.id)
            }}
            style={{ '--tilt': `${tilts[index % tilts.length]}deg` }}
            type="button"
          >
            {note.pinned && <Pin className="sticky-starred" size={14} aria-label="Pinned to the top" />}
            <strong>{note.title || 'Untitled'}</strong>
            <span className="sticky-body">{plainText(note.content) || 'Empty note'}</span>
          </button>
        ))}

        <svg className="board-strings" width={size.width} height={size.height} aria-hidden="true">
          <defs>
            <radialGradient id="board-pin" cx=".35" cy=".35" r=".7">
              <stop offset="0" stopColor="#ff9a8c" />
              <stop offset=".45" stopColor="#d93a2e" />
              <stop offset="1" stopColor="#8f1d15" />
            </radialGradient>
          </defs>
          {edges.map((edge) => {
            const from = pins[edge.from]
            const to = pins[edge.to]
            if (!from || !to) return null
            const state = active ? (touches(edge) ? ' is-active' : ' is-dim') : ''
            return <path className={`board-string is-${edge.kind}${state}`} d={stringPath(from, to)} key={`${edge.from}-${edge.to}`} />
          })}
          {notes.map((note) => pins[note.id] && (
            <g className="board-pin" key={note.id} transform={`translate(${pins[note.id].x} ${pins[note.id].y})`}>
              <ellipse cx="1.5" cy="3.5" rx="6" ry="3" />
              <circle r="6" fill="url(#board-pin)" />
            </g>
          ))}
        </svg>
      </div>
      <p className="board-hint">
        {edges.length
          ? <><span className="board-key is-link" /> linked with [[Note title]] <span className="board-key is-tag" /> same #tag</>
          : <>Connect ideas: write <code>[[Note title]]</code> in a note, or give notes the same <code>#tag</code>.</>}
      </p>
    </>
  )
}
