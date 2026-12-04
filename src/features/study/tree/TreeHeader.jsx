import { Plus, Sparkles } from 'lucide-react'
import { understandingSummary } from '../utils/graphUtils.js'

// draftState: null, 'working' (NEXUS Core is drafting) or 'ready' (a draft waits for review).
export default function TreeHeader({ courseId, courses, nodes, isPhone, showCreate, draftState, onCourseChange, onCreate, onGenerate }) {
  const summary = understandingSummary(nodes)
  const generateLabel = draftState === 'ready' ? 'Review draft' : draftState === 'working' ? 'Drafting…' : 'Generate with NEXUS Core'
  return (
    <header className="tree-header">
      <div className="tree-title">
        <h1>Knowledge Tree</h1>
        {summary.total > 0 && (
          <p>
            {summary.total} {summary.total === 1 ? 'concept' : 'concepts'} · {summary.percent}% understood
            {summary.needsReview > 0 && <span className="tree-wide-only"> · {summary.needsReview} to review</span>}
          </p>
        )}
      </div>
      <div className="tree-header-actions">
        <select aria-label="Course" className="tree-course" onChange={(event) => onCourseChange(event.target.value || null)} value={courseId ?? ''}>
          <option value="">All courses</option>
          {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select>
        {onGenerate && (
          <button
            aria-label={generateLabel}
            className={`secondary-button tree-generate-button${draftState ? ' has-draft' : ''}`}
            onClick={onGenerate}
            type="button"
          >
            <Sparkles aria-hidden="true" size={17} />
            <span>{generateLabel}</span>
          </button>
        )}
        {showCreate && !isPhone && (
          <button className="primary-button" onClick={onCreate} type="button">
            <Plus aria-hidden="true" size={17} />New concept
          </button>
        )}
      </div>
    </header>
  )
}
