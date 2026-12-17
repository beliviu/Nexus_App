import { useMemo } from 'react'
import NoteReader from '../library/NoteReader.jsx'
import { normalizeCanvas } from './canvasModel.js'
import { blockTitle, readingOrder } from './canvasText.js'

// A Free page in the Mind Palace: every block, read-only, stacked in reading
// order (top to bottom, left to right), then the lines between them.
export default function CanvasReader({ body, label, onNoteLink }) {
  const canvas = useMemo(() => normalizeCanvas(body), [body])
  const blocks = useMemo(() => readingOrder(canvas.blocks), [canvas])
  const titles = useMemo(() => new Map(canvas.blocks.map((block) => [block.id, blockTitle(block) || 'Untitled block'])), [canvas])

  if (!blocks.length) return <p className="library-reader-empty">This free page is still empty. Open it in the editor to add blocks.</p>
  return (
    <div aria-label={label} className="canvas-reader" role="article">
      {blocks.map((block) => (
        <div className="canvas-reader-block" data-color={block.color} data-kind={block.kind} data-role={block.role} key={block.id}>
          <NoteReader body={block.doc} label={blockTitle(block) || 'Block'} onNoteLink={onNoteLink} />
        </div>
      ))}
      {canvas.links.length > 0 && (
        <div className="canvas-reader-links">
          <h3>Connections</h3>
          <ul>
            {canvas.links.map((link) => (
              <li key={link.id}>{titles.get(link.from)} → {titles.get(link.to)}{link.label ? ` (${link.label})` : ''}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
