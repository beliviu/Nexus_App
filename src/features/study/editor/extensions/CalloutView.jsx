import { BookMarked, Info, Lightbulb } from 'lucide-react'
import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import { calloutKinds } from './callout.js'

const icons = { definition: BookMarked, important: Info, example: Lightbulb }

export default function CalloutView({ node, updateAttributes, editor }) {
  const kind = node.attrs.kind
  const Icon = icons[kind] ?? BookMarked
  return (
    <NodeViewWrapper as="aside" className="study-callout" data-callout="" data-kind={kind}>
      <div className="study-callout-head" contentEditable={false}>
        <Icon size={15} aria-hidden="true" />
        <select
          aria-label="Callout type"
          className="study-callout-kind"
          disabled={!editor.isEditable}
          onChange={(event) => updateAttributes({ kind: event.target.value })}
          value={kind}
        >
          {calloutKinds.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </div>
      <NodeViewContent className="study-callout-body" />
    </NodeViewWrapper>
  )
}
