import { useMemo, useState } from 'react'
import { FileText, Search } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { editedAgo, noteTitle, toneClass } from './studyFormat.js'
import useAutoFocus from './useAutoFocus.js'

const shown = 60

// Picks the note to make questions from. `notes` come from listAllNotes().
export default function QuizNotePicker({ notes, loading, courseById, onPick, onClose }) {
  const focusRef = useAutoFocus()
  const [query, setQuery] = useState('')
  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return notes.filter((note) => {
      const text = `${note.title} ${note.preview ?? ''} ${courseById.get(note.course_id)?.title ?? ''}`.toLowerCase()
      return words.every((word) => text.includes(word))
    })
  }, [courseById, notes, query])

  return (
    <BottomSheet onClose={onClose} title="Pick a note">
      <div className="study-picker">
        <p className="study-sheet-intro">NEXUS Core turns the note you pick into practice questions. You review them before they are saved.</p>
        <label className="study-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Find a note"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a note by title, course or words in it"
            ref={focusRef}
            type="search"
            value={query}
          />
        </label>
        {loading ? (
          <p className="empty-copy" role="status">Loading notes…</p>
        ) : results.length ? (
          <ul className="study-picker-list">
            {results.slice(0, shown).map((note) => {
              const course = courseById.get(note.course_id)
              return (
                <li key={note.id}>
                  <button className={`study-picker-item ${toneClass(course?.color)}`} onClick={() => onPick(note)} type="button">
                    <FileText size={16} aria-hidden="true" />
                    <span>
                      <strong>{noteTitle(note)}</strong>
                      <small>{course ? `${course.title} · ` : ''}Edited {editedAgo(note.updated_at)}</small>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty-copy">{query ? 'No notes match that.' : 'Write a note in one of your courses first.'}</p>
        )}
      </div>
    </BottomSheet>
  )
}
