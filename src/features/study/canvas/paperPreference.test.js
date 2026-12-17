import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyBodyFor } from '../utils/noteText.js'
import { rememberPaper, rememberedPaper } from './paperPreference.js'

const memory = () => {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

test('a new device starts on the theme paper', () => {
  assert.equal(rememberedPaper(memory()), 'theme')
})

test('the paper last picked is remembered', () => {
  const storage = memory()
  rememberPaper('lined', storage)
  assert.equal(rememberedPaper(storage), 'lined')
})

test('an unknown stored value falls back to theme', () => {
  const storage = memory()
  storage.setItem('nexus.canvasPaper', 'neon')
  assert.equal(rememberedPaper(storage), 'theme')
})

test('an unknown pick is not stored', () => {
  const storage = memory()
  rememberPaper('neon', storage)
  assert.equal(storage.getItem('nexus.canvasPaper'), null)
})

test('storage that throws (private mode) is ignored', () => {
  const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  assert.equal(rememberedPaper(broken), 'theme')
  assert.doesNotThrow(() => rememberPaper('hvs', broken))
})

test('a new free page body takes the paper it is given', () => {
  assert.equal(emptyBodyFor('canvas', 'lined').paper, 'lined')
  assert.equal(emptyBodyFor('canvas').paper, 'theme')
  assert.equal(emptyBodyFor('doc', 'lined').type, 'doc')
})
