import { useMemo } from 'react'
import { Color } from 'three'
import FloatingBook from './FloatingBook.jsx'
import Instanced from './Instanced.jsx'
import { hash, rowBottoms, shelfSize, toWorld } from './libraryLayout.js'
import { Glows, part, Parts } from './SceneParts.jsx'

// The reading hall: a round, domed room whose walls are lined with books on
// two levels (a gallery between them), banners on the upper level, clerestory
// windows under the dome, a carpet to the holographic book in the middle and
// reading tables with lamps. The course shelves stand on an arc around it.

const wallHeight = 13
const lower = { from: 0.35, rows: 5, rowHeight: 0.84 }
const upper = { from: 5.95, rows: 4, rowHeight: 0.84 }
const galleryY = 5.5

function bookRows(list, slot, width, level, palette, salt) {
  const start = -width / 2 + 0.1
  const end = width / 2 - 0.1
  for (let row = 0; row < level.rows; row += 1) {
    const y = level.from + row * level.rowHeight
    list.box.push(part(toWorld(slot, [0, y - 0.04, 0]), [width, 0.08, 0.62], palette.wood, [0, -slot.angle, 0]))
    let x = start
    let index = 0
    while (x < end - 0.12) {
      const key = `${salt}:${row}:${index}`
      const thickness = 0.13 + hash(key) * 0.12
      if (x + thickness > end) break
      // Now and then a gap, or a book leaning on its neighbour.
      if (hash(key, 7) < 0.05) {
        x += 0.22
        index += 1
        continue
      }
      const height = 0.44 + hash(key, 2) * 0.22
      const shade = palette.books[Math.floor(hash(key, 3) * palette.books.length)]
      const lean = hash(key, 9) < 0.04 ? 0.18 : 0
      list.book.push(part(
        toWorld(slot, [x + thickness / 2, y + height / 2, -0.02]),
        [thickness, height, 0.42 + hash(key, 4) * 0.1],
        shade,
        [0, -slot.angle, lean],
      ))
      x += thickness + 0.01
      index += 1
    }
  }
}

