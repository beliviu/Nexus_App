import { useState } from 'react'
import { Network } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'

export default function ArrangeDialog({ count, onConfirm, onClose }) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function handleArrange() {
    setSaving(true)
    setMessage('')
    try {
      await onConfirm()
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  return (
    <BottomSheet icon={<Network size={18} />} onClose={onClose} title="Auto-arrange">
      <div className="tree-confirm">
        <p>Lay out all {count} concepts as a tidy tree, parents on the left and their children to the right. This replaces where you placed them.</p>
        {message && <p className="form-message form-message-error" role="alert">{message}</p>}
        <div className="tree-dialog-actions">
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button autoFocus className="primary-button" disabled={saving} onClick={handleArrange} type="button">
            {saving ? 'Arranging…' : 'Arrange'}
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
