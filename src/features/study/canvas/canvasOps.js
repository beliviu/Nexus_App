// Edits to a Free page. Every function is pure: it returns a new body and
// never changes the one it was given (so undo can keep old bodies as they are).
import { blockDocFor, canvasKinds, canvasLimits, defaultWidth, isCanvasBody, normalizeCanvas, paperStyles, sizeState } from './canvasModel.js'
import { noteColors } from '../../../lib/productivityValidation.js'

const gap = 16
const step = 40
const maxRings = 400
const childGap = 60

// Height follows the text and is not stored, so placement uses an estimate:
// a header's worth plus a line for each paragraph, heading or table row.
export function estimateHeight(block) {
  let lines = 0
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (['paragraph', 'heading', 'tableRow'].includes(node.type)) lines += 1
    if (Array.isArray(node.content)) node.content.forEach(walk)
  }
  walk(block.doc)
  return 56 + 24 * Math.max(2, lines)
}

const rectOf = (block) => ({ x: block.x, y: block.y, w: block.w, h: estimateHeight(block) })
const hits = (a, b) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

// The nearest spot at or around `at` that does not overlap a block. `slide`
// limits the search to one direction ('y' keeps x fixed), which keeps a mind
// map child on the side it was asked for.
export function freeSpot(body, at, width, slide = null) {
  const start = { x: Number.isFinite(at?.x) ? at.x : 0, y: Number.isFinite(at?.y) ? at.y : 0 }
  const rects = (body?.blocks ?? []).map(rectOf)
  const free = (x, y) => !rects.some((rect) => hits(rect, { x, y, w: width, h: 120 }))
  if (free(start.x, start.y)) return start
  for (let ring = 1; ring <= maxRings; ring += 1) {
    const d = ring * step
    const options = slide === 'y' ? [[0, d], [0, -d]]
      : slide === 'x' ? [[d, 0], [-d, 0]]
        : [[d, 0], [0, d], [-d, 0], [0, -d], [d, d], [-d, d], [-d, -d], [d, -d]]
    for (const [dx, dy] of options) {
      if (free(start.x + dx, start.y + dy)) return { x: start.x + dx, y: start.y + dy }
    }
  }
  return start
}

const canAddBlocks = (body, count = 1) => isCanvasBody(body)
  && body.blocks.length + count <= canvasLimits.blocks && sizeState(body) !== 'full'

function makeBlock(kind, spot, color) {
  const block = { id: crypto.randomUUID(), kind, x: spot.x, y: spot.y, w: defaultWidth(kind), doc: blockDocFor(kind) }
  if (color && noteColors.includes(color)) block.color = color
  return block
}

// Returns { body, id }, or null when the page is at a limit.
export function addBlock(body, { kind = 'text', at = { x: 0, y: 0 }, color } = {}) {
  if (!canAddBlocks(body)) return null
  const safeKind = canvasKinds.includes(kind) ? kind : 'text'
  const block = makeBlock(safeKind, freeSpot(body, at, defaultWidth(safeKind)), color)
  return { body: normalizeCanvas({ ...body, blocks: [...body.blocks, block] }), id: block.id }
}

const mapBlocks = (body, ids, change) => {
  const chosen = new Set(ids)
  return normalizeCanvas({ ...body, blocks: normalizeCanvas(body).blocks.map((block) => (chosen.has(block.id) ? change(block) : block)) })
}

export const moveBlocks = (body, ids, dx, dy) => mapBlocks(body, ids, (block) => ({ ...block, x: block.x + dx, y: block.y + dy }))
export const resizeBlock = (body, id, width) => mapBlocks(body, [id], (block) => ({ ...block, w: width }))
export const setBlockDoc = (body, id, doc) => mapBlocks(body, [id], (block) => ({ ...block, doc }))
export const setBlockColor = (body, id, color) => (
  noteColors.includes(color) ? mapBlocks(body, [id], (block) => ({ ...block, color })) : normalizeCanvas(body)
)

export function removeBlocks(body, ids) {
  const gone = new Set(ids)
  const current = normalizeCanvas(body)
  return normalizeCanvas({
    ...current,
    blocks: current.blocks.filter((block) => !gone.has(block.id)),
    links: current.links.filter((link) => !gone.has(link.from) && !gone.has(link.to)),
  })
}

// Copies sit a little down and to the right. The summary role is not copied,
// so a page keeps one summary.
export function duplicateBlocks(body, ids) {
  const current = normalizeCanvas(body)
  const chosen = current.blocks.filter((block) => ids.includes(block.id))
  if (!chosen.length || !canAddBlocks(body, chosen.length)) return { body: current, ids: [] }
  const map = new Map(chosen.map((block) => [block.id, crypto.randomUUID()]))
  const copies = chosen.map((block) => {
    const { role, ...rest } = block
    return { ...rest, id: map.get(block.id), x: block.x + step, y: block.y + step }
  })
  const links = current.links
    .filter((link) => map.has(link.from) && map.has(link.to))
    .map((link) => ({ ...link, id: crypto.randomUUID(), from: map.get(link.from), to: map.get(link.to) }))
  return {
    body: normalizeCanvas({ ...current, blocks: [...current.blocks, ...copies], links: [...current.links, ...links] }),
    ids: copies.map((block) => block.id),
  }
}

export function addLink(body, from, to) {
  const current = normalizeCanvas(body)
  if (current.links.length >= canvasLimits.links) return current
  return normalizeCanvas({ ...current, links: [...current.links, { id: crypto.randomUUID(), from, to }] })
}

export const setLinkLabel = (body, id, label) => {
  const current = normalizeCanvas(body)
  return normalizeCanvas({ ...current, links: current.links.map((link) => (link.id === id ? { ...link, label } : link)) })
}

export const removeLink = (body, id) => {
  const current = normalizeCanvas(body)
  return normalizeCanvas({ ...current, links: current.links.filter((link) => link.id !== id) })
}

// The mind-map move: a new text block on one side of `fromId`, already linked.
export function addChild(body, fromId, side) {
  if (!canAddBlocks(body)) return null
  const current = normalizeCanvas(body)
  const source = current.blocks.find((block) => block.id === fromId)
  if (!source) return null
  const width = defaultWidth('text')
  const spots = {
    right: { x: source.x + source.w + childGap, y: source.y },
    left: { x: source.x - width - childGap, y: source.y },
    bottom: { x: source.x, y: source.y + estimateHeight(source) + childGap },
    top: { x: source.x, y: source.y - 120 - childGap },
  }
  const wanted = spots[side] ?? spots.right
  const slide = side === 'top' || side === 'bottom' ? 'x' : 'y'
  const block = makeBlock('text', freeSpot(current, wanted, width, slide))
  const withBlock = normalizeCanvas({ ...current, blocks: [...current.blocks, block] })
  return { body: addLink(withBlock, fromId, block.id), id: block.id }
}

export const setPaper = (body, paper) => normalizeCanvas({ ...normalizeCanvas(body), paper: paperStyles.includes(paper) ? paper : 'theme' })
export const setViewport = (body, viewport) => normalizeCanvas({ ...normalizeCanvas(body), viewport })