function buildHall(hall, palette) {
  const list = { box: [], book: [], insideRound: [], insideDome: [], round: [], cylinder: [], litBox: [], litRound: [], pool: [] }
  const sparks = []
  const { hallRadius: R } = hall

  // Floor, medallion and walls.
  list.round.push(part([0, -0.1, 0], [R * 2 + 1, 0.2, R * 2 + 1], palette.floorTile))
  list.round.push(part([0, 0.005, 0], [R * 2 - 3, 0.01, R * 2 - 3], palette.floor))
  list.round.push(part([0, 0.012, 0], [11, 0.01, 11], palette.floorTile))
  list.round.push(part([0, 0.018, 0], [9.6, 0.01, 9.6], palette.floor))
  list.insideRound.push(part([0, wallHeight / 2, 0], [R * 2 + 1.4, wallHeight, R * 2 + 1.4], palette.hallWall))
  list.insideDome.push(part([0, wallHeight - 0.05, 0], [R * 2 + 1.4, R * 1.15, R * 2 + 1.4], palette.dome))
  list.litRound.push(part([0, wallHeight + R * 0.575 - 0.4, 0], [R * 0.5, 0.1, R * 0.5], palette.skylight))
  list.round.push(part([0, wallHeight - 0.1, 0], [R * 2 + 1.2, 0.5, R * 2 + 1.2], palette.hallTrim))

  // Bays of wall shelves between columns; the entrance bays stay open.
  const apothem = R - 0.4
  const bays = Math.max(16, Math.round((Math.PI * 2 * apothem) / 5))
  const step = (Math.PI * 2) / bays
  const bayWidth = 2 * apothem * Math.tan(step / 2) - 0.9
  for (let bay = 0; bay < bays; bay += 1) {
    const angle = bay * step
    const slot = { angle, position: [Math.sin(angle) * apothem, 0, -Math.cos(angle) * apothem] }
    const rotation = [0, -angle, 0]
    const fromDoor = Math.abs(Math.PI - angle)
    const isDoor = fromDoor < step * 0.6
    // Columns sit on the corners between bays.
    const corner = angle + step / 2
    const columnAt = [Math.sin(corner) * (apothem + 0.1), 0, -Math.cos(corner) * (apothem + 0.1)]
    list.cylinder.push(part([columnAt[0], wallHeight / 2 - 0.4, columnAt[2]], [0.9, wallHeight - 0.8, 0.9], palette.hallTrim))
    list.box.push(part([columnAt[0], 0.3, columnAt[2]], [1.2, 0.6, 1.2], palette.hallTrim, [0, -corner, 0]))

    // Clerestory windows under the dome, all the way round.
    list.litBox.push(part(toWorld(slot, [0, 11.2, -0.95]), [bayWidth * 0.5, 2.2, 0.1], palette.skylight, rotation))
    list.box.push(part(toWorld(slot, [0, 11.2, -0.88]), [0.1, 2.2, 0.06], palette.hallTrim, rotation))
    list.box.push(part(toWorld(slot, [0, 11.95, -0.88]), [bayWidth * 0.5, 0.1, 0.06], palette.hallTrim, rotation))

    if (isDoor) {
      list.litBox.push(part(toWorld(slot, [0, 2.6, -0.3]), [3, 5.2, 0.1], palette.door, rotation))
      list.box.push(part(toWorld(slot, [0, 5.4, -0.2]), [3.8, 0.5, 0.4], palette.hallTrim, rotation))
      list.pool.push(part(toWorld(slot, [0, 0.05, 2]), [6, 1, 5], palette.lampGlow, rotation))
      continue
    }

    // The bookcase itself, its books, and the gallery in front of the upper level.
    list.box.push(part(toWorld(slot, [0, 5, -0.4]), [bayWidth + 0.2, 10, 0.12], palette.wood, rotation))
    bookRows(list, slot, bayWidth, lower, palette, `l${bay}`)
    bookRows(list, slot, bayWidth, upper, palette, `u${bay}`)
    list.box.push(part(toWorld(slot, [0, galleryY - 0.05, 0.55]), [bayWidth + 1, 0.3, 1.5], palette.hallTrim, rotation))
    list.box.push(part(toWorld(slot, [0, galleryY + 0.85, 1.25]), [bayWidth + 1, 0.1, 0.12], palette.woodLight, rotation))
    for (let post = 0; post <= 6; post += 1) {
      const x = -bayWidth / 2 + (post / 6) * bayWidth
      list.box.push(part(toWorld(slot, [x, galleryY + 0.45, 1.25]), [0.07, 0.8, 0.07], palette.woodLight, rotation))
    }
    list.box.push(part(toWorld(slot, [0, 10.15, 0]), [bayWidth + 0.4, 0.3, 0.8], palette.wood, rotation))

    // Banners on every other bay of the upper level.
    if (bay % 2 === 0) {
      list.box.push(part(toWorld(slot, [0, 8.6, 1.35]), [1.25, 2.9, 0.06], palette.banner, rotation))
      list.box.push(part(toWorld(slot, [0, 10.08, 1.35]), [1.6, 0.1, 0.1], palette.woodLight, rotation))
      ;[-1, 1].forEach((side) => {
        list.litBox.push(part(toWorld(slot, [side * 0.21, 8.85, 1.4]), [0.4, 0.06, 0.03], palette.emblem, [0, -angle, side * -0.35]))
      })
    }
  }

  // The dais and its glow.
  list.round.push(part([0, 0.15, 0], [7, 0.3, 7], palette.hallTrim))
  list.round.push(part([0, 0.45, 0], [5, 0.3, 5], palette.column))
  list.round.push(part([0, 1.1, 0], [2.2, 1, 2.2], palette.column))
  list.litRound.push(part([0, 1.62, 0], [2.4, 0.05, 2.4], palette.holoGlow))
  list.pool.push(part([0, 0.62, 0], [8, 1, 8], palette.holoGlow))

  // The carpet from the door to the dais.
  const carpetFrom = 3.4
  const carpetTo = R - 0.6
  const carpetLength = carpetTo - carpetFrom
  list.box.push(part([0, 0.03, carpetFrom + carpetLength / 2], [2.6, 0.04, carpetLength], palette.carpet))
  ;[-1, 1].forEach((side) => {
    list.box.push(part([side * 1.38, 0.035, carpetFrom + carpetLength / 2], [0.16, 0.04, carpetLength], palette.carpetEdge))
  })

  // Reading tables with lamps.
  const tables = [[-5.4, 1.5], [5.4, 1.5], [-5.2, 5.6], [5.2, 5.6]]
  tables.forEach(([x, z], index) => {
    list.box.push(part([x, 0.85, z], [1.5, 0.1, 2.8], palette.woodLight))
    list.box.push(part([x, 0.42, z], [1.1, 0.8, 2.3], palette.wood))
    ;[-1, 1].forEach((side) => {
      ;[-0.6, 0.6].forEach((dz) => {
        list.box.push(part([x + side * 1.15, 0.45, z + dz], [0.55, 0.12, 0.55], palette.wood))
        list.box.push(part([x + side * 1.4, 0.8, z + dz], [0.08, 0.7, 0.55], palette.wood))
      })
    })
    list.cylinder.push(part([x, 1.15, z - 0.8], [0.06, 0.5, 0.06], palette.lampPole))
    list.litBox.push(part([x, 1.45, z - 0.8], [0.42, 0.2, 0.42], palette.tableLamp))
    list.pool.push(part([x, 0.91, z - 0.4], [2.2, 1, 2.6], palette.lampGlow))
    list.pool.push(part([x, 0.02, z], [4, 1, 5], palette.lampGlow))
    sparks.push({ position: [x, 1.45, z - 0.8], color: palette.lampGlow, strength: 0.9 })
    // A couple of books left open on the table.
    list.book.push(part([x - 0.25, 0.94, z + 0.4], [0.5, 0.06, 0.7], palette.books[index % 8], [0, 0.3, 0]))
    list.book.push(part([x + 0.3, 0.95, z + 0.9], [0.4, 0.08, 0.55], palette.books[(index + 3) % 8], [0, -0.2, 0]))
  })

  return { parts: list, sparks }
}

