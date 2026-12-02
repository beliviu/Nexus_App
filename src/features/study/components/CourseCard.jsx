import { Link } from 'react-router-dom'
import { plural, toneClass } from './studyFormat.js'

export function UnderstandingBar({ understood = 0, total = 0 }) {
  if (!total) return <p className="study-progress-label">No concepts yet</p>
  const percent = Math.round((understood / total) * 100)
  return (
    <div className="study-progress-wrap">
      <div
        aria-label={`${understood} of ${total} concepts understood`}
        className="study-progress"
        role="img"
        style={{ '--value': `${percent}%` }}
      >
        <span />
      </div>
      <p className="study-progress-label">{understood} of {total} understood</p>
    </div>
  )
}

export default function CourseCard({ course, stats }) {
  const { notes = 0, nodes = 0, understood = 0 } = stats ?? {}
  return (
    <Link className={`study-course-card ${toneClass(course.color)}`} to={`/study/course/${course.id}`}>
      <span className="study-course-mark" aria-hidden="true">{course.title.trim().slice(0, 1).toUpperCase()}</span>
      <span className="study-course-copy">
        <strong>{course.title}</strong>
        {course.description && <span className="study-course-description">{course.description}</span>}
      </span>
      <span className="study-course-meta">{plural(notes, 'note')} · {plural(nodes, 'concept')}</span>
      <UnderstandingBar total={nodes} understood={understood} />
    </Link>
  )
}
