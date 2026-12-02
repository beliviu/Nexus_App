import { useState } from 'react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAutoFocus from '../components/useAutoFocus.js'

function normalizeUrl(value) {
  const url = value.trim()
  if (!url) return ''
  if (/^(https?:|mailto:|tel:|\/)/i.test(url)) return url
  return `https://${url}`
}

// Add, change or remove a web link on the selected text.
export default function LinkDialog({ initialHref, needsText, onApply, onRemove, onClose }) {
  const focusRef = useAutoFocus()
  const [href, setHref] = useState(initialHref ?? '')
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    const url = normalizeUrl(href)
    if (!url) {
      setError('Paste or type a web address.')
      return
    }
    onApply({ href: url, text: needsText ? (text.trim() || url) : null })
  }

  return (
    <BottomSheet onClose={onClose} title={initialHref ? 'Edit link' : 'Add link'}>
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Web address</span>
          <input
            ref={focusRef}
            inputMode="url"
            onChange={(event) => setHref(event.target.value)}
            placeholder="https://"
            type="text"
            value={href}
          />
        </label>
        {needsText && (
          <label className="field-wide">
            <span>Text to show <small className="study-optional">optional</small></span>
            <input onChange={(event) => setText(event.target.value)} value={text} />
          </label>
        )}
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          {initialHref && <button className="study-ghost-button is-danger" onClick={onRemove} type="button">Remove link</button>}
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" type="submit">{initialHref ? 'Save link' : 'Add link'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
