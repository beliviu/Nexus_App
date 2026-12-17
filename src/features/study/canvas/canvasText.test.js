import assert from 'node:assert/strict'
import { test } from 'node:test'
import { limits } from '../utils/studyConstants.js'
import { blockTitle, canvasToPlainText, readingOrder } from './canvasText.js'

const say = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const block = (id, text, x, y) => ({ id, kind: 'text', x, y, w: 280, doc: say(text) })
const canvas = (blocks, links = []) => ({ type: 'canvas', v: 1, blocks, links, paper: 'theme', viewport: { x: 0, y: 0, zoom: 1 }, ink: [] })

test('blocks side by side read left to right', () => {
  assert.equal(canvasToPlainText(canvas([block('b', 'right', 400, 0), block('a', 'left', 0, 0)])), 'left\n\nright')
})

test('a block a little lower is the same row, one far lower is the next row', () => {
  const text = canvasToPlainText(canvas([block('c', 'third', 0, 200), block('b', 'second', 400, 30), block('a', 'first', 0, 0)]))
  assert.equal(text, 'first\n\nsecond\n\nthird')
})

test('equal positions keep a stable order by id', () => {
  const one = canvasToPlainText(canvas([block('b', 'B', 0, 0), block('a', 'A', 0, 0)]))
  const two = canvasToPlainText(canvas([block('a', 'A', 0, 0), block('b', 'B', 0, 0)]))
  assert.equal(one, 'A\n\nB')
  assert.equal(one, two)
})

test('negative and far-away coordinates sort correctly', () => {
  const text = canvasToPlainText(canvas([block('c', 'last', 100000, 100000), block('a', 'first', -100000, -100000), block('b', 'middle', 0, 0)]))
  assert.equal(text, 'first\n\nmiddle\n\nlast')
})

test('links are listed under Connections with their label', () => {
  const body = canvas([block('a', 'Cells\nmore', 0, 0), block('b', 'Nucleus', 400, 0)], [{ id: 'l', from: 'a', to: 'b', label: 'has' }])
  assert.equal(canvasToPlainText(body), 'Cells\nmore\n\nNucleus\n\nConnections:\nCells → Nucleus (has)')
  assert.equal(blockTitle(body.blocks[0]), 'Cells')
})

test('no links means no Connections section, an empty page is empty', () => {
  assert.equal(canvasToPlainText(canvas([block('a', 'Only', 0, 0)])), 'Only')
  assert.equal(canvasToPlainText(canvas([])), '')
  assert.equal(blockTitle({ doc: say('') }), '')
  assert.equal(blockTitle({ doc: say('x'.repeat(100)) }).length, 60)
})

test('the text never exceeds the database limit', () => {
  const big = canvas([block('a', 'x'.repeat(limits.notePlainText), 0, 0), block('b', 'y'.repeat(5000), 0, 400)], [{ id: 'l', from: 'a', to: 'b' }])
  const text = canvasToPlainText(big)
  assert.ok(text.length <= limits.notePlainText)
  assert.ok(!text.includes('Connections:'))
})

test('readingOrder lists blocks the way the text is read, without changing the input', () => {
  const blocks = [block('c', 'third', 0, 200), block('b', 'second', 400, 30), block('a', 'first', 0, 0)]
  assert.deepEqual(readingOrder(blocks).map((item) => item.id), ['a', 'b', 'c'])
  assert.deepEqual(blocks.map((item) => item.id), ['c', 'b', 'a'])
})
