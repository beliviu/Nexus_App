// A NEXUS Core summary on a Free page: a callout block marked role 'summary',
// placed above and aligned with the left of the other blocks. A newer summary
// replaces it.
import { summaryBlock } from '../utils/noteSummary.js'
import { normalizeCanvas } from './canvasModel.js'
import { estimateHeight, removeBlocks } from './canvasOps.js'

const summaryWidth = 360
const summaryGap = 40

export const hasCanvasSummary = (body) => normalizeCanvas(body).blocks.some((block) => block.role === 'summary')

export function withCanvasSummary(body, summary) {
  const old = normalizeCanvas(body).blocks.filter((block) => block.role === 'summary').map((block) => block.id)
  const rest = removeBlocks(body, old)
  const block = {
    id: crypto.randomUUID(),
    kind: 'callout',
    role: 'summary',
    x: 0,
    y: 0,
    w: summaryWidth,
    doc: { type: 'doc', content: [summaryBlock(summary)] },
  }
  if (rest.blocks.length) {
    block.x = Math.min(...rest.blocks.map((other) => other.x))
    block.y = Math.min(...rest.blocks.map((other) => other.y)) - estimateHeight(block) - summaryGap
  }
  return normalizeCanvas({ ...rest, blocks: [...rest.blocks, block] })
}