const tint = new Color()
const hsl = { h: 0, s: 0, l: 0 }

function bookColor(base, id) {
  tint.set(base).getHSL(hsl)
  const light = Math.min(0.78, Math.max(0.2, hsl.l + (hash(id, 11) - 0.5) * 0.24))
  const hue = (hsl.h + (hash(id, 12) - 0.5) * 0.06 + 1) % 1
  return `#${tint.setHSL(hue, Math.min(1, hsl.s * (0.75 + hash(id, 13) * 0.35)), light).getHexString()}`
}

// The course shelves: bookcases, books, chapter dividers and tap targets.
function buildShelves(shelves, slots, layouts, palette, selectedNoteId, focusedId) {
  const frame = []
  const books = []
  const plaques = []
  const highlight = []
  const hits = []
  const { width: W, height: H, depth: D, side, board } = shelfSize

  shelves.forEach((shelf, index) => {
    const slot = slots[index]
    const rotation = [0, -slot.angle, 0]
    const at = (local) => toWorld(slot, local)
    const base = palette.course(shelf.color)
    frame.push(part(at([0, H / 2, -D / 2 + 0.03]), [W, H, 0.06], palette.wood, rotation))
    ;[-1, 1].forEach((s) => frame.push(part(at([s * (W / 2 - side / 2), H / 2, 0]), [side, H, D], palette.woodLight, rotation)))
    frame.push(part(at([0, H + 0.08, 0.02]), [W + 0.2, 0.16, D + 0.1], palette.woodLight, rotation))
    frame.push(part(at([0, 0.13, 0]), [W, 0.26, D], palette.wood, rotation))
    rowBottoms.forEach((y) => frame.push(part(at([0, y - board / 2, 0]), [W - side * 2, board, D - 0.04], palette.wood, rotation)))
    // A plaque in the course colour on top, like a section sign.
    plaques.push(part(at([0, H + 0.42, 0.1]), [W * 0.55, 0.46, 0.08], base, rotation))
    if (shelf.id !== focusedId) hits.push({ ...part(at([0, H / 2, 0.15]), [W, H + 0.6, D + 0.4], '#ffffff', rotation), shelf })

    const layout = layouts.get(shelf.id)
    layout.books.forEach((placed) => {
      const selected = placed.book.id === selectedNoteId
      const z = D / 2 - 0.05 - placed.depth / 2 + (selected ? 0.3 : 0)
      const item = {
        ...part(at([placed.x, placed.y + placed.height / 2, z]), [placed.thickness, placed.height, placed.depth], bookColor(base, placed.book.id), rotation),
        book: placed.book,
        shelf,
      }
      books.push(item)
      if (selected) {
        highlight.push(part(item.position, [placed.thickness + 0.06, placed.height + 0.06, placed.depth + 0.06], palette.holoGlow, rotation))
      }
    })
    layout.dividers.forEach((divider) => {
      frame.push(part(at([divider.x, divider.y + 0.26, D / 2 - 0.3]), [0.04, 0.52, 0.5], base, rotation))
    })
  })
  return { frame, books, plaques, highlight, hits }
}

export default function Interior({ kit, palette, hall, shelves, layouts, focusedId, selectedNoteId, onShelf, onBook }) {
  const scene = useMemo(() => buildHall(hall, palette), [hall, palette])
  const shelfParts = useMemo(
    () => buildShelves(shelves, hall.slots, layouts, palette, selectedNoteId, focusedId),
    [focusedId, hall.slots, layouts, palette, selectedNoteId, shelves],
  )
  const highlightGlow = useMemo(
    () => shelfParts.highlight.map((item) => ({ position: item.position, color: palette.holoGlow, strength: 0.8 })),
    [palette.holoGlow, shelfParts.highlight],
  )

  const { book: wallBooks, ...hallParts } = scene.parts
  return (
    <>
      <Parts kit={kit} parts={{ ...hallParts, box: [...hallParts.box, ...shelfParts.frame, ...shelfParts.plaques], holoBox: shelfParts.highlight }} />
      <Instanced geometry={kit.geometries.box} items={wallBooks} material={kit.materials.solid} />
      <Instanced
        geometry={kit.geometries.box}
        items={shelfParts.books}
        material={kit.materials.solid}
        onTap={(item) => onBook(item.shelf, item.book)}
      />
      <Instanced
        geometry={kit.geometries.box}
        items={shelfParts.hits}
        material={kit.materials.hit}
        onTap={(item) => onShelf(item.shelf)}
      />
      <Glows items={scene.sparks} kit={kit} size={1.6} />
      <Glows items={highlightGlow} kit={kit} size={1.4} />
      <FloatingBook color={palette.holo} glow={palette.holoGlow} kit={kit} position={[0, 2.7, 0]} scale={1.05} tilt={0.55} />
    </>
  )
}
