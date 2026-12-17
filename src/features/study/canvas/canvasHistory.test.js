import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addBlock, addLink, removeBlocks } from './canvasOps.js'
import { emptyCanvas } from './canvasModel.js'
import { createHistory } from './canvasHistory.js'

test('undo then redo returns the same snapshots', () => {
  const history = createHistory()
  history.push('a')
  assert.equal(history.undo('b'), 'a')
  assert.equal(history.canRedo(), true)
  assert.equal(history.redo('a'), 'b')
  assert.equal(history.canUndo(), true)
})

test('a new change after an undo drops the redo stack', () => {
  const history = createHistory()
  history.push('a')
  history.undo('b')
  history.push('c')
  assert.equal(history.canRedo(), false)
})

test('the 101st step forgets the oldest', () => {
  const history = createHistory(100)
  for (let i = 0; i < 101; i += 1) history.push(i)
  let last
  let count = 0
  for (let snapshot = history.undo('now'); snapshot !== null; snapshot = history.undo(snapshot)) { last = snapshot; count += 1 }
  assert.equal(count, 100)
  assert.equal(last, 1)
})

test('empty history and clear return null', () => {
  const history = createHistory()
  assert.equal(history.undo('x'), null)
  assert.equal(history.redo('x'), null)
  history.push('a')
  history.clear()
  assert.equal(history.canUndo(), false)
})

test('undoing a delete brings back the block and its line', () => {
  const a = addBlock(emptyCanvas(), { kind: 'text', at: { x: 0, y: 0 } })
  const b = addBlock(a.body, { kind: 'text', at: { x: 500, y: 0 } })
  const linked = addLink(b.body, a.id, b.id)
  const history = createHistory()
  history.push(linked)
  const afterDelete = removeBlocks(linked, [a.id])
  assert.equal(afterDelete.links.length, 0)
  const restored = history.undo(afterDelete)
  assert.deepEqual(restored, linked)
  assert.equal(restored.links.length, 1)
  assert.deepEqual(history.redo(restored), afterDelete)
})
