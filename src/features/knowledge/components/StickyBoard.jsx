import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, Plus } from 'lucide-react'
import { noteConnections } from '../links.js'
import { boardKinds, kindOf } from '../noteKinds.js'
import BoardItem, { stickyColor } from './BoardItem.jsx'

export { stickyColor }

// Board units: positions are stored in these, so a layout made on a
// laptop keeps its shape on a phone, where the board is drawn smaller.
// Each grid slot fits the largest item; items sit centred in their slot.
const cell = { width: 230, height: 250 }
const gapX = 20
const gapY = 40
const pad = 16
const tagRoom = 34
const maxCoord = 20000
const pinOffset = 12
const holdMs = 300

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const sizeOf = (note) => boardKinds[kindOf(note)]

// Phones fit two columns; wider boards use real size.
function scaleFor(width) {
  if (width >= 600) return 1
  return clamp(width / (2 * cell.width + gapX + 2 * pad), 0.55, 1)
}

function overlaps(a, b) {
  return a.x < b.x + b.width + gapX / 2 && b.x < a.x + a.width + gapX / 2
    && a.y < b.y + b.height + gapY / 2 && b.y < a.y + a.height + gapY / 2
}

// Placed items keep their spot; the rest fill grid slots that are free.
function layoutNotes(notes, overrides, columns) {
  const positions = {}
  const taken = []
  notes.forEach((note) => {
    const override = overrides[note.id]
    if (override) positions[note.id] = override
    else if (note.board_x != null && note.board_y != null) positions[note.id] = { x: note.board_x, y: note.board_y }
    if (positions[note.id]) taken.push({ ...positions[note.id], ...sizeOf(note) })
  })
  let slot = 0
  notes.forEach((note) => {
    if (positions[note.id]) return
    const size = sizeOf(note)
    for (;;) {
      const spot = {
        x: pad + (slot % columns) * (cell.width + gapX) + (cell.width - size.width) / 2,
        y: pad + Math.floor(slot / columns) * (cell.height + gapY),
      }
      slot += 1
      if (!taken.some((other) => overlaps({ ...spot, ...size }, other))) {
        positions[note.id] = spot
        taken.push({ ...spot, ...size })
        break
      }
    }
  })
  return positions
}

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

