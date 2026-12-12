import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout.jsx'
import { AuthProvider, useAuth } from '../features/auth/AuthContext.jsx'
import AnalyticsPage from '../features/analytics/pages/AnalyticsPage.jsx'
import IntelligenceCenter from '../features/intelligence/IntelligenceCenter.jsx'
import AuthPage from '../features/auth/AuthPage.jsx'
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx'
import HomeScreen from '../features/home/HomeScreen.jsx'
import FinancePage from '../features/finance/pages/FinancePage.jsx'
import GrowthPage from '../features/growth/pages/GrowthPage.jsx'
import KnowledgePage from '../features/knowledge/pages/KnowledgePage.jsx'
import PlannerPage from '../features/planner/pages/PlannerPage.jsx'
import { ProductivityProvider } from '../features/productivity/ProductivityContext.jsx'
import SettingsPage from '../features/settings/SettingsPage.jsx'

// Study loads only when opened, so its editor and graph code stay out of the main bundle.
const StudyLayout = lazy(() => import('../features/study/StudyLayout.jsx'))
const StudyHome = lazy(() => import('../features/study/pages/StudyHome.jsx'))
const StudyCoursePage = lazy(() => import('../features/study/pages/StudyCoursePage.jsx'))
const KnowledgeStudioPage = lazy(() => import('../features/study/pages/KnowledgeStudioPage.jsx'))
const KnowledgeTreePage = lazy(() => import('../features/study/pages/KnowledgeTreePage.jsx'))
// The Mind Palace pulls in three.js, so it loads only when someone opens it.
const MindPalacePage = lazy(() => import('../features/study/pages/MindPalacePage.jsx'))
const StudyPracticePage = lazy(() => import('../features/study/pages/StudyPracticePage.jsx'))

function NotFoundPage() {
  return (
    <section className="not-found">
      <span className="eyebrow">404</span>
      <h1>This page isn’t here.</h1>
      <p><Link to="/">Back to Home</Link></p>
    </section>
  )
}

function SetupPage() {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <span className="eyebrow">Supabase setup required</span>
        <h1>Connect your NEXUS backend</h1>
        <p>
          Both Supabase settings are required. Copy <code>.env.example</code> to
          <code> .env.local</code>, add your project URL and publishable anon key,
          then restart the Vite server.
        </p>
        <ul>
          <li><code>VITE_SUPABASE_URL</code></li>
          <li><code>VITE_SUPABASE_ANON_KEY</code></li>
        </ul>
        <p className="setup-note">
          Never put a Supabase service-role key in the frontend. The database migration
          enables row-level security for every user-owned table.
        </p>
      </section>
    </main>
  )
}

function AppRoutes() {
  const { mode, loading, user, recovering } = useAuth()

  if (mode === 'incomplete') return <SetupPage />
  if (mode === 'configured' && loading) {
    return <main className="app-loading" role="status">Restoring your secure session…</main>
  }
  if (mode === 'configured' && (!user || recovering)) return <AuthPage />

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomeScreen />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="assistant" element={<IntelligenceCenter />} />
        <Route path="planner" element={<PlannerPage />} />
        <Route path="growth" element={<GrowthPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="knowledge" element={<KnowledgePage />} />
        <Route path="study" element={<Suspense fallback={<p className="empty-copy" role="status">Opening Study…</p>}><StudyLayout /></Suspense>}>
          <Route index element={<StudyHome />} />
          <Route path="course/:courseId" element={<StudyCoursePage />} />
          <Route path="note/:noteId" element={<KnowledgeStudioPage />} />
          <Route path="tree" element={<KnowledgeTreePage />} />
          <Route path="palace" element={<MindPalacePage />} />
          <Route path="practice" element={<StudyPracticePage />} />
        </Route>
        <Route path="finance" element={<FinancePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ProductivityProvider>
        <AppRoutes />
      </ProductivityProvider>
    </AuthProvider>
  )
}
