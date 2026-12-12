import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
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

// A course id picks the same cover pattern and shelf height every time.
function hashOf(id) {
  let value = 0
  for (const char of String(id)) value = (value * 31 + char.charCodeAt(0)) >>> 0
  return value
}

const openDelay = 460

export default function CourseCard({ course, stats }) {
  const { notes = 0, nodes = 0, understood = 0 } = stats ?? {}
  const navigate = useNavigate()
  const [opening, setOpening] = useState(false)
  const timer = useRef(0)
  const hash = hashOf(course.id)
  const percent = nodes ? Math.round((understood / nodes) * 100) : 0
  const path = `/study/course/${course.id}`

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // The cover swings open, then the course page takes over.
  function open(event) {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
    if (modified || opening) return
    event.preventDefault()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigate(path)
      return
    }
    setOpening(true)
    timer.current = window.setTimeout(() => navigate(path), openDelay)
  }

  return (
    <Link
      aria-label={`${course.title}, ${plural(notes, 'note')}, ${plural(nodes, 'concept')}`}
      className={`study-course-card study-book ${toneClass(course.color)}${opening ? ' is-opening' : ''}`}
      data-pattern={hash % 6}
      onClick={open}
      style={{ '--lift': `${[0, 8, 14][(hash >>> 3) % 3]}px` }}
      to={path}
    >
      <span aria-hidden="true" className="study-book-pages">
        <span className="study-book-inside">{course.description || 'Nothing written here yet.'}</span>
        <span className="study-book-open">Open <ArrowRight size={14} /></span>
      </span>
      <span className="study-book-cover">
        <span aria-hidden="true" className="study-book-art" />
        <span className="study-book-label">
          <strong>{course.title}</strong>
          <span>{plural(notes, 'note')} · {plural(nodes, 'concept')}</span>
        </span>
      </span>
      {nodes > 0 && (
        <span
          aria-label={`${understood} of ${nodes} concepts understood`}
          className="study-book-mark"
          role="img"
          style={{ '--value': `${Math.max(percent, 8)}%` }}
        />
      )}
    </Link>
  )
}
