import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import 'katex/dist/katex.min.css'
import { buildExtensions } from '../editor/extensions/index.js'

const commitDelay = 300

// One TipTap editor per block that is on screen. It reads the block's saved
// document; while `editable` it is the live editor. Typing is handed to
// `onDoc(id, doc)` after a short pause, as one change. `onDoc` answers false
// to refuse the change (the page is full), and the text goes back.
export default function BlockEditor({ block, editable, onDoc, onEditor, onRegisterFlush, onEditMath, onLink, onEscape }) {
  const live = useRef({})
  live.current = { onDoc, onEditor, onEditMath, onLink, onEscape }
  const pending = useRef(null)
  const timer = useRef(null)
  const accepted = useRef(block.doc)
  const editorRef = useRef(null)

  const extensions = useMemo(() => buildExtensions({
    onEditMath: (info) => live.current.onEditMath?.(info),
    onLink: () => live.current.onLink?.(),
  }), [])

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    const doc = pending.current
    if (!doc) return
    pending.current = null
    if (live.current.onDoc(block.id, doc)) {
      accepted.current = doc
    } else if (editorRef.current && !editorRef.current.isDestroyed) {
      editorRef.current.commands.setContent(accepted.current, { emitUpdate: false })
    }
  }, [block.id])

  const editor = useEditor({
    extensions,
    content: block.doc,
    editable,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'study-prose canvas-prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Block text' },
      handleKeyDown(_view, event) {
        if (event.key !== 'Escape') return false
        live.current.onEscape?.()
        return true
      },
    },
    onUpdate: ({ editor: current }) => {
      pending.current = current.getJSON()
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, commitDelay)
    },
  })
  editorRef.current = editor

  // Another change (undo, a summary) replaced the stored document.
  useEffect(() => {
    if (!editor || editor.isDestroyed || pending.current || block.doc === accepted.current) return
    editor.commands.setContent(block.doc, { emitUpdate: false })
    accepted.current = block.doc
  }, [block.doc, editor])

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined
    editor.setEditable(editable, false)
    if (editable) {
      editor.commands.focus('end')
      live.current.onEditor?.(block.id, editor)
      onRegisterFlush?.(block.id, flush)
    } else {
      flush()
      live.current.onEditor?.(block.id, null)
      onRegisterFlush?.(block.id, null)
    }
    return undefined
  }, [editable, editor, flush, block.id, onRegisterFlush])

  // Leaving the page with text still waiting must not lose it. A layout effect
  // cleans up before the page's own autosave does, so the last words are
  // handed over while the save can still take them.
  useLayoutEffect(() => () => {
    flush()
    live.current.onEditor?.(block.id, null)
  }, [flush, block.id])

  if (!editor) return null
  return <EditorContent className={`canvas-block-content${editable ? ' nodrag nopan nowheel' : ''}`} editor={editor} />
}
