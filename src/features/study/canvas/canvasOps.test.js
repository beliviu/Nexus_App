import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canvasLimits, emptyCanvas, normalizeCanvas } from './canvasModel.js'
import {
  addBlock, addChild, addLink, duplicateBlocks, freeSpot, moveBlocks, removeBlocks, removeLink, resizeBlock,
  setBlockColor, setBlockDoc, setLinkLabel, setPaper, setViewport,
} from './canvasOps.js'

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + 60 && b.y < a.y + 60

function withTwoLinked() {
  let body = emptyCanvas()
  const a = addBlock(body, { kind: 'text', at: { x: 0, y: 0 } })
  const b = addBlock(a.body, { kind: 'sticky', at: { x: 500, y: 0 } })
  return { body: addLink(b.body, a.id, b.id), a: a.id, b: b.id }
}

test('addBlock never lands on top of an existing block', () => {
  const first = addBlock(emptyCanvas(), { kind: 'text', at: { x: 100, y: 100 } })
  const second = addBlock(first.body, { kind: 'text', at: { x: 100, y: 100 } })
  const [one, two] = second.body.blocks
  assert.equal(overlap(one, two), false)
  assert.equal(second.body.blocks.length, 2)
})

test('addBlock refuses at 300 blocks and when the page is full', () => {
  let body = emptyCanvas()
  for (let i = 0; i < canvasLimits.blocks; i += 1) body = addBlock(body, { kind: 'sticky', at: { x: (i % 20) * 300, y: Math.floor(i / 20) * 300 } }).body
  assert.equal(body.blocks.length, 300)
  assert.equal(addBlock(body, { kind: 'text', at: { x: 0, y: 0 } }), null)
  const full = { ...emptyCanvas(), pad: 'x'.repeat(canvasLimits.bytes) }
  assert.equal(addBlock(full, { kind: 'text', at: { x: 0, y: 0 } }), null)
})

test('removeBlocks drops the block and its links only', () => {
  const { body, a, b } = withTwoLinked()
  const c = addBlock(body, { kind: 'text', at: { x: 0, y: 900 } })
  const linked = addLink(c.body, b, c.id)
  const after = removeBlocks(linked, [a])
  assert.equal(after.blocks.length, 2)
  assert.equal(after.links.length, 1)
  assert.deepEqual([after.links[0].from, after.links[0].to], [b, c.id])
})

test('duplicateBlocks copies blocks and the links between them', () => {
  const { body, a, b } = withTwoLinked()
  const copy = duplicateBlocks(body, [a, b])
  assert.equal(copy.body.blocks.length, 4)
  assert.equal(copy.body.links.length, 2)
  assert.equal(copy.ids.length, 2)
  assert.ok(copy.ids.every((id) => id !== a && id !== b))
  const lone = duplicateBlocks(body, [a])
  assert.equal(lone.body.links.length, 1)
})

test('addLink refuses self, duplicate (either way) and unknown ids', () => {
  const { body, a, b } = withTwoLinked()
  assert.equal(addLink(body, a, a).links.length, 1)
  assert.equal(addLink(body, a, b).links.length, 1)
  assert.equal(addLink(body, b, a).links.length, 1)
  assert.equal(addLink(body, a, 'nope').links.length, 1)
})

test('addChild adds a linked block on the chosen side', () => {
  const { body, a } = withTwoLinked()
  const source = body.blocks.find((block) => block.id === a)
  const right = addChild(body, a, 'right')
  const child = right.body.blocks.find((block) => block.id === right.id)
  assert.ok(child.x >= source.x + source.w)
  assert.ok(right.body.links.some((link) => link.from === a && link.to === right.id))
  const left = addChild(body, a, 'left')
  assert.ok(left.body.blocks.find((block) => block.id === left.id).x + 160 <= source.x)
  assert.equal(addChild(body, 'nope', 'right'), null)
})

test('editing ops change what they say and nothing else', () => {
  const { body, a } = withTwoLinked()
  assert.equal(moveBlocks(body, [a], 10, -5).blocks.find((block) => block.id === a).x, 10)
  assert.equal(resizeBlock(body, a, 5000).blocks.find((block) => block.id === a).w, canvasLimits.maxWidth)
  assert.equal(resizeBlock(body, a, 10).blocks.find((block) => block.id === a).w, canvasLimits.minWidth)
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hi' }] }] }
  assert.deepEqual(setBlockDoc(body, a, doc).blocks.find((block) => block.id === a).doc, doc)
  const sticky = body.blocks.find((block) => block.kind === 'sticky').id
  assert.equal(setBlockColor(body, sticky, 'pink').blocks.find((block) => block.id === sticky).color, 'pink')
  assert.equal(setBlockColor(body, sticky, 'neon').blocks.find((block) => block.id === sticky).color, body.blocks.find((block) => block.id === sticky).color)
  assert.equal(setPaper(body, 'lined').paper, 'lined')
  assert.equal(setPaper(body, 'bogus').paper, 'theme')
  assert.deepEqual(setViewport(body, { x: 1, y: 2, zoom: 0.5 }).viewport, { x: 1, y: 2, zoom: 0.5 })
  const linkId = body.links[0].id
  assert.equal(setLinkLabel(body, linkId, 'because').links[0].label, 'because')
  assert.equal(removeLink(body, linkId).links.length, 0)
})

test('every op leaves its input untouched', () => {
  const { body, a, b } = withTwoLinked()
  const before = JSON.stringify(body)
  moveBlocks(body, [a], 5, 5); resizeBlock(body, a, 300); removeBlocks(body, [a]); duplicateBlocks(body, [a, b])
  addChild(body, a, 'top'); addLink(body, a, b); setPaper(body, 'hvs'); setBlockColor(body, b, 'blue')
  assert.equal(JSON.stringify(body), before)
})

test('freeSpot works with negative and far-away coordinates', () => {
  const body = normalizeCanvas({ type: 'canvas', blocks: [{ id: 'a', kind: 'text', x: -100000, y: -100000, w: 280, doc: null }] })
  const spot = freeSpot(body, { x: -100000, y: -100000 }, 280)
  assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.y))
  assert.ok(spot.x !== -100000 || spot.y !== -100000)
})
