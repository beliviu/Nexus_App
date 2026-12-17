// Helpers for the Tiptap document stored in study_notes.body.
import { canvasToPlainText } from '../canvas/canvasText.js'
import { emptyCanvas, isCanvasBody } from '../canvas/canvasModel.js'

export const emptyDoc = () => ({ type: 'doc', content: [] })

// The body of a brand-new note: a Page ('doc', the default) or a Free page ('canvas').
export const emptyBodyFor = (kind, paper) => (kind === 'canvas' ? emptyCanvas(paper) : emptyDoc())

const blockBreakers = new Set([
  'paragraph', 'heading', 'blockquote', 'codeBlock', 'listItem', 'taskItem',
  'tableRow', 'callout', 'horizontalRule',
])

// The text of a document without formatting. It is kept in
// study_notes.plain_text for search and, later, the AI tutor, so it has to
// stay readable: blocks end with a newline, math keeps its LaTeX source.
export function documentToPlainText(doc) {
  const parts = []

  function walk(node) {
    if (!node) return
    if (node.type === 'text') {
      parts.push(node.text ?? '')
      return
    }
    if (node.type === 'hardBreak') {
      parts.push('\n')
      return
    }
    // Math nodes (inline or block) keep their formula as an attribute.
    if (typeof node.attrs?.latex === 'string') {
      parts.push(node.attrs.latex)
    }
    if (node.type === 'tableCell' || node.type === 'tableHeader') {
      parts.push(' ')
    }
    node.content?.forEach(walk)
    if (blockBreakers.has(node.type)) parts.push('\n')
  }

  walk(doc)
  return parts.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

// Rough size of a document once serialized, to warn before the database
// rejects an oversized note.
export function documentBytes(doc) {
  return new TextEncoder().encode(JSON.stringify(doc ?? {})).length
}

// The plain text of any note body: a Page (Tiptap document) or a Free page.
export function bodyToPlainText(body) {
  return isCanvasBody(body) ? canvasToPlainText(body) : documentToPlainText(body)
}
