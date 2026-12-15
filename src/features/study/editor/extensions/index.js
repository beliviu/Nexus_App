import { Extension } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import TaskItem from '@tiptap/extension-task-item'
import TaskList from '@tiptap/extension-task-list'
import { Placeholder } from '@tiptap/extensions'
import { Callout } from './callout.js'
import { BlockMath, InlineMath } from './math.js'
import { Numbers } from './numbers.js'

const Shortcuts = Extension.create({
  name: 'studyShortcuts',
  addOptions() {
    return { onLink: null }
  },
  addKeyboardShortcuts() {
    return {
      'Mod-k': () => {
        this.options.onLink?.()
        return true
      },
    }
  },
})

export function buildExtensions({ onEditMath, onLink }) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        HTMLAttributes: { target: null, rel: 'noopener noreferrer' },
      },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Callout,
    Numbers,
    InlineMath.configure({ onEdit: onEditMath }),
    BlockMath.configure({ onEdit: onEditMath }),
    Placeholder.configure({
      placeholder: ({ node }) => (node.type.name === 'heading' ? 'Heading' : 'Write in your own words…'),
    }),
    Shortcuts.configure({ onLink }),
  ]
}
