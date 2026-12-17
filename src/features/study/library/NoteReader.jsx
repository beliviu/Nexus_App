import { useMemo, useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import 'katex/dist/katex.min.css'
import { buildExtensions } from '../editor/extensions/index.js'
import CanvasReader from '../canvas/CanvasReader.jsx'
import { isCanvasBody } from '../canvas/canvasModel.js'

const internalPrefix = '/study/note/'
const hasContent = (doc) => Array.isArray(doc?.content) && doc.content.length > 0

// A note shown exactly as the Studio shows it (math, callouts, tables, task
// lists), but read-only. A link to another note calls onNoteLink(id); other
// links open in a new tab.
export default function NoteReader({ body, onNoteLink, label }) {
  if (isCanvasBody(body)) return <CanvasReader body={body} label={label} onNoteLink={onNoteLink} />
  return <DocumentReader body={body} label={label} onNoteLink={onNoteLink} />
}

function DocumentReader({ body, onNoteLink, label }) {
  const live = useRef(onNoteLink)
  live.current = onNoteLink
  const extensions = useMemo(() => buildExtensions({ onEditMath: null, onLink: null }), [])
  const editor = useEditor({
    extensions,
    editable: false,
    content: hasContent(body) ? body : '',
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'study-prose library-prose', 'aria-label': label, role: 'article' },
    },
  })

  // A read-only editor leaves clicks to the browser, so links are handled here
  // (ProseMirror's own click handling only runs while editing).
  function handleClick(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
    if (!anchor) return
    const href = anchor.getAttribute('href')
    event.preventDefault()
    if (href.startsWith(internalPrefix)) live.current?.(href.slice(internalPrefix.length).split(/[?#]/)[0])
    else window.open(href, '_blank', 'noopener,noreferrer')
  }

  if (!hasContent(body)) return <p className="library-reader-empty">This note is still empty. Open it in the editor to write.</p>
  return <div onClick={handleClick}><EditorContent editor={editor} /></div>
}
