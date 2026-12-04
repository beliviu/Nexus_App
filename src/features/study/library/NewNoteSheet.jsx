import { useState } from 'react'
import { BookPlus } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { orderTopics } from '../utils/topicOrder.js'

// A new book: pick its shelf (course) and, if you like, a chapter. The note
// itself is written in the Studio, which opens right after.
export default function NewNoteSheet({ courses, topics, defaultCourseId, onCreate, onClose }) {
  const [courseId, setCourseId] = useState(defaultCourseId ?? courses[0]?.id ?? '')
  const [topicId, setTopicId] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const chapters = orderTopics(topics.filter((topic) => topic.course_id === courseId))

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onCreate({ course_id: courseId, topic_id: topicId || null, title: title.trim() })
    } catch (createError) {
      setError(createError.message)
      setBusy(false)
    }
  }

  return (
    <BottomSheet icon={<BookPlus size={18} />} onClose={onClose} title="New note">
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Shelf (course)</span>
          <select
            onChange={(event) => {
              setCourseId(event.target.value)
              setTopicId('')
            }}
            required
            value={courseId}
          >
            {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </label>
        <label className="field-wide">
          <span>Chapter</span>
          <select onChange={(event) => setTopicId(event.target.value)} value={topicId}>
            <option value="">No chapter</option>
            {chapters.map((topic) => (
              <option key={topic.id} value={topic.id}>{`${'  '.repeat(topic.depth)}${topic.title}`}</option>
            ))}
          </select>
        </label>
        <label className="field-wide">
          <span>Title <small>(optional)</small></span>
          <input maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Untitled note" value={title} />
        </label>
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={busy || !courseId} type="submit">{busy ? 'Creating…' : 'Create and write'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
