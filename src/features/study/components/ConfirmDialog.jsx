import { useState } from 'react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'

// Asks before something that cannot be undone. onConfirm may return a promise;
// the sheet stays open with the error if it fails.
export default function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose, danger = true }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleConfirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (confirmError) {
      setError(confirmError.message)
      setBusy(false)
    }
  }

  return (
    <BottomSheet onClose={onClose} title={title}>
      <div className="study-confirm">
        {children}
        {error && <p className="inline-form-error" role="alert">{error}</p>}
        <div className="study-sheet-actions">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button
            className={danger ? 'primary-button study-danger-button' : 'primary-button'}
            disabled={busy}
            onClick={handleConfirm}
            type="button"
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
