import '@xyflow/react/dist/style.css'
import { useRef } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useSearchParams } from 'react-router-dom'
import { useStudy } from '../hooks/StudyContext.jsx'
import TreeView from '../tree/TreeView.jsx'
import { TreeNoCourses, TreeSkeleton } from '../tree/TreeStates.jsx'
import useFillHeight from '../tree/useFillHeight.js'

function TreeWaiting({ loading }) {
  const pageRef = useRef(null)
  useFillHeight(pageRef)
  return (
    <section className="module-page tree-page" ref={pageRef}>
      <header className="tree-header">
        <div className="tree-title"><h1>Knowledge Tree</h1></div>
      </header>
      <div className="tree-stage">
        <div className="tree-board card">{loading ? <TreeSkeleton /> : <TreeNoCourses />}</div>
      </div>
    </section>
  )
}

// /study/tree?course=<id>&node=<id>. Without a course every course is shown;
// `node` selects and centres that concept once the tree has loaded.
export default function KnowledgeTreePage() {
  const [params, setParams] = useSearchParams()
  const { courses, topics, loading } = useStudy()
  const requested = params.get('course')
  const courseId = courses.some((course) => course.id === requested) ? requested : null

  function changeCourse(id) {
    setParams(id ? { course: id } : {}, { replace: true })
  }

  if (loading || !courses.length) return <TreeWaiting loading={loading} />

  return (
    <ReactFlowProvider key={courseId ?? 'all'}>
      <TreeView
        courseId={courseId}
        courses={courses}
        focusId={params.get('node')}
        onCourseChange={changeCourse}
        topics={topics}
      />
    </ReactFlowProvider>
  )
}
