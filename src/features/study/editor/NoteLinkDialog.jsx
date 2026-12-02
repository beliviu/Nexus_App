import { useEffect, useMemo, useState } from 'react'
import { FileText, Search } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { useStudy } from '../hooks/StudyContext.jsx'
import useCourseNotes from '../hooks/useCourseNotes.js'
import { searchNotes } from '../services/studyService.js'
import { editedAgo, noteTitle, toneClass } from '../components/studyFormat.js'
import useAutoFocus from '../components/useAutoFocus.js'

function matches(note, words) {
  const text = `${note.title} ${note.preview ?? ''}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

// Picks another Study note to link to: this course first, every course when searching.
export default function NoteLinkDialog({ courseId, currentNoteId, onPick, onClose }) {
  const focusRef = useAutoFocus()
  const { courses } = useStudy()
  const { notes, loading } = useCourseNotes(courseId)
  const [query, setQuery] = useState('')
  const [elsewhere, setElsewhere] = useState([])
  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)

  useEffect(() => {
    const text = query.trim()
    if (text.length < 2) {
      setElsewhere([])
      return undefined
    }
    let live = true
    const timer = setTimeout(() => {
      searchNotes(text, 12)
        .then((found) => { if (live) setElsewhere(found.filter((note) => note.course_id !== courseId)) })
        .catch(() => { if (live) setElsewhere([]) })
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [query, courseId])

  const here = notes.filter((note) => note.id !== currentNoteId && matches(note, words))
  const others = elsewhere.filter((note) => note.id !== currentNoteId)
  const results = [...here, ...others]

  return (
    <BottomSheet onClose={onClose} title="Link to a note">
      <div className="study-picker">
        <label className="study-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Find a note"
            ref={focusRef}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a note by title or words in it"
            type="search"
            value={query}
          />
        </label>
        {loading ? (
          <p className="empty-copy" role="status">Loading notes…</p>
        ) : results.length ? (
          <ul className="study-picker-list">
            {results.map((note) => {
              const course = courseById.get(note.course_id)
              return (
                <li key={note.id}>
                  <button className={`study-picker-item ${toneClass(course?.color)}`} onClick={() => onPick(note)} type="button">
                    <FileText size={16} aria-hidden="true" />
                    <span>
                      <strong>{noteTitle(note)}</strong>
                      <small>
                        {note.course_id !== courseId && course ? `${course.title} · ` : ''}
                        Edited {editedAgo(note.updated_at)}
                      </small>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty-copy">{query ? 'No notes match that yet.' : 'This is the only note in the course so far.'}</p>
        )}
      </div>
    </BottomSheet>
  )
}
