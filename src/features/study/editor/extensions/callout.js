import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import CalloutView from './CalloutView.jsx'

export const calloutKinds = [
  { id: 'definition', label: 'Definition' },
  { id: 'important', label: 'Important' },
  { id: 'example', label: 'Example' },
]

const kindIds = calloutKinds.map((kind) => kind.id)
const cleanKind = (kind) => (kindIds.includes(kind) ? kind : 'definition')

// A tinted block that frames a definition, a key point or an example.
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'definition',
        parseHTML: (element) => cleanKind(element.getAttribute('data-kind')),
        renderHTML: (attributes) => ({ 'data-kind': cleanKind(attributes.kind) }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'aside[data-callout]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['aside', mergeAttributes(HTMLAttributes, { 'data-callout': '', class: 'study-callout' }), 0]
  },

  addCommands() {
    return {
      toggleCallout: (kind = 'definition') => ({ commands, editor }) => (
        editor.isActive(this.name) ? commands.lift(this.name) : commands.wrapIn(this.name, { kind: cleanKind(kind) })
      ),
      setCalloutKind: (kind) => ({ commands }) => commands.updateAttributes(this.name, { kind: cleanKind(kind) }),
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView)
  },
})
