import katex from 'katex'
import { mergeAttributes, Node } from '@tiptap/react'

// Formulas as atoms. The LaTeX source lives in attrs.latex (documentToPlainText
// reads it), and the node names match Tiptap's own mathematics extension so a
// later switch keeps old notes readable.

export function renderLatex(element, latex, displayMode) {
  const source = latex.trim()
  element.classList.toggle('is-blank', !source)
  if (!source) {
    element.textContent = 'Add a formula'
    return
  }
  try {
    katex.render(source, element, { displayMode, throwOnError: false, strict: 'ignore', trust: false })
  } catch {
    element.textContent = source
  }
}

function mathNode(name, inline) {
  return Node.create({
    name,
    group: inline ? 'inline' : 'block',
    inline,
    atom: true,
    selectable: true,

    addOptions() {
      return { onEdit: null }
    },

    addAttributes() {
      return {
        latex: {
          default: '',
          parseHTML: (element) => element.getAttribute('data-latex') ?? '',
          renderHTML: (attributes) => ({ 'data-latex': attributes.latex }),
        },
      }
    },

    parseHTML() {
      return [{ tag: `${inline ? 'span' : 'div'}[data-type="${name}"]` }]
    },

    renderHTML({ HTMLAttributes }) {
      return [inline ? 'span' : 'div', mergeAttributes(HTMLAttributes, { 'data-type': name })]
    },

    renderText({ node }) {
      return node.attrs.latex
    },

    addNodeView() {
      const { onEdit } = this.options
      return ({ node, getPos, editor }) => {
        let current = node
        const dom = document.createElement(inline ? 'span' : 'div')
        dom.className = `study-math ${inline ? 'is-inline' : 'is-block'}`
        dom.contentEditable = 'false'
        dom.dataset.type = name
        dom.title = 'Edit formula'
        renderLatex(dom, current.attrs.latex, !inline)

        dom.addEventListener('click', () => {
          const pos = typeof getPos === 'function' ? getPos() : null
          if (editor.isEditable && pos != null) onEdit?.({ type: name, latex: current.attrs.latex, pos })
        })

        return {
          dom,
          update(next) {
            if (next.type !== current.type) return false
            if (next.attrs.latex !== current.attrs.latex) renderLatex(dom, next.attrs.latex, !inline)
            current = next
            return true
          },
          selectNode: () => dom.classList.add('is-selected'),
          deselectNode: () => dom.classList.remove('is-selected'),
          ignoreMutation: () => true,
        }
      }
    },

    addKeyboardShortcuts() {
      const { onEdit } = this.options
      return {
        Enter: ({ editor }) => {
          const { selection } = editor.state
          if (selection.node?.type.name !== name) return false
          onEdit?.({ type: name, latex: selection.node.attrs.latex, pos: selection.from })
          return true
        },
      }
    },
  })
}

export const InlineMath = mathNode('inlineMath', true)
export const BlockMath = mathNode('blockMath', false)
