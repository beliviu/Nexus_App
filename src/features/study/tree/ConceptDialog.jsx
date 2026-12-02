import { useState } from 'react'
import { Lightbulb } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { limits, nodeTypes } from '../utils/studyConstants.js'

// New concept, either free-standing or as a child of `parent`.
export default function ConceptDialog({ courses, topics, defaultCourseId, lockedCourse, parent, onSubmit, onClose }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState('concept')
  const [description, setDescription] = useState('')
  const [courseId, setCourseId] = useState(parent?.course_id ?? defaultCourseId ?? '')
  const [topicId, setTopicId] = useState(parent?.topic_id ?? '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const courseTopics = topics.filter((topic) => topic.course_id === courseId)
  const chooseCourse = !lockedCourse && !parent

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setMessage('Give the concept a name.')
      return
    }
    if (!courseId) {
      setMessage('Pick the course this concept belongs to.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      await onSubmit({
        title: title.trim(),
        node_type: type,
        description: description.trim(),
        course_id: courseId,
        topic_id: topicId || null,
      })
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  return (
    <BottomSheet icon={<Lightbulb size={18} />} onClose={onClose} title={parent ? 'New child concept' : 'New concept'}>
      {parent && <p className="tree-dialog-lead">Under <strong>{parent.title}</strong></p>}
      <form className="productivity-form tree-form" noValidate onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Name</span>
          <input
            autoFocus
            maxLength={limits.nodeTitle}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Accounting equation"
            required
            value={title}
          />
        </label>
        <label className={chooseCourse ? '' : 'field-wide'}>
          <span>Type</span>
          <select onChange={(event) => setType(event.target.value)} value={type}>
            {nodeTypes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {chooseCourse && (
          <label>
            <span>Course</span>
            <select
              onChange={(event) => {
                setCourseId(event.target.value)
                setTopicId('')
              }}
              required
              value={courseId}
            >
              <option disabled value="">Choose a course</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
          </label>
        )}
        {courseTopics.length > 0 && (
          <label className="field-wide">
            <span>Topic <small className="tree-optional">optional</small></span>
            <select onChange={(event) => setTopicId(event.target.value)} value={topicId}>
              <option value="">No topic</option>
              {courseTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
          </label>
        )}
        <label className="field-wide">
          <span>Short description <small className="tree-optional">optional</small></span>
          <textarea
            maxLength={limits.description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="One or two lines in your own words."
            rows={3}
            value={description}
          />
        </label>
        {message && <p className="form-message form-message-error field-wide" role="alert">{message}</p>}
        <div className="tree-dialog-actions field-wide">
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={saving} type="submit">{saving ? 'Adding…' : 'Add concept'}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
