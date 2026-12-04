// Where things stand in the Grand Library. Pure numbers, no three.js, so the
// page can use it too (e.g. to tell how many books did not fit on a shelf).
//
// Inside, the course shelves stand on an arc around the reading area, facing
// its centre, with the entrance (and the camera) at +z. One shelf is at the
// back; more shelves widen the arc, and past a point the hall grows.

export const shelfSize = { width: 4, height: 3.3, depth: 0.7, side: 0.12, board: 0.08 }
export const rowBottoms = [0.3, 1.06, 1.82, 2.58]
const rowHeight = 0.7
const innerStart = -shelfSize.width / 2 + shelfSize.side + 0.04
const innerEnd = shelfSize.width / 2 - shelfSize.side - 0.04
const sectionGap = 0.09
const dividerWidth = 0.04
const shelfStep = 4.7
const maxSpan = Math.PI * 1.5

// A stable number in [0, 1) for a string, so a book keeps its size and tint.
export function hash(text, salt = 0) {
  let value = 2166136261 ^ salt
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return ((value >>> 0) % 10000) / 10000
}

export function arrangeShelves(count) {
  const radius = Math.max(9.5, (count * shelfStep) / maxSpan)
  const step = shelfStep / radius
  const slots = Array.from({ length: count }, (_, index) => {
    const angle = (index - (count - 1) / 2) * step
    return { angle, position: [Math.sin(angle) * radius, 0, -Math.cos(angle) * radius] }
  })
  return { slots, radius, hallRadius: radius + 6.5 }
}

// A point given in a shelf's own frame (x along the shelf, y up, z out of its
// front) in world space.
export function toWorld(slot, [x, y, z]) {
  const cos = Math.cos(slot.angle)
  const sin = Math.sin(slot.angle)
  return [slot.position[0] + cos * x - sin * z, y, slot.position[2] + sin * x + cos * z]
}

// The shelf's front direction and its right-hand direction, in world space.
export function shelfAxes(slot) {
  const cos = Math.cos(slot.angle)
  const sin = Math.sin(slot.angle)
  return { front: [-sin, 0, cos], right: [cos, 0, sin] }
}

// Books in reading order, left to right and top row first, with a small
// divider where a chapter starts. Books that do not fit are counted in
// `hidden` and reached from the list instead.
export function layoutBooks(shelf) {
  const books = []
  const dividers = []
  const sectionMarks = []
  let row = 0
  let x = innerStart
  let shown = 0
  let full = false
  const rowY = (index) => rowBottoms[rowBottoms.length - 1 - index]

  for (const [sectionIndex, section] of shelf.sections.entries()) {
    if (full) break
    if (sectionIndex > 0) {
      if (x + sectionGap * 2 + dividerWidth > innerEnd) {
        row += 1
        x = innerStart
      } else {
        x += sectionGap
        dividers.push({ id: section.id, x: x + dividerWidth / 2, y: rowY(row) })
        x += dividerWidth + sectionGap
      }
    }
    if (row >= rowBottoms.length) break
    sectionMarks.push({ id: section.id, title: section.title, x, y: rowY(row), count: section.books.length })
    for (const book of section.books) {
      const thickness = 0.12 + hash(book.id, 1) * 0.07
      if (x + thickness > innerEnd) {
        row += 1
        x = innerStart
        if (row >= rowBottoms.length) {
          full = true
          break
        }
      }
      const height = 0.46 + hash(book.id, 2) * 0.17
      const depth = 0.42 + hash(book.id, 3) * 0.1
      books.push({ book, x: x + thickness / 2, y: rowY(row), thickness, height, depth })
      x += thickness + 0.008
      shown += 1
    }
  }
  return { books, dividers, sectionMarks, shown, hidden: shelf.books.length - shown, rowHeight }
}

// ---------- Camera framing ----------
//
// `view` = { width, height, bottom, right }: the canvas size in pixels and how
// much of it the 2D panels cover (the shelf list at the bottom, the reading
// panel at the side or bottom). The canvas shifts its projection so the
// middle of the uncovered part is the middle of the picture (see Lens in
// LibraryCanvas); the framing here fits things into that uncovered part.

const toRad = Math.PI / 180

export const fovFor = (aspect) => (aspect < 0.8 ? 56 : aspect < 1.2 ? 50 : 45)

// Distance at which a box of the given half width and half height fills the free part.
function fitDistance(halfWidth, halfHeight, view) {
  const tan = Math.tan((fovFor(view.width / view.height) / 2) * toRad)
  const freeWidth = Math.max(120, view.width - view.right) / view.height
  const freeHeight = Math.max(120, view.height - view.bottom) / view.height
  return Math.max(halfWidth / (tan * freeWidth), halfHeight / (tan * freeHeight))
}

const add = (a, b, scale = 1) => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale]

export function exteriorView(view) {
  const portrait = view.width < view.height
  const target = [0, portrait ? 2.4 : 2.6, portrait ? -1.5 : 2.5]
  // Portrait frames the building, a wide screen the whole island.
  const distance = portrait ? fitDistance(17, 13, view) : fitDistance(31, 22, view)
  const polar = 0.98
  return {
    target,
    position: [target[0], target[1] + distance * Math.cos(polar), target[2] + distance * Math.sin(polar)],
  }
}

export function hallView(hall, view) {
  const portrait = view.width < view.height
  const position = [0, portrait ? 8.4 : 6.6, hall.hallRadius - (portrait ? 2.4 : 3.2)]
  return { position, target: [0, portrait ? 1.4 : 2.4, -hall.radius * 0.35] }
}

export function shelfView(slot, view) {
  const { front } = shelfAxes(slot)
  const distance = fitDistance(shelfSize.width / 2 + 0.35, shelfSize.height / 2 + 0.45, view) + shelfSize.depth / 2
  const target = toWorld(slot, [0, shelfSize.height / 2 + 0.1, 0])
  return { target, position: add(add(target, front, distance), [0, 1, 0], 0.4) }
}

// The open book, with its neighbours on the shelf around it.
export function bookView(slot, placed, view) {
  const { front } = shelfAxes(slot)
  const book = toWorld(slot, [placed.x, placed.y + placed.height / 2, 0])
  // Wide screens see a good part of the shelf; on a phone the strip above the sheet is short.
  const distance = (view.right > 0 ? fitDistance(2.2, 1.3, view) : fitDistance(1.25, 0.75, view)) + shelfSize.depth / 2
  return { target: book, position: add(add(book, front, distance), [0, 1, 0], 0.3) }
}
