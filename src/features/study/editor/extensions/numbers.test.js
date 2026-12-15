// Run with: node --test src/features/study/editor/extensions/numbers.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import { history, undo } from '@tiptap/pm/history'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { columnTotalTransaction, numbersPlugin } from './numbers.js'

const schema = getSchema([StarterKit, TableKit])
const paragraph = (text) => schema.node('paragraph', null, text ? [schema.text(text)] : [])
const start = (...blocks) => {
  const doc = schema.node('doc', null, blocks)
  return EditorState.create({ doc, selection: TextSelection.atEnd(doc), plugins: [history(), numbersPlugin()] })
}
// One transaction per character, like a keyboard.
const type = (state, text) => [...text].reduce((current, char) => current.apply(current.tr.insertText(char)), state)
const move = (state, pos) => state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)))
const text = (state) => state.doc.textBetween(0, state.doc.content.size, '\n')

test('a number is grouped once the typing moves past it', () => {
  let state = type(start(paragraph()), '200000')
  assert.equal(text(state), '200000')
  state = type(state, ' ')
  assert.equal(text(state), '200.000 ')
  assert.equal(state.selection.from, state.doc.content.size - 1)
})

test('decimals are not cut off by the comma', () => {
  assert.equal(text(type(start(paragraph()), '12500,5 ')), '12.500,5 ')
  assert.equal(text(type(start(paragraph()), 'saldo 200000. ')), 'saldo 200.000. ')
})

test('pressing Enter or tapping elsewhere groups the number too', () => {
  let state = type(start(paragraph()), '200000')
  state = state.apply(state.tr.split(state.selection.from))
  assert.equal(text(state), '200.000\n')

  state = type(start(paragraph('kas'), paragraph()), '75000')
  state = move(state, 1)
  assert.equal(text(state), 'kas\n75.000')
  assert.equal(state.selection.from, 1)
})

test('one undo gives back the number as it was typed', () => {
  let state = type(start(paragraph()), '200000 ')
  undo(state, (tr) => { state = state.apply(tr) })
  assert.equal(text(state), '200000 ')
})

test('pasted numbers and code blocks are left alone', () => {
  let state = start(paragraph())
  state = state.apply(state.tr.insertText('200000').setMeta('uiEvent', 'paste'))
  assert.equal(text(type(state, ' ')), '200000 ')

  const code = schema.node('codeBlock', null, [])
  assert.equal(text(type(start(code), '200000 2+3=')), '200000 2+3=')
})

test('"=" writes the answer and the cursor lands after it', () => {
  const state = type(start(paragraph()), '1500000*12%=')
  assert.equal(text(state), '1.500.000*12% = 180.000')
  assert.equal(state.selection.from, state.doc.content.size - 1)
})

const cell = (value, header = false) => schema.node(header ? 'tableHeader' : 'tableCell', null, [paragraph(value)])
const table = (...rows) => schema.node('table', null, rows.map((row, index) => (
  schema.node('tableRow', null, row.map((value) => cell(value, index === 0)))
)))
const rows = (state) => {
  const out = []
  state.doc.firstChild.forEach((row) => {
    const values = []
    row.forEach((item) => values.push(item.textContent))
    out.push(values.join('|'))
  })
  return out
}
// Puts the cursor in the cell whose text is `value`.
const inCell = (state, value) => {
  let found = null
  state.doc.descendants((node, pos) => {
    if (found === null && node.isTextblock && node.textContent === value) found = pos + 1
  })
  return move(state, found)
}
const addTotal = (state) => {
  const tr = columnTotalTransaction(state)
  return tr ? state.apply(tr) : null
}

test('Total adds a row under the column the cursor is in', () => {
  const state = inCell(start(table(['Akun', 'Jumlah'], ['Kas', '200.000'], ['Sewa', '50.000'])), '50.000')
  assert.deepEqual(rows(addTotal(state)), ['Akun|Jumlah', 'Kas|200.000', 'Sewa|50.000', 'Total|250.000'])
})

test('pressing Total again updates the same row', () => {
  let state = start(table(['Akun', 'Debit', 'Kredit'], ['Kas', '200.000', ''], ['Modal', '', '150.000'], ['', '', '']))
  state = addTotal(inCell(state, '200.000'))
  state = addTotal(inCell(state, '150.000'))
  assert.deepEqual(rows(state), ['Akun|Debit|Kredit', 'Kas|200.000|', 'Modal||150.000', 'Total|200.000|150.000'])
})

test('Total does nothing for a column without numbers', () => {
  const state = inCell(start(table(['Akun', 'Jumlah'], ['Kas', '200.000'])), 'Kas')
  assert.equal(addTotal(state), null)
})
