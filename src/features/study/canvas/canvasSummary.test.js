import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addBlock, addLink, estimateHeight } from './canvasOps.js'
import { emptyCanvas } from './canvasModel.js'
import { hasCanvasSummary, withCanvasSummary } from './canvasSummary.js'
import { bodyHasSummary, bodyWithSummary, hasSummary, withSummary } from '../utils/noteSummary.js'

const summary = { overview: 'About cells.', points: ['Cells are small'], terms: [{ term: 'Nucleus', meaning: 'the core' }] }

function sample() {
  const a = addBlock(emptyCanvas(), { kind: 'text', at: { x: 200, y: 300 } })
  const b = addBlock(a.body, { kind: 'text', at: { x: 700, y: 500 } })
  return { body: addLink(b.body, a.id, b.id), a: a.id, b: b.id }
}

test('a summary is one callout block above and left-aligned with the existing blocks', () => {
  const { body } = sample()
  const next = withCanvasSummary(body, summary)
  const found = next.blocks.filter((block) => block.role === 'summary')
  assert.equal(found.length, 1)
  assert.equal(found[0].kind, 'callout')
  assert.equal(found[0].x, 200)
  assert.ok(found[0].y + estimateHeight(found[0]) <= 300)
  assert.equal(next.blocks.length, body.blocks.length + 1)
  assert.equal(next.links.length, 1)
  assert.equal(hasCanvasSummary(next), true)
  assert.equal(hasCanvasSummary(body), false)
})

test('a second summary replaces the first', () => {
  const once = withCanvasSummary(sample().body, summary)
  const twice = withCanvasSummary(once, { ...summary, overview: 'Newer.' })
  assert.equal(twice.blocks.filter((block) => block.role === 'summary').length, 1)
  assert.equal(twice.blocks.length, once.blocks.length)
  assert.match(JSON.stringify(twice), /Newer\./)
  assert.ok(!JSON.stringify(twice).includes('About cells.'))
})

test('an empty page still gets its summary, at the origin', () => {
  const next = withCanvasSummary(emptyCanvas(), summary)
  assert.equal(next.blocks.length, 1)
  assert.deepEqual([next.blocks[0].x, next.blocks[0].y], [0, 0])
})

test('the dispatchers keep Pages on the old path', () => {
  const doc = { type: 'doc', content: [{ type: 'paragraph' }] }
  assert.deepEqual(bodyWithSummary(doc, summary), withSummary(doc, summary))
  assert.equal(bodyHasSummary(withSummary(doc, summary)), hasSummary(withSummary(doc, summary)))
  assert.equal(bodyHasSummary({}), false)
  assert.equal(bodyHasSummary(withCanvasSummary(emptyCanvas(), summary)), true)
})
