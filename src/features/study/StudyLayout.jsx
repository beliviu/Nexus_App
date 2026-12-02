import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { StudyProvider, useStudy } from './hooks/StudyContext.jsx'
import { studyAvailable } from './services/studyClient.js'

function StudyShell() {
  const { error, clearError } = useStudy()
  return (
    <div className="study-root">
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error} <button className="text-button" onClick={clearError} type="button">Dismiss</button>
        </p>
      )}
      <Suspense fallback={<p className="empty-copy" role="status">Opening Study…</p>}>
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
