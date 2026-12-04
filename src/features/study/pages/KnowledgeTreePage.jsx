import '@xyflow/react/dist/style.css'
import { useEffect, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useSearchParams } from 'react-router-dom'
import { useStudy } from '../hooks/StudyContext.jsx'
import useTreeDraft from '../hooks/useTreeDraft.js'
import GenerateTreeDialog from '../tree/GenerateTreeDialog.jsx'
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

// /study/tree?course=<id>&node=<id>&generate=1. Without a course every course
// is shown; `node` selects and centres that concept once the tree has loaded;
// `generate` opens "Generate with NEXUS Core" once (and is then dropped).
export default function KnowledgeTreePage() {
  const [params, setParams] = useSearchParams()
  const { courses, topics, stats, loading } = useStudy()
  const requested = params.get('course')
  const courseId = courses.some((course) => course.id === requested) ? requested : null

  // The draft lives here, above the per-course tree, so closing the sheet or
  // switching course on save never loses it.
  const [generateOpen, setGenerateOpen] = useState(false)
  const [draftCourseId, setDraftCourseId] = useState(null)
  // '' reads the whole course; a topic id reads that chapter only.
  const [draftTopicId, setDraftTopicId] = useState('')
  const session = useTreeDraft(draftCourseId, draftTopicId)

  // A chapter belongs to one course, so a new course starts from all of it.
  useEffect(() => { setDraftTopicId('') }, [draftCourseId])
  const [refreshToken, setRefreshToken] = useState(0)

  function changeCourse(id) {
    setParams(id ? { course: id } : {}, { replace: true })
  }

  function openGenerate() {
    // A draft in progress keeps its course; otherwise start from the one in view.
    if (session.phase === 'idle' && courseId) setDraftCourseId(courseId)
    setGenerateOpen(true)
  }

  useEffect(() => {
    if (loading || params.get('generate') !== '1') return
    if (courseId) setDraftCourseId(courseId)
    setGenerateOpen(true)
    const next = new URLSearchParams(params)
    next.delete('generate')
    setParams(next, { replace: true })
  }, [courseId, loading, params, setParams])

  // Saved: show the course that grew, freshly loaded and fitted.
  const savedFor = session.phase === 'done' ? draftCourseId : null
  useEffect(() => {
    if (!savedFor) return
    if (savedFor !== courseId) changeCourse(savedFor)
    else setRefreshToken((value) => value + 1)
  }, [savedFor]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || !courses.length) return <TreeWaiting loading={loading} />

  const pending = session.phase === 'generating' ? 'working' : session.phase === 'review' ? 'ready' : null

  return (
    <>
      <ReactFlowProvider key={courseId ?? 'all'}>
        <TreeView
          courseId={courseId}
          courses={courses}
          draftState={pending}
          focusId={params.get('node')}
          onCourseChange={changeCourse}
          onGenerate={openGenerate}
          refreshToken={refreshToken}
          topics={topics}
        />
      </ReactFlowProvider>
      {generateOpen && (
        <GenerateTreeDialog
          courseId={draftCourseId}
          courses={courses.filter((course) => !course.archived)}
          noteCount={stats[draftCourseId]?.notes ?? 0}
          onClose={() => setGenerateOpen(false)}
          onCourse={setDraftCourseId}
          onDone={() => setGenerateOpen(false)}
          onTopic={setDraftTopicId}
          session={session}
          topicId={draftTopicId}
          topics={topics}
        />
      )}
    </>
  )
}
