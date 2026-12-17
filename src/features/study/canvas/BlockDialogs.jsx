import { notePath, noteTitle } from '../components/studyFormat.js'
import LinkDialog from '../editor/LinkDialog.jsx'
import MathDialog from '../editor/MathDialog.jsx'
import NoteLinkDialog from '../editor/NoteLinkDialog.jsx'

// The link and formula dialogs of the note editor, for the block being edited.
export default function BlockDialogs({ editor, dialog, onClose, courseId, noteId }) {
  if (!dialog || !editor || editor.isDestroyed) return null
  const done = () => onClose(true)

  function applyLink({ href, text }) {
    const chain = editor.chain().focus().extendMarkRange('link')
    if (text) chain.insertContent([{ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ' ' }])
    else chain.setLink({ href })
    chain.run()
    onClose()
  }

  function linkNote(target) {
    const href = notePath(target.id)
    const chain = editor.chain().focus()
    if (editor.state.selection.empty) {
      chain.insertContent([
        { type: 'text', text: noteTitle(target), marks: [{ type: 'link', attrs: { href } }] },
        { type: 'text', text: ' ' },
      ])
    } else chain.setLink({ href })
    chain.run()
    onClose()
  }

  function saveMath(latex) {
    const { block, pos } = dialog
    const type = block ? 'blockMath' : 'inlineMath'
    const chain = editor.chain().focus()
    if (pos == null) {
      if (latex) chain.insertContent({ type, attrs: { latex } })
    } else if (latex) {
      chain.command(({ tr }) => { tr.setNodeMarkup(pos, undefined, { latex }); return true })
    } else {
      chain.command(({ tr }) => {
        const node = tr.doc.nodeAt(pos)
        if (node) tr.delete(pos, pos + node.nodeSize)
        return true
      })
    }
    chain.run()
    onClose()
  }

  function removeMath() {
    editor.chain().focus().command(({ tr }) => {
      const node = tr.doc.nodeAt(dialog.pos)
      if (node) tr.delete(dialog.pos, dialog.pos + node.nodeSize)
      return true
    }).run()
    onClose()
  }

  if (dialog.kind === 'link') {
    return (
      <LinkDialog
        initialHref={editor.isActive('link') ? editor.getAttributes('link').href : ''}
        needsText={editor.state.selection.empty && !editor.isActive('link')}
        onApply={applyLink}
        onClose={done}
        onRemove={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onClose() }}
      />
    )
  }
  if (dialog.kind === 'noteLink') return <NoteLinkDialog courseId={courseId} currentNoteId={noteId} onClose={done} onPick={linkNote} />
  if (dialog.kind === 'math') {
    return (
      <MathDialog
        block={dialog.block}
        editing={dialog.pos != null}
        initialLatex={dialog.latex}
        onClose={done}
        onRemove={removeMath}
        onSave={saveMath}
      />
    )
  }
  return null
}
