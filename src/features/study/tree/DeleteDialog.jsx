import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export default function DeleteDialog({ node, linkCount, childCount, hasParent, onConfirm, onClose }) {
  const [keepChildren, setKeepChildren] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const canMoveUp = childCount > 0 && hasParent

  async function handleDelete() {
    setSaving(true)
    setMessage('')
    try {
      await onConfirm({ keepChildren: canMoveUp && keepChildren })
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  return (
    <BottomSheet icon={<Trash2 size={18} />} onClose={onClose} title="Delete concept">
      <div className="tree-confirm">
        <p>
          Delete <strong>{node.title}</strong>?{' '}
          {linkCount > 0 ? `Its ${plural(linkCount, 'link')} will be removed too.` : 'It has no links.'}
          {node.content_note_id && ' Its note is kept.'}
        </p>
        {canMoveUp && (
          <fieldset className="tree-link-group">
            <legend>Its {plural(childCount, 'child concept')}</legend>
            <label className="tree-link-option">
              <input checked={keepChildren} name="tree-children" onChange={() => setKeepChildren(true)} type="radio" />
              <span>Move its children up one level</span>
            </label>
            <label className="tree-link-option">
              <input checked={!keepChildren} name="tree-children" onChange={() => setKeepChildren(false)} type="radio" />
              <span>Leave them as separate roots</span>
            </label>
          </fieldset>
        )}
        {childCount > 0 && !hasParent && (
          <p className="tree-dialog-note">Its {plural(childCount, 'child concept')} will become separate trees.</p>
        )}
        {message && <p className="form-message form-message-error" role="alert">{message}</p>}
        <div className="tree-dialog-actions">
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button tree-danger" disabled={saving} onClick={handleDelete} type="button">
            {saving ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
