import { useState } from 'react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { noteTitle } from './studyFormat.js'

export default function MoveNoteDialog({ note, tree, onMove, onClose }) {
  const [topicId, setTopicId] = useState(note.topic_id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onMove(topicId || null)
      onClose()
    } catch (moveError) {
      setError(moveError.message)
      setBusy(false)
    }
  }

  return (
    <BottomSheet onClose={onClose} title="Move to topic">
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Topic for “{noteTitle(note)}”</span>
          <select onChange={(event) => setTopicId(event.target.value)} value={topicId}>
            <option value="">No topic</option>
            {tree.map(({ topic, children }) => [
              <option key={topic.id} value={topic.id}>{topic.title}</option>,
              ...children.map((child) => <option key={child.id} value={child.id}>{' '}{child.title}</option>),
            ])}
          </select>
        </label>
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={busy} type="submit">{busy ? 'Moving…' : 'Move note'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
