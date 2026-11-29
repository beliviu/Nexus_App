import { Route, Routes } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout.jsx'
import { AuthProvider, useAuth } from '../features/auth/AuthContext.jsx'
import AnalyticsPage from '../features/analytics/pages/AnalyticsPage.jsx'
import AssistantPage from '../features/assistant/pages/AssistantPage.jsx'
import AuthPage from '../features/auth/AuthPage.jsx'
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx'
import GrowthPage from '../features/growth/pages/GrowthPage.jsx'
import PlannerPage from '../features/planner/pages/PlannerPage.jsx'
import { ProductivityProvider } from '../features/productivity/ProductivityContext.jsx'

function NotFoundPage() {
  return (
    <section className="not-found">
      <span className="eyebrow">404 · NOT FOUND</span>
      <h1>This page isn’t here yet.</h1>
      <p>Head back to your overview to keep your day moving.</p>
    </section>
  )
}

function SetupPage() {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <span className="brand-mark">N</span>
        <span className="eyebrow">SUPABASE SETUP REQUIRED</span>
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
        <Route index element={<DashboardPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="planner" element={<PlannerPage />} />
        <Route path="growth" element={<GrowthPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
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
