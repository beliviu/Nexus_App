import { useEffect, useRef, useState } from 'react'
import { Sigma } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { renderLatex } from './extensions/math.js'
import useAutoFocus from '../components/useAutoFocus.js'

const snippets = [
  { label: 'a/b', latex: '\\frac{a}{b}' },
  { label: 'x²', latex: 'x^{2}' },
  { label: '√x', latex: '\\sqrt{x}' },
  { label: 'Σ', latex: '\\sum_{i=1}^{n}' },
  { label: '≤', latex: '\\leq' },
  { label: '×', latex: '\\times' },
]

// Write or change a formula, with a live preview.
export default function MathDialog({ block, initialLatex = '', editing, onSave, onRemove, onClose }) {
  const [latex, setLatex] = useState(initialLatex)
  const previewRef = useRef(null)
  const fieldRef = useAutoFocus()

  useEffect(() => {
    if (previewRef.current) renderLatex(previewRef.current, latex, block)
  }, [latex, block])

  function insertSnippet(snippet) {
    const field = fieldRef.current
    const start = field?.selectionStart ?? latex.length
    const end = field?.selectionEnd ?? latex.length
    const next = latex.slice(0, start) + snippet + latex.slice(end)
    setLatex(next)
    requestAnimationFrame(() => {
      field?.focus()
      field?.setSelectionRange(start + snippet.length, start + snippet.length)
    })
  }

  function handleSubmit(event) {
    event.preventDefault()
    onSave(latex.trim())
  }

  function handleKey(event) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) handleSubmit(event)
  }

  return (
    <BottomSheet icon={<Sigma size={17} />} onClose={onClose} title={block ? 'Formula block' : 'Inline formula'}>
      <form className="study-math-form" onSubmit={handleSubmit}>
        <label className="study-field">
          <span className="study-field-label">LaTeX</span>
          <textarea
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="study-math-source"
            onChange={(event) => setLatex(event.target.value)}
            onKeyDown={handleKey}
            placeholder="e.g. Aset = Liabilitas + Ekuitas"
            ref={fieldRef}
            rows={block ? 3 : 2}
            spellCheck={false}
            value={latex}
          />
        </label>
        <div className="study-math-snippets" aria-label="Insert a symbol">
          {snippets.map((snippet) => (
            <button key={snippet.label} onClick={() => insertSnippet(snippet.latex)} type="button">{snippet.label}</button>
          ))}
        </div>
        <div className="study-math-preview" aria-live="polite">
          <span className="study-field-label">Preview</span>
          <div className={`study-math ${block ? 'is-block' : 'is-inline'}`} ref={previewRef} />
        </div>
        <div className="study-sheet-actions">
          {editing && <button className="study-ghost-button is-danger" onClick={onRemove} type="button">Remove</button>}
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={!latex.trim()} type="submit">{editing ? 'Save formula' : 'Insert formula'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
