// The data of a Free page: a note whose body is { type: 'canvas', … }. Every
// function here is pure. normalizeCanvas is the one place that repairs data,
// so a half-written or hand-edited body opens instead of crashing the studio.
import { noteColors } from '../../../lib/productivityValidation.js'
import { limits } from '../utils/studyConstants.js'

export const canvasKinds = ['text', 'table', 'callout', 'checklist', 'sticky']
export const paperStyles = ['theme', 'transparent', 'hvs', 'lined']

export const canvasLimits = {
  blocks: 300,
  links: 500,
  minWidth: 160,
  maxWidth: 900,
  minZoom: 0.25,
  maxZoom: 2,
  labelLength: 80,
  coordinate: 1_000_000,
  bytes: limits.noteBodyBytes,
}

const widths = { text: 280, table: 360, callout: 300, checklist: 260, sticky: 200 }
export const defaultWidth = (kind) => widths[kind] ?? widths.text

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const finite = (value, fallback) => (Number.isFinite(value) ? value : fallback)

export const isCanvasBody = (body) => isObject(body) && body.type === 'canvas'

export function emptyCanvas(paper = 'theme') {
  return {
    type: 'canvas',
    v: 1,
    blocks: [],
    links: [],
    paper: paperStyles.includes(paper) ? paper : 'theme',
    viewport: { x: 0, y: 0, zoom: 1 },
    ink: [],
  }
}

const paragraph = () => ({ type: 'paragraph' })

// A fresh starting document for each kind of block.
export function blockDocFor(kind) {
  const doc = (...content) => ({ type: 'doc', content })
  if (kind === 'callout') return doc({ type: 'callout', attrs: { kind: 'definition' }, content: [paragraph()] })
  if (kind === 'checklist') {
    return doc({ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [paragraph()] }] })
  }
  if (kind === 'table') {
    const row = (cell) => ({ type: 'tableRow', content: [0, 1, 2].map(() => ({ type: cell, content: [paragraph()] })) })
    return doc({ type: 'table', content: [row('tableHeader'), row('tableCell'), row('tableCell')] })
  }
  return doc(paragraph())
}

const newId = () => crypto.randomUUID()
const isDoc = (doc) => isObject(doc) && doc.type === 'doc' && Array.isArray(doc.content)

function cleanBlocks(input) {
  if (!Array.isArray(input)) return []
  const seen = new Set()
  return input.filter(isObject).slice(0, canvasLimits.blocks).map((raw) => {
    const kind = canvasKinds.includes(raw.kind) ? raw.kind : 'text'
    let id = typeof raw.id === 'string' && raw.id ? raw.id : newId()
    if (seen.has(id)) id = newId()
    seen.add(id)
    const block = {
      id,
      kind,
      x: clamp(finite(raw.x, 0), -canvasLimits.coordinate, canvasLimits.coordinate),
      y: clamp(finite(raw.y, 0), -canvasLimits.coordinate, canvasLimits.coordinate),
      w: clamp(finite(raw.w, defaultWidth(kind)), canvasLimits.minWidth, canvasLimits.maxWidth),
      doc: isDoc(raw.doc) ? raw.doc : blockDocFor(kind),
    }
    if (noteColors.includes(raw.color)) block.color = raw.color
    else if (kind === 'sticky') block.color = 'yellow'
    if (raw.role === 'summary') block.role = 'summary'
    return block
  })
}

function cleanLinks(input, blocks) {
  if (!Array.isArray(input)) return []
  const ids = new Set(blocks.map((block) => block.id))
  const pairs = new Set()
  const seenIds = new Set()
  const links = []
  for (const raw of input) {
    if (links.length >= canvasLimits.links) break
    if (!isObject(raw) || !ids.has(raw.from) || !ids.has(raw.to) || raw.from === raw.to) continue
    const pair = [raw.from, raw.to].sort().join('|')
    if (pairs.has(pair)) continue
    pairs.add(pair)
    let id = typeof raw.id === 'string' && raw.id ? raw.id : newId()
    if (seenIds.has(id)) id = newId()
    seenIds.add(id)
    const link = { id, from: raw.from, to: raw.to }
    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, canvasLimits.labelLength) : ''
    if (label) link.label = label
    links.push(link)
  }
  return links
}

export function normalizeCanvas(body) {
  if (!isCanvasBody(body)) return emptyCanvas()
  const blocks = cleanBlocks(body.blocks)
  const view = isObject(body.viewport) ? body.viewport : {}
  return {
    type: 'canvas',
    v: 1,
    blocks,
    links: cleanLinks(body.links, blocks),
    paper: paperStyles.includes(body.paper) ? body.paper : 'theme',
    viewport: {
      x: finite(view.x, 0),
      y: finite(view.y, 0),
      zoom: clamp(finite(view.zoom, 1), canvasLimits.minZoom, canvasLimits.maxZoom),
    },
    ink: [],
  }
}

export const canvasBytes = (body) => new TextEncoder().encode(JSON.stringify(body ?? {})).length

// 'warn' from 80% of the byte limit, 'full' at 100%.
export function sizeState(body) {
  const bytes = canvasBytes(body)
  if (bytes >= canvasLimits.bytes) return 'full'
  return bytes >= canvasLimits.bytes * 0.8 ? 'warn' : 'ok'
}
