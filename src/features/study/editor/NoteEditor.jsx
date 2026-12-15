import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { useNavigate } from 'react-router-dom'
import 'katex/dist/katex.min.css'
import { notePath, noteTitle } from '../components/studyFormat.js'
import CalculatorPanel, { emptyCalculation } from './CalculatorPanel.jsx'
import EditorToolbar from './EditorToolbar.jsx'
import { buildExtensions } from './extensions/index.js'
import LinkDialog from './LinkDialog.jsx'
import MathDialog from './MathDialog.jsx'
import NoteLinkDialog from './NoteLinkDialog.jsx'

const internalPrefix = '/study/note/'

const hasContent = (doc) => Array.isArray(doc?.content) && doc.content.length > 0

// The writing surface of the Knowledge Studio. It owns the live document;
// every change is handed to `onChange(json)` and saved by the page.
export default function NoteEditor({ initialBody, noteId, courseId, onChange, onReady }) {
  const navigate = useNavigate()
  const [dialog, setDialog] = useState(null)
  // Kept here so a half-typed sum survives closing and reopening the calculator.
  const [calculation, setCalculation] = useState(emptyCalculation)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const live = useRef({})
  live.current = { onChange, navigate, setDialog }

  const extensions = useMemo(() => buildExtensions({
    onEditMath: ({ type, latex, pos }) => live.current.setDialog({ kind: 'math', block: type === 'blockMath', latex, pos }),
    onLink: () => live.current.setDialog({ kind: 'link' }),
  }), [])

  const editor = useEditor({
    extensions,
    content: hasContent(initialBody) ? initialBody : '',
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'study-prose',
        'aria-label': 'Note body',
        'aria-multiline': 'true',
        role: 'textbox',
        spellcheck: 'true',
      },
      handleClick(view, _pos, event) {
        if (event.button !== 0) return false
        const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
        if (!anchor || !view.dom.contains(anchor)) return false
        const href = anchor.getAttribute('href')
        event.preventDefault()
        if (href.startsWith(internalPrefix)) live.current.navigate(href)
        else window.open(href, '_blank', 'noopener,noreferrer')
        return true
      },
    },
    onUpdate: ({ editor: current }) => live.current.onChange(current.getJSON()),
  })

  useEffect(() => {
    onReady?.(editor)
    return () => onReady?.(null)
  }, [editor, onReady])

  const close = () => {
    setDialog(null)
    editor?.commands.focus()
  }

  function applyLink({ href, text }) {
    const chain = editor.chain().focus().extendMarkRange('link')
    if (text) {
      chain.insertContent([{ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ' ' }])
    } else {
      chain.setLink({ href })
    }
    chain.run()
    setDialog(null)
  }

  function linkNote(target) {
    const href = notePath(target.id)
    const { empty } = editor.state.selection
    const chain = editor.chain().focus()
    if (empty) {
      chain.insertContent([
        { type: 'text', text: noteTitle(target), marks: [{ type: 'link', attrs: { href } }] },
        { type: 'text', text: ' ' },
      ])
    } else {
      chain.setLink({ href })
    }
    chain.run()
    setDialog(null)
  }

  function insertCalculation(text) {
    // Never glue the number onto a word or another number already there.
    const { $from } = editor.state.selection
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, ' ').slice(-1)
    const gap = before && !/[\s(]/.test(before) ? ' ' : ''
    // The panel stays open for the next sum.
    editor.chain().focus().insertContent({ type: 'text', text: gap + text }).run()
  }

  function closeCalculator(fromKeyboard) {
    setCalculatorOpen(false)
    // Esc hands the keyboard back to the note; a tap on the close button leaves the phone keyboard down.
    if (fromKeyboard) editor?.commands.focus()
  }

  function saveMath(latex) {
    const { block, pos } = dialog
    const type = block ? 'blockMath' : 'inlineMath'
    const chain = editor.chain().focus()
    if (pos == null) {
      if (latex) chain.insertContent({ type, attrs: { latex } })
    } else if (latex) {
      chain.command(({ tr }) => {
        tr.setNodeMarkup(pos, undefined, { latex })
        return true
      })
    } else {
      chain.command(({ tr }) => {
        const node = tr.doc.nodeAt(pos)
        if (node) tr.delete(pos, pos + node.nodeSize)
        return true
      })
    }
    chain.run()
    setDialog(null)
  }

  function removeMath() {
    const { pos } = dialog
    editor.chain().focus().command(({ tr }) => {
      const node = tr.doc.nodeAt(pos)
      if (node) tr.delete(pos, pos + node.nodeSize)
      return true
    }).run()
    setDialog(null)
  }

  if (!editor) return null

  return (
    <div className="study-editor">
      <EditorToolbar
        editor={editor}
        calculatorOpen={calculatorOpen}
        onCalculator={() => setCalculatorOpen((open) => !open)}
        onLink={() => setDialog({ kind: 'link' })}
        onMath={(block) => setDialog({ kind: 'math', block, latex: '', pos: null })}
        onNoteLink={() => setDialog({ kind: 'noteLink' })}
      />
      <EditorContent className="study-editor-content" editor={editor} />

      {dialog?.kind === 'link' && (
        <LinkDialog
          initialHref={editor.isActive('link') ? editor.getAttributes('link').href : ''}
          needsText={editor.state.selection.empty && !editor.isActive('link')}
          onApply={applyLink}
          onClose={close}
          onRemove={() => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run()
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'noteLink' && (
        <NoteLinkDialog courseId={courseId} currentNoteId={noteId} onClose={close} onPick={linkNote} />
      )}
      {calculatorOpen && (
        <CalculatorPanel calc={calculation} onChange={setCalculation} onClose={closeCalculator} onInsert={insertCalculation} />
      )}
      {dialog?.kind === 'math' && (
        <MathDialog
          block={dialog.block}
          editing={dialog.pos != null}
          initialLatex={dialog.latex}
          onClose={close}
          onRemove={removeMath}
          onSave={saveMath}
        />
      )}
    </div>
  )
}
