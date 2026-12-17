import { useMemo } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import 'katex/dist/katex.min.css'
import { buildExtensions } from '../editor/extensions/index.js'

const nothing = () => {}

// One TipTap editor per block that is on screen. Task 6 only reads; the block
// turns editable when it is opened for typing.
export default function BlockEditor({ doc, editable = false }) {
  const extensions = useMemo(() => buildExtensions({ onEditMath: nothing, onLink: nothing }), [])
  const editor = useEditor({
    extensions,
    content: doc,
    editable,
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: 'study-prose canvas-prose', role: 'textbox', 'aria-multiline': 'true' } },
  })
  if (!editor) return null
  return <EditorContent className="canvas-block-content" editor={editor} />
}
