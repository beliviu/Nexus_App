import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  blockDocFor, canvasBytes, canvasKinds, canvasLimits, defaultWidth, emptyCanvas, isCanvasBody, normalizeCanvas, paperStyles, sizeState,
} from './canvasModel.js'

test('isCanvasBody only accepts bodies marked canvas', () => {
  assert.equal(isCanvasBody({ type: 'canvas' }), true)
  assert.equal(isCanvasBody({ type: 'doc', content: [] }), false)
  assert.equal(isCanvasBody({}), false)
  assert.equal(isCanvasBody(null), false)
  assert.equal(isCanvasBody([]), false)
  assert.equal(isCanvasBody('canvas'), false)
})

test('emptyCanvas is already normal', () => {
  const body = emptyCanvas('hvs')
  assert.deepEqual(normalizeCanvas(body), body)
  assert.equal(body.paper, 'hvs')
  assert.deepEqual(body.ink, [])
})

test('normalizeCanvas repairs a corrupt body', () => {
  const body = normalizeCanvas({
    type: 'canvas',
    blocks: [{ id: 'a', kind: 'bogus', x: NaN, y: 1e12, w: 5, doc: null }],
    links: [{ id: 'l', from: 'a', to: 'gone' }, { id: 'l2', from: 'a', to: 'a' }],
    paper: 'neon',
  })
  assert.equal(body.v, 1)
  assert.equal(body.blocks.length, 1)
  const [block] = body.blocks
  assert.equal(block.kind, 'text')
  assert.equal(block.x, 0)
  assert.equal(block.y, 1000000)
  assert.equal(block.w, canvasLimits.minWidth)
  assert.equal(block.doc.type, 'doc')
  assert.deepEqual(body.links, [])
  assert.equal(body.paper, 'theme')
  assert.deepEqual(body.ink, [])
  assert.deepEqual(body.viewport, { x: 0, y: 0, zoom: 1 })
})

test('normalizeCanvas fixes duplicate ids, non-array fields and duplicate links', () => {
  const dup = normalizeCanvas({
    type: 'canvas',
    blocks: [{ id: 'a', kind: 'text', x: 0, y: 0, w: 200 }, { id: 'a', kind: 'sticky', x: 10, y: 10, w: 200 }, { id: 'b', kind: 'text', x: 0, y: 300, w: 200 }],
    links: [{ id: 'l1', from: 'a', to: 'b' }, { id: 'l2', from: 'b', to: 'a' }],
  })
  assert.equal(new Set(dup.blocks.map((block) => block.id)).size, 3)
  assert.equal(dup.links.length, 1)
  const junk = normalizeCanvas({ type: 'canvas', blocks: 'x', links: 7, viewport: 'no' })
  assert.deepEqual([junk.blocks, junk.links], [[], []])
  assert.deepEqual(junk.viewport, { x: 0, y: 0, zoom: 1 })
})

test('normalizeCanvas clamps zoom and keeps a valid summary role', () => {
  const body = normalizeCanvas({ type: 'canvas', viewport: { x: 5, y: 6, zoom: 99 }, blocks: [{ id: 'a', kind: 'callout', x: 1, y: 2, w: 9999, role: 'summary', doc: blockDocFor('callout') }] })
  assert.equal(body.viewport.zoom, 2)
  assert.equal(body.blocks[0].w, canvasLimits.maxWidth)
  assert.equal(body.blocks[0].role, 'summary')
})

test('blockDocFor builds a starting document for every kind', () => {
  canvasKinds.forEach((kind) => assert.equal(blockDocFor(kind).type, 'doc'))
  const table = blockDocFor('table').content[0]
  assert.equal(table.type, 'table')
  assert.equal(table.content.length, 3)
  assert.equal(table.content[0].content.length, 3)
  assert.equal(table.content[0].content[0].type, 'tableHeader')
  const list = blockDocFor('checklist').content[0]
  assert.equal(list.type, 'taskList')
  assert.equal(list.content.length, 1)
})

test('widths and paper styles are the specified ones', () => {
  assert.deepEqual(paperStyles, ['theme', 'transparent', 'hvs', 'lined'])
  assert.equal(defaultWidth('sticky'), 200)
  canvasKinds.forEach((kind) => assert.ok(defaultWidth(kind) >= canvasLimits.minWidth))
})

test('sizeState warns at 80 percent and is full at 100 percent', () => {
  const pad = (bytes) => ({ ...emptyCanvas(), pad: 'x'.repeat(bytes - canvasBytes(emptyCanvas()) - 10) })
  assert.equal(sizeState(emptyCanvas()), 'ok')
  assert.equal(sizeState(pad(canvasLimits.bytes * 0.85)), 'warn')
  assert.equal(sizeState(pad(canvasLimits.bytes * 1.01)), 'full')
})
