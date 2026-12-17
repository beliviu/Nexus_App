import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodyToPlainText, documentToPlainText } from './noteText.js'

const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }] }

test('a normal note reads as before', () => {
  assert.equal(bodyToPlainText(doc), documentToPlainText(doc))
  assert.equal(bodyToPlainText(doc), 'hello')
})

test('the empty database default and null read as empty text', () => {
  assert.equal(bodyToPlainText({}), '')
  assert.equal(bodyToPlainText(null), '')
})

test('a free page reads through its blocks', () => {
  const canvas = { type: 'canvas', blocks: [{ id: 'a', kind: 'text', x: 0, y: 0, w: 280, doc }] }
  assert.equal(bodyToPlainText(canvas), 'hello')
})

test('a new note starts as a document, or as an empty free page when asked', async () => {
  const { emptyBodyFor } = await import('./noteText.js')
  const { isCanvasBody } = await import('../canvas/canvasModel.js')
  assert.deepEqual(emptyBodyFor('doc'), { type: 'doc', content: [] })
  assert.deepEqual(emptyBodyFor(undefined), { type: 'doc', content: [] })
  assert.equal(isCanvasBody(emptyBodyFor('canvas')), true)
  assert.deepEqual(emptyBodyFor('canvas').blocks, [])
})
