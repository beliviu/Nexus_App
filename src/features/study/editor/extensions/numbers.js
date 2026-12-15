// Spreadsheet manners for notes: typed numbers get separators once the cursor
// moves on, "=" writes the answer, number cells sit on the right, and a table
// column can be totalled.
import { Extension } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { addRow, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { columnTotal, findCalculation, formatTyped, isNumberText } from '../../utils/numbers.js'

const key = new PluginKey('studyNumbers')

// An inline atom (formula, line break) counts as one character, so text
// offsets and document positions stay in step.
const atom = '￼'
const blockText = ($pos, to = $pos.parent.content.size) => $pos.parent.textBetween(0, to, undefined, atom)

const insertedText = (tr) => tr.steps
  .map((step) => step.slice?.content.textBetween(0, step.slice.content.size, '\n') ?? '')
  .join('')

// Undo, setContent and pasting are not typing.
const notTyping = (tr) => Boolean(tr.getMeta('history$'))
  || tr.getMeta('preventUpdate') !== undefined
  || ['paste', 'drop'].includes(tr.getMeta('uiEvent'))

function isCode(state, from, to) {
  const { code } = state.schema.marks
  return state.doc.resolve(from).parent.type.spec.code || Boolean(code && state.doc.rangeHasMark(from, to, code))
}

// "2+3=" at the cursor becomes "2+3 = 5".
function answer(state) {
  const { $cursor } = state.selection
  if (!$cursor?.parent.isTextblock) return null
  const line = blockText($cursor, $cursor.parentOffset)
  if (!line.endsWith('=')) return null
  const found = findCalculation(line.slice(0, -1))
  if (!found) return null
  const from = $cursor.start() + found.from
  if (isCode(state, from, $cursor.pos)) return null
  return state.tr.insertText(`${found.expression} = ${found.result}`, from, $cursor.pos)
}

// Groups the number that was typed, once the cursor has left it (or on blur).
function settle(state, pending, blurred) {
  const $pending = state.doc.resolve(Math.min(pending, state.doc.content.size))
  if (!$pending.parent.isTextblock) return null
  const line = blockText($pending)
  let left = $pending.parentOffset
  let right = left
  while (left > 0 && !/[\s￼]/.test(line[left - 1])) left -= 1
  while (right < line.length && !/[\s￼]/.test(line[right])) right += 1

  const from = $pending.start() + left
  const { selection } = state
  // Still inside the same word, e.g. "200000," on its way to "200000,5".
  if (!blurred && selection.from >= from && selection.from <= $pending.start() + right) return null

  const word = line.slice(left, right).replace(/[.,;:!?]+$/, '')
  const formatted = formatTyped(word)
  const tr = state.tr.setMeta(key, { pending: null })
  if (formatted && !isCode(state, from, from + word.length)) tr.insertText(formatted, from, from + word.length)
  return tr
}

export function numbersPlugin() {
  return new Plugin({
    key,
    state: {
      init: () => ({ pending: null }),
      apply(tr, value, _old, state) {
        const meta = tr.getMeta(key)
        if (meta) return meta
        if (notTyping(tr)) return { pending: null }
        const { $cursor } = state.selection
        if ($cursor && /\d/.test(insertedText(tr)) && /\d$/.test(blockText($cursor, $cursor.parentOffset))) {
          return { pending: $cursor.pos }
        }
        if (value.pending === null || !tr.docChanged) return value
        return { pending: tr.mapping.map(value.pending, -1) }
      },
    },
    appendTransaction(transactions, _old, state) {
      if (transactions.some(notTyping)) return null
      if (transactions.some((tr) => insertedText(tr).endsWith('='))) {
        const tr = answer(state)
        // closeHistory: one undo brings back exactly what was typed.
        if (tr) return closeHistory(tr.setMeta(key, { pending: null }))
      }
      const { pending } = key.getState(state)
      if (pending === null || state.selection.$cursor?.pos === pending) return null
      const tr = settle(state, pending, false)
      return tr && closeHistory(tr)
    },
    props: {
      handleDOMEvents: {
        blur(view) {
          const { pending } = key.getState(view.state)
          if (pending !== null && view.editable) {
            const tr = settle(view.state, pending, true)
            if (tr) view.dispatch(closeHistory(tr))
          }
          return false
        },
      },
      decorations(state) {
        const found = []
        state.doc.descendants((node, pos) => {
          if (node.type.name !== 'tableCell') return true
          if (isNumberText(node.textContent)) found.push(Decoration.node(pos, pos + node.nodeSize, { class: 'is-number' }))
          return false
        })
        return DecorationSet.create(state.doc, found)
      },
    },
  })
}

// Totals the column under the cursor into a last row labelled "Total".
// Returns a transaction, or null when there is nothing to add up.
export function columnTotalTransaction(state) {
  if (!isInTable(state)) return null
  const rect = selectedRect(state)
  const { table, tableStart, left: column } = rect
  let { map } = rect

  const rowCells = (row) => Array.from({ length: map.width }, (_, index) => table.nodeAt(map.map[row * map.width + index]))
  const last = map.height - 1
  const isTotalRow = /^total$/i.test(rowCells(last)[0].textContent.trim())
  const isBlankRow = last > 0 && rowCells(last).every((cell) => cell.textContent.trim() === '')
  const reuse = isTotalRow || isBlankRow

  const seen = new Set()
  for (let row = 0; row < (reuse ? last : map.height); row += 1) seen.add(map.map[row * map.width + column])
  const texts = [...seen]
    .map((pos) => table.nodeAt(pos))
    .filter((cell) => cell.type.name !== 'tableHeader')
    .map((cell) => cell.textContent)
  const total = columnTotal(texts)
  if (!total) return null

  const tr = state.tr
  if (!reuse) addRow(tr, rect, map.height)
  map = TableMap.get(tr.doc.nodeAt(tableStart - 1))
  const row = map.height - 1
  const bold = state.schema.marks.bold ? [state.schema.marks.bold.create()] : []

  function write(index, value) {
    const pos = tableStart + map.map[row * map.width + index]
    const cell = tr.doc.nodeAt(pos)
    const paragraph = state.schema.nodes.paragraph.create(null, state.schema.text(value, bold))
    tr.replaceWith(pos + 1, pos + cell.nodeSize - 1, paragraph)
  }

  // Right cell first: writing it does not move the label cell before it.
  write(column, total.text)
  if (column > 0) write(0, 'Total')
  return tr
}

export const Numbers = Extension.create({
  name: 'studyNumbers',
  addProseMirrorPlugins: () => [numbersPlugin()],
})