export default function StickyBoard({ notes, onOpen, onAdd, onMove }) {
  const boardRef = useRef(null)
  const addRef = useRef(null)
  const dragRef = useRef(null)
  const holdTimer = useRef(null)
  const keyTimer = useRef(null)
  const skipClick = useRef(false)
  const [boardWidth, setBoardWidth] = useState(0)
  const [overrides, setOverrides] = useState({})
  const [dragging, setDragging] = useState(null)
  const [lifted, setLifted] = useState(null)
  const [active, setActive] = useState(null)
  const [addOpen, setAddOpen] = useState(false)

  const scale = scaleFor(boardWidth)
  // The epsilon keeps an exact fit (two columns on a phone) from rounding down to one.
  const columns = Math.max(1, Math.floor((boardWidth / scale - 2 * pad + gapX) / (cell.width + gapX) + 1e-6))
  // Grid slots follow creation order (pinned first), so editing a note
  // never reshuffles the board.
  const ordered = useMemo(() => [...notes].sort((left, right) =>
    Number(right.pinned) - Number(left.pinned)
    || new Date(left.created_at ?? 0) - new Date(right.created_at ?? 0)), [notes])
  const edges = useMemo(() => noteConnections(ordered), [ordered])
  const positions = useMemo(() => {
    const placed = layoutNotes(ordered, overrides, columns)
    if (dragging) placed[dragging.id] = { x: dragging.x, y: dragging.y }
    return placed
  }, [ordered, overrides, columns, dragging])

  const bounds = ordered.reduce((edge, note) => {
    const spot = positions[note.id]
    const size = sizeOf(note)
    return {
      right: Math.max(edge.right, spot.x + size.width + pad),
      bottom: Math.max(edge.bottom, spot.y + size.height + tagRoom + pad),
    }
  }, { right: 0, bottom: cell.height + 2 * pad })
  const canvasWidth = Math.max(boardWidth, bounds.right * scale)
  const canvasHeight = bounds.bottom * scale

  useLayoutEffect(() => {
    const board = boardRef.current
    const measure = () => setBoardWidth(board.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    return () => observer.disconnect()
  }, [])

  // Drop a local position once the saved note reports it.
  useEffect(() => {
    setOverrides((current) => {
      const next = { ...current }
      notes.forEach((note) => {
        const spot = next[note.id]
        if (spot && note.board_x === spot.x && note.board_y === spot.y) delete next[note.id]
      })
      return Object.keys(next).length === Object.keys(current).length ? current : next
    })
  }, [notes])

  // While an item is held, the page must not scroll under the finger.
  useEffect(() => {
    const board = boardRef.current
    const stopScroll = (event) => { if (dragRef.current?.armed) event.preventDefault() }
    board.addEventListener('touchmove', stopScroll, { passive: false })
    return () => board.removeEventListener('touchmove', stopScroll)
  }, [])

  useEffect(() => () => {
    window.clearTimeout(holdTimer.current)
    window.clearTimeout(keyTimer.current)
  }, [])

  useEffect(() => {
    if (!addOpen) return undefined
    const close = (event) => { if (!addRef.current?.contains(event.target)) setAddOpen(false) }
    const escape = (event) => { if (event.key === 'Escape') setAddOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [addOpen])

  function save(id, spot) {
    setOverrides((current) => ({ ...current, [id]: spot }))
    Promise.resolve(onMove([{ id, board_x: spot.x, board_y: spot.y }])).catch(() => {
      setOverrides((current) => {
        const next = { ...current }
        delete next[id]
        return next
      })
    })
  }

  function handlePointerDown(event, note) {
    if (event.button !== 0) return
    dragRef.current = {
      id: note.id,
      size: sizeOf(note),
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: positions[note.id],
      // A mouse drags at once; a finger has to hold first so a swipe still scrolls.
      armed: event.pointerType !== 'touch',
      moved: false,
    }
    if (event.pointerType === 'touch') {
      holdTimer.current = window.setTimeout(() => {
        if (!dragRef.current || dragRef.current.id !== note.id) return
        dragRef.current.armed = true
        setLifted(note.id)
        navigator.vibrate?.(12)
      }, holdMs)
    }
  }

  function handlePointerMove(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.armed) {
      if (Math.hypot(dx, dy) > 8) {
        window.clearTimeout(holdTimer.current)
        dragRef.current = null
      }
      return
    }
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 4) return
      drag.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    drag.last = {
      x: Math.round(clamp(drag.origin.x + dx / scale, 0, maxCoord - drag.size.width)),
      y: Math.round(clamp(drag.origin.y + dy / scale, 0, maxCoord - drag.size.height)),
    }
    setDragging({ id: drag.id, ...drag.last })
  }

  function finishDrag(event, cancelled = false) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    window.clearTimeout(holdTimer.current)
    dragRef.current = null
    setLifted(null)
    if (drag.moved || drag.armed && event.pointerType === 'touch') skipClick.current = true
    if (drag.moved && !cancelled && drag.last) save(drag.id, drag.last)
    setDragging(null)
  }

  function handleKeyDown(event, note) {
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const step = steps[event.key]
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const distance = event.shiftKey ? 60 : 12
    const from = positions[note.id]
    const size = sizeOf(note)
    const spot = {
      x: clamp(from.x + step[0] * distance, 0, maxCoord - size.width),
      y: clamp(from.y + step[1] * distance, 0, maxCoord - size.height),
    }
    setOverrides((current) => ({ ...current, [note.id]: spot }))
    window.clearTimeout(keyTimer.current)
    keyTimer.current = window.setTimeout(() => save(note.id, spot), 400)
  }

  function tidyUp() {
    const placed = notes.filter((note) => note.board_x != null || overrides[note.id])
    if (!placed.length || !window.confirm('Put everything back in a tidy grid?')) return
    setOverrides({})
    // The page shows the error; nothing else to undo here.
    Promise.resolve(onMove(placed.map((note) => ({ id: note.id, board_x: null, board_y: null })))).catch(() => {})
  }

  // Pins go at the top centre, except on a person card, where the centre
  // is the name: there the pin holds the photo.
  const pinAt = (note) => positions[note.id] && {
    x: (positions[note.id].x + (kindOf(note) === 'person' ? 50 : sizeOf(note).width / 2)) * scale,
    y: positions[note.id].y * scale + pinOffset,
  }
  const byId = new Map(ordered.map((note) => [note.id, note]))
  const touches = (edge) => active && (edge.from === active || edge.to === active)
  const hasPlaced = notes.some((note) => note.board_x != null) || Object.keys(overrides).length > 0

  return (
    <>
      <div className="board-toolbar">
        <div className="board-add" ref={addRef}>
          <button aria-expanded={addOpen} className="primary-button" onClick={() => setAddOpen((open) => !open)} type="button">
            <Plus size={16} /> Add
          </button>
          {addOpen && (
            <div className="board-add-menu" role="menu">
              {Object.entries(boardKinds).map(([kind, { label, icon: Icon }]) => (
                <button key={kind} onClick={() => { setAddOpen(false); onAdd(kind) }} role="menuitem" type="button">
                  <span className={`board-add-icon is-${kind}`}><Icon size={17} strokeWidth={1.8} /></span>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {hasPlaced && <button className="text-button board-tidy" onClick={tidyUp} type="button"><LayoutGrid size={15} /> Tidy up</button>}
        <span className="board-tip">{matchMedia('(pointer: coarse)').matches ? 'Hold an item to move it' : 'Drag items to arrange them'}</span>
      </div>

      <div className={`sticky-board${active ? ' has-active' : ''}${dragging ? ' is-dragging' : ''}`} ref={boardRef}>
        <div className="board-canvas" style={{ width: canvasWidth, height: canvasHeight, '--scale': scale }}>
          {ordered.map((note) => {
            const spot = positions[note.id]
            const size = sizeOf(note)
            return (
              <BoardItem
                handlers={{
                  onMouseEnter: () => setActive(note.id),
                  onMouseLeave: () => setActive(null),
                  onPointerCancel: (event) => finishDrag(event, true),
                  onPointerDown: (event) => handlePointerDown(event, note),
                  onPointerMove: handlePointerMove,
                  onPointerUp: finishDrag,
                }}
                height={size.height}
                key={note.id}
                moving={dragging?.id === note.id || lifted === note.id}
                note={note}
                onFocusChange={setActive}
                onKeyMove={(event) => handleKeyDown(event, note)}
                onOpen={() => {
                  if (skipClick.current) {
                    skipClick.current = false
                    return
                  }
                  onOpen(note)
                }}
                scale={scale}
                width={size.width}
                x={spot.x}
                y={spot.y}
              />
            )
          })}

          <svg className="board-strings" width={canvasWidth} height={canvasHeight} aria-hidden="true">
            <defs>
              <radialGradient id="board-pin" cx=".35" cy=".35" r=".7">
                <stop offset="0" stopColor="#ff9a8c" />
                <stop offset=".45" stopColor="#d93a2e" />
                <stop offset="1" stopColor="#8f1d15" />
              </radialGradient>
            </defs>
            {edges.map((edge) => {
              const from = pinAt(byId.get(edge.from))
              const to = pinAt(byId.get(edge.to))
              if (!from || !to) return null
              const state = active ? (touches(edge) ? ' is-active' : ' is-dim') : ''
              return <path className={`board-string is-${edge.kind}${state}`} d={stringPath(from, to)} key={`${edge.from}-${edge.to}`} />
            })}
            {ordered.map((note) => {
              const pin = pinAt(note)
              return pin && (
                <g className="board-pin" key={note.id} transform={`translate(${pin.x} ${pin.y})`}>
                  <ellipse cx="1.5" cy="3.5" rx="6" ry="3" />
                  <circle r="6" fill="url(#board-pin)" />
                </g>
              )
            })}
          </svg>

          {notes.length === 0 && <p className="board-empty">Nothing here yet. Use Add to pin your first idea.</p>}
        </div>
      </div>
      <p className="board-hint">
        {edges.length
          ? <><span className="board-key is-link" /> linked with [[Note title]] <span className="board-key is-tag" /> same #tag</>
          : <>Connect ideas: write <code>[[Note title]]</code> in a note, or give notes the same <code>#tag</code>.</>}
      </p>
    </>
  )
}
