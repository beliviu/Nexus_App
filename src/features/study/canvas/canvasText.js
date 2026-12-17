// The text of a Free page, for search, Summarise, Questions and the
// Knowledge Tree (all of which read study_notes.plain_text, never the body).
import { documentToPlainText } from '../utils/noteText.js'
import { limits } from '../utils/studyConstants.js'
import { normalizeCanvas } from './canvasModel.js'

// Blocks whose tops are this close belong to one visual row.
const rowTolerance = 60
const titleLength = 60

export function blockTitle(block) {
  const line = documentToPlainText(block?.doc).split('\n').map((part) => part.trim()).find(Boolean) ?? ''
  return line.slice(0, titleLength)
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// Rows from top to bottom, blocks left to right inside a row, ties by id.
export function readingOrder(blocks) {
  const sorted = [...blocks].sort((a, b) => a.y - b.y || a.x - b.x || byId(a, b))
  const rows = []
  for (const block of sorted) {
    const row = rows.at(-1)
    if (row && block.y - row[0].y <= rowTolerance) row.push(block)
    else rows.push([block])
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x || byId(a, b)))
}

export function canvasToPlainText(body) {
  const canvas = normalizeCanvas(body)
  const ordered = readingOrder(canvas.blocks)
  const main = ordered.map((block) => documentToPlainText(block.doc)).filter(Boolean).join('\n\n')

  const titles = new Map(canvas.blocks.map((block) => [block.id, blockTitle(block) || 'Untitled block']))
  const lines = canvas.links.map((link) => `${titles.get(link.from)} → ${titles.get(link.to)}${link.label ? ` (${link.label})` : ''}`)
  const connections = lines.length ? `\n\nConnections:\n${lines.join('\n')}` : ''

  // Past the database limit a save would fail for good, so the extras go first.
  const whole = main + connections
  if (whole.length <= limits.notePlainText) return whole.trim()
  return main.slice(0, limits.notePlainText).trim()
}
