import { ArrowRight, BookOpen, FileText, ListChecks, Network, Plus, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import { editedAgo, notePath, noteTitle, toneClass, treePath } from './studyFormat.js'

export function ContinueCard({ note, course }) {
  return (
    <Link className={`study-continue ${toneClass(course?.color)}`} to={notePath(note.id)}>
      <span className="study-continue-copy">
        <span className="study-kicker">Continue learning</span>
        <strong className="study-continue-title">{noteTitle(note)}</strong>
        {note.preview && <span className="study-continue-preview">{note.preview}</span>}
        <span className="study-continue-meta">
          {course && <><span className="study-dot" aria-hidden="true" />{course.title} · </>}
          Edited {editedAgo(note.updated_at)}
        </span>
      </span>
      <span className="study-continue-action" aria-hidden="true">
        <span>Resume</span>
        <ArrowRight size={17} />
      </span>
    </Link>
  )
}

export function DuePrompt({ count }) {
  return (
    <Link className="study-due-prompt" to="/study/practice">
      <ListChecks size={15} aria-hidden="true" />
      <span>{count} {count === 1 ? 'card' : 'cards'} to review</span>
      <ArrowRight size={14} aria-hidden="true" />
    </Link>
  )
}

export function RecentNotes({ notes, courseById }) {
  return (
    <ul className="study-recent-list">
      {notes.map((note) => {
        const course = courseById.get(note.course_id)
        return (
          <li key={note.id}>
            <Link className={`study-recent-item ${toneClass(course?.color)}`} to={notePath(note.id)}>
              <FileText size={16} aria-hidden="true" />
              <span className="study-recent-copy">
                <strong>{noteTitle(note)}</strong>
                <small>{course ? `${course.title} · ` : ''}{editedAgo(note.updated_at)}</small>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function KnowledgeGrowth({ understood, needsReview, total }) {
  return (
    <section className="study-growth" aria-labelledby="study-growth-title">
      <div className="study-growth-head">
        <Sprout size={17} aria-hidden="true" />
        <h2 id="study-growth-title">Knowledge growth</h2>
      </div>
      {total ? (
        <dl className="study-growth-numbers">
          <div>
            <dt>Understood</dt>
            <dd>{understood}<small> / {total}</small></dd>
          </div>
          <div className={needsReview ? 'is-review' : ''}>
            <dt>Need review</dt>
            <dd>{needsReview}</dd>
          </div>
        </dl>
      ) : (
        <p className="study-growth-empty">Concepts you take from your notes grow into a tree you can revisit.</p>
      )}
      <Link className="study-quiet-link" to={treePath()}>
        <Network size={15} aria-hidden="true" /> Open Knowledge Tree <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  )
}

export function StudyWelcome({ onCreate }) {
  return (
    <section className="study-welcome">
      <span className="study-welcome-mark" aria-hidden="true"><BookOpen size={26} strokeWidth={1.6} /></span>
      <h1>Your knowledge, in one calm place</h1>
      <p>
        Write notes for each course in your own words, then turn the key ideas into concepts on a Knowledge Tree.
        Over time you can see what you understand and what is worth another look.
      </p>
      <button className="primary-button study-welcome-action" onClick={onCreate} type="button">
        <Plus size={17} /> Create your first course
      </button>
    </section>
  )
}
