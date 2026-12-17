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
