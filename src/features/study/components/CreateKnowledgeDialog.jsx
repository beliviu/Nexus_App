import { useState } from 'react'
import { ArrowRight, CheckCircle2, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { limits, nodeTypes } from '../utils/studyConstants.js'
import { treePath } from './studyFormat.js'

// Turns a note into a concept on the course's Knowledge Tree.
export default function CreateKnowledgeDialog({ note, defaultTitle, createNode, onClose }) {
  const [title, setTitle] = useState(defaultTitle)
  const [type, setType] = useState('concept')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Give the concept a name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const node = await createNode({
        title: title.trim(),
        node_type: type,
        description: description.trim(),
        course_id: note.course_id,
        topic_id: note.topic_id ?? null,
        content_note_id: note.id,
      })
      setCreated(node)
    } catch (createError) {
      setError(createError.message)
      setBusy(false)
    }
  }

  if (created) {
    return (
      <BottomSheet icon={<Sprout size={17} />} onClose={onClose} title="Knowledge node created">
        <div className="study-created" role="status">
          <CheckCircle2 size={28} strokeWidth={1.7} aria-hidden="true" />
          <p><strong>“{created.title}”</strong> is now on your Knowledge Tree, linked to this note.</p>
          <div className="study-sheet-actions">
            <button className="secondary-button" onClick={onClose} type="button">Keep writing</button>
            <Link className="primary-button" to={treePath(note.course_id, created.id)}>
              See it in the tree <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet icon={<Sprout size={17} />} onClose={onClose} title="Create Knowledge Node">
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <p className="study-sheet-intro field-wide">Name the one idea this note explains. You can connect it to other concepts in the tree later.</p>
        <label className="field-wide">
          <span>Concept name</span>
          <input maxLength={limits.nodeTitle} onChange={(event) => setTitle(event.target.value)} value={title} />
        </label>
        <div className="field-wide study-field">
          <span className="study-field-label" id="study-node-type">Type</span>
          <div aria-labelledby="study-node-type" className="study-chips" role="radiogroup">
            {nodeTypes.map((option) => (
              <button
                aria-checked={type === option.id}
                className="study-chip"
                key={option.id}
                onClick={() => setType(option.id)}
                role="radio"
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <label className="field-wide">
          <span>Short description <small className="study-optional">optional</small></span>
          <textarea
            maxLength={limits.description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="One or two sentences you would want to see when reviewing."
            rows={3}
            value={description}
          />
        </label>
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create node'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
