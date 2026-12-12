import { Suspense } from 'react'
import { GraduationCap, House, LibraryBig, ListChecks, Network } from 'lucide-react'
import { Link, Outlet, useMatch } from 'react-router-dom'
import { StudyProvider, useStudy } from './hooks/StudyContext.jsx'
import { studyAvailable } from './services/studyClient.js'

function StudyNav() {
  const onTree = useMatch('/study/tree')
  const onPalace = useMatch('/study/palace')
  const onPractice = useMatch('/study/practice')
  return (
    <header className="study-bar">
      <span className="study-bar-brand"><GraduationCap size={17} aria-hidden="true" /> NEXUS Study</span>
      <nav className="study-switch" aria-label="Study sections">
        <Link aria-current={onTree || onPalace || onPractice ? undefined : 'page'} className="study-switch-item" to="/study">
          <House size={15} aria-hidden="true" /> Home
        </Link>
        <Link aria-current={onTree ? 'page' : undefined} className="study-switch-item" to="/study/tree">
          <Network size={15} aria-hidden="true" /> <span><span className="study-switch-long">Knowledge </span>Tree</span>
        </Link>
        <Link aria-current={onPalace ? 'page' : undefined} className="study-switch-item" to="/study/palace">
          <LibraryBig size={15} aria-hidden="true" /> <span><span className="study-switch-long">Mind </span>Palace</span>
        </Link>
        <Link aria-current={onPractice ? 'page' : undefined} className="study-switch-item" to="/study/practice">
          <ListChecks size={15} aria-hidden="true" /> Practice
        </Link>
      </nav>
    </header>
  )
}

function StudyShell() {
  const { error, clearError } = useStudy()
  // The Studio is for writing only, so it leaves the section switch out.
  const writing = useMatch('/study/note/:noteId')
  const home = useMatch('/study')
  const course = useMatch('/study/course/:courseId')
  const practice = useMatch('/study/practice')
  // Home, a course, Practice and the Studio fit one screen; the Tree and the
  // Palace already size their own canvas to the window.
  const fits = writing || home || course || practice
  return (
    <div className={`study-root${writing ? ' is-writing' : ''}${fits ? ' screen-page' : ''}`}>
      {!writing && <StudyNav />}
      {error && (
        <p className="form-message form-message-error study-error" role="alert">
          <span>{error}</span>
          <button className="text-button" onClick={clearError} type="button">Dismiss</button>
        </p>
      )}
      <Suspense fallback={<p className="empty-copy study-loading" role="status">Opening Study…</p>}>
        <Outlet />
      </Suspense>
    </div>
  )
}

// Study keeps its data in Supabase only (there is no local demo mode), so
// without a connected account it shows a short note instead of the pages.
export default function StudyLayout() {
  if (!studyAvailable) {
    return (
      <section className="module-page">
        <h1>Study needs your NEXUS account</h1>
        <p>Connect Supabase and sign in to use NEXUS Study. Your courses and notes are stored privately in your own database.</p>
      </section>
    )
  }
  return (
    <StudyProvider>
      <StudyShell />
    </StudyProvider>
  )
}
