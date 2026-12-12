import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useStudy } from '../hooks/StudyContext.jsx'
import useCourseNotes from '../hooks/useCourseNotes.js'
import CourseCard from '../components/CourseCard.jsx'
import CourseDialog from '../components/CourseDialog.jsx'
import { ContinueCard, DuePrompt, KnowledgeGrowth, RecentNotes, StudyWelcome } from '../components/HomePieces.jsx'
import { listCards } from '../services/quizService.js'
import { countDue } from '../utils/practiceDeck.js'
import { greeting, motivation } from '../components/studyFormat.js'
import { ScrollArea } from '../../../components/layout/OneScreen.jsx'

function firstName(user) {
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || ''
  return name.split(/\s+/)[0]
}

export default function StudyHome() {
  const { user } = useAuth()
  const { courses, stats, loading, createCourse } = useStudy()
  const { notes: recent } = useCourseNotes(null, { recentLimit: 6 })
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [due, setDue] = useState(0)

  // A quiet nudge only; before quizzes are switched on it simply stays hidden.
  useEffect(() => {
    let live = true
    listCards().then((cards) => { if (live) setDue(countDue(cards)) }).catch(() => {})
    return () => { live = false }
  }, [])

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const active = courses.filter((course) => !course.archived)
  const archived = courses.filter((course) => course.archived)
  const growth = useMemo(() => Object.values(stats).reduce((sum, item) => ({
    total: sum.total + item.nodes,
    understood: sum.understood + item.understood,
    needsReview: sum.needsReview + item.needsReview,
  }), { total: 0, understood: 0, needsReview: 0 }), [stats])

  async function handleCreate(input) {
    const course = await createCourse(input)
    if (course?.id) navigate(`/study/course/${course.id}`)
  }

  const dialog = creating && <CourseDialog onClose={() => setCreating(false)} onSave={handleCreate} />

  if (loading) {
    return (
      <div className="study-home" aria-busy="true">
        <p className="empty-copy study-loading" role="status">Gathering your courses…</p>
      </div>
    )
  }

  if (!courses.length) {
    return (
      <div className="study-home">
        <StudyWelcome onCreate={() => setCreating(true)} />
        {dialog}
      </div>
    )
  }

  const [latest, ...others] = recent
  const name = firstName(user)

  return (
    <div className="study-home screen-body">
      <header className="study-greeting">
        <h1>{greeting()}{name ? `, ${name}` : ''}</h1>
        <p>{motivation()}</p>
        {due > 0 && <DuePrompt count={due} />}
      </header>

      {latest && <ContinueCard course={courseById.get(latest.course_id)} note={latest} />}

      <section className="study-section" aria-labelledby="study-courses-title">
        <div className="study-section-head">
          <h2 id="study-courses-title">My courses</h2>
          <button className="study-ghost-button" onClick={() => setCreating(true)} type="button">
            <Plus size={16} /> New course
          </button>
        </div>
        {active.length ? (
          <div className="study-course-grid is-shelf">
            {active.map((course) => <CourseCard course={course} key={course.id} stats={stats[course.id]} />)}
          </div>
        ) : (
          <p className="empty-copy">Every course is archived. Start a new one, or open an archived course below.</p>
        )}
        {archived.length > 0 && (
          <div className="study-archived">
            <button
              aria-expanded={showArchived}
              className="study-disclosure"
              onClick={() => setShowArchived((value) => !value)}
              type="button"
            >
              <ChevronDown size={15} aria-hidden="true" /> Archived ({archived.length})
            </button>
            {showArchived && (
              <div className="study-course-grid is-archived">
                {archived.map((course) => <CourseCard course={course} key={course.id} stats={stats[course.id]} />)}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="study-home-split">
        {others.length > 0 && (
          <section className="study-section study-panel" aria-labelledby="study-recent-title">
            <div className="study-section-head">
              <h2 id="study-recent-title">Recently edited</h2>
            </div>
            <ScrollArea className="study-recent-scroll" label="Recently edited notes">
              <RecentNotes courseById={courseById} notes={others.slice(0, 5)} />
            </ScrollArea>
          </section>
        )}
        <KnowledgeGrowth {...growth} />
      </div>

      {dialog}
    </div>
  )
}
