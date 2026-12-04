import { Link } from 'react-router-dom'
import { CloudOff, Plus, Sparkles, Sprout } from 'lucide-react'

export function TreeSkeleton() {
  return (
    <div aria-busy="true" className="tree-skeleton" role="status">
      <span className="tree-sr-only">Loading your Knowledge Tree…</span>
      <i style={{ left: '12%', top: '44%' }} />
      <i style={{ left: '40%', top: '22%' }} />
      <i style={{ left: '40%', top: '44%' }} />
      <i style={{ left: '40%', top: '66%' }} />
      <i style={{ left: '68%', top: '14%' }} />
      <i style={{ left: '68%', top: '30%' }} />
    </div>
  )
}

export function TreeFailed({ message, onRetry }) {
  return (
    <div className="tree-empty" role="alert">
      <span className="tree-empty-icon is-warn"><CloudOff aria-hidden="true" size={24} /></span>
      <h2>The tree could not load</h2>
      <p>{message}</p>
      <button className="primary-button" onClick={onRetry} type="button">Try again</button>
    </div>
  )
}

export function TreeEmpty({ course, onCreate, onGenerate }) {
  return (
    <div className="tree-empty">
      <span className="tree-empty-icon"><Sprout aria-hidden="true" size={26} /></span>
      <h2>No concepts yet{course ? ` in ${course.title}` : ''}</h2>
      <p>Start with the big idea of your course, then branch out into the parts that make it up. Or let NEXUS Core draft a first tree from your notes, for you to review.</p>
      <div className="tree-empty-actions">
        <button className="primary-button" onClick={onCreate} type="button">
          <Plus aria-hidden="true" size={17} />Add your first concept
        </button>
        {onGenerate && (
          <button className="secondary-button" onClick={onGenerate} type="button">
            <Sparkles aria-hidden="true" size={17} />Generate with NEXUS Core
          </button>
        )}
      </div>
    </div>
  )
}

export function TreeNoCourses() {
  return (
    <div className="tree-empty">
      <span className="tree-empty-icon"><Sprout aria-hidden="true" size={26} /></span>
      <h2>Your tree grows from a course</h2>
      <p>Create a course in Study first. Its concepts will branch out here.</p>
      <Link className="primary-button" to="/study">Go to Study</Link>
    </div>
  )
}
