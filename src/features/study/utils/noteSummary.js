// A NEXUS Core summary as part of a note: a callout at the top, recognised by
// its first line so a newer summary replaces it. The note's own text is kept.
//
// summary: { overview, points: string[], terms: [{ term, meaning }] }

import { documentToPlainText } from './noteText.js'
import { hasCanvasSummary, withCanvasSummary } from '../canvas/canvasSummary.js'
import { isCanvasBody } from '../canvas/canvasModel.js'

export const summaryTitle = 'Summary by NEXUS Core'

const text = (value, bold = false) => ({ type: 'text', text: value, ...(bold ? { marks: [{ type: 'bold' }] } : {}) })
const paragraph = (...content) => ({ type: 'paragraph', content })
const bulletList = (items) => ({ type: 'bulletList', content: items.map((content) => ({ type: 'listItem', content: [content] })) })

export function summaryBlock(summary) {
  const content = [paragraph(text(summaryTitle, true))]
  if (summary.overview) content.push(paragraph(text(summary.overview)))
  if (summary.points.length) content.push(bulletList(summary.points.map((point) => paragraph(text(point)))))
  if (summary.terms.length) {
    content.push(paragraph(text('Key terms', true)))
    content.push(bulletList(summary.terms.map((item) => paragraph(text(`${item.term}: `, true), text(item.meaning)))))
  }
  return { type: 'callout', attrs: { kind: 'important' }, content }
}

export const isSummaryBlock = (node) => (
  node?.type === 'callout' && documentToPlainText(node.content?.[0]) === summaryTitle
)

export const hasSummary = (doc) => Boolean(doc?.content?.some(isSummaryBlock))

export function withSummary(doc, summary) {
  const rest = (doc?.content ?? []).filter((node) => !isSummaryBlock(node))
  return { type: 'doc', content: [summaryBlock(summary), ...rest] }
}

// Page or Free page: use these wherever a note's body is not known to be a document.
export const bodyHasSummary = (body) => (isCanvasBody(body) ? hasCanvasSummary(body) : hasSummary(body))
export const bodyWithSummary = (body, summary) => (isCanvasBody(body) ? withCanvasSummary(body, summary) : withSummary(body, summary))

// For "Copy".
export function summaryText(summary) {
  return [
    summary.overview,
    summary.points.map((point) => `• ${point}`).join('\n'),
    summary.terms.length ? `Key terms\n${summary.terms.map((item) => `• ${item.term}: ${item.meaning}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n')
}
