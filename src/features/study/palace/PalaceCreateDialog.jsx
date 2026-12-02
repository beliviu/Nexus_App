import { useState } from 'react'
import { Lightbulb } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAutoFocus from '../components/useAutoFocus.js'
import { limits, nodeTypes } from '../utils/studyConstants.js'

// Quick-create: a new concept placed straight into a building and room.
// Defaults to where you are standing; the room is the topic (Lobby = none).
export default function PalaceCreateDialog({ courses, topics, defaultCourseId, defaultTopicId, onSubmit, onClose }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState('concept')
  const [description, setDescription] = useState('')
  const [courseId, setCourseId] = useState(defaultCourseId ?? courses[0]?.id ?? '')
  const [topicId, setTopicId] = useState(defaultTopicId ?? '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const titleRef = useAutoFocus()
  const courseTopics = topics.filter((topic) => topic.course_id === courseId)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setMessage('Give the concept a name.')
      return
    }
    if (!courseId) {
      setMessage('Pick the building (course) it belongs to.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      await onSubmit(courseId, {
        title: title.trim(),
        node_type: type,
        topic_id: topicId || null,
        description: description.trim(),
      })
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  return (
    <BottomSheet icon={<Lightbulb size={18} />} onClose={onClose} title="New concept">
      <form className="productivity-form study-sheet-form" noValidate onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Name</span>
          <input
            maxLength={limits.nodeTitle}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Debit and credit"
            ref={titleRef}
            required
            value={title}
          />
        </label>
        <div className="field-wide study-field">
          <span className="study-field-label" id="palace-node-type">Type</span>
          <div aria-labelledby="palace-node-type" className="study-chips" role="radiogroup">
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
        <label>
          <span>Building (course)</span>
          <select
            onChange={(event) => {
              setCourseId(event.target.value)
              setTopicId('')
            }}
            required
            value={courseId}
          >
            {!courseId && <option disabled value="">Choose a course</option>}
            {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </label>
        <label>
          <span>Room <small className="study-optional">optional</small></span>
          <select onChange={(event) => setTopicId(event.target.value)} value={topicId}>
            <option value="">Lobby (no topic)</option>
            {courseTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
          </select>
        </label>
        <label className="field-wide">
          <span>Short description <small className="study-optional">optional</small></span>
          <textarea
            maxLength={limits.description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="One or two lines in your own words."
            rows={2}
            value={description}
          />
        </label>
        {message && <p className="form-message form-message-error field-wide" role="alert">{message}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={saving} type="submit">{saving ? 'Adding…' : 'Add to the palace'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
