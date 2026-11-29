import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNavigation from './BottomNavigation.jsx'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'
import useTheme from '../../hooks/useTheme.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useProductivity } from '../../features/productivity/ProductivityContext.jsx'
import { CaptureProvider } from '../../features/capture/CaptureContext.jsx'
import { disableReminders } from '../../services/push/push.js'

export default function AppLayout() {
  const { theme, setTheme, toggleTheme } = useTheme()
  const { user, mode: authMode, signOut } = useAuth()
  const { error } = useProductivity()
  const [signOutError, setSignOutError] = useState('')
  const accountUser = authMode === 'configured' ? user : null

  async function handleSignOut() {
    setSignOutError('')
    try {
      // This device must stop receiving the signed-out account's reminders.
      await disableReminders().catch((pushError) => console.warn(pushError.message))
      await signOut()
    } catch (signOutFailure) {
      setSignOutError(`Could not sign out: ${signOutFailure.message}`)
    }
  }

  return (
    <CaptureProvider>
      <div className="app-shell">
        <Sidebar user={accountUser} theme={theme} onSetTheme={setTheme} onSignOut={handleSignOut} />
        <div className="app-main">
          <Header
            theme={theme}
            onToggleTheme={toggleTheme}
            onSignOut={handleSignOut}
            isAuthenticated={Boolean(accountUser)}
          />
          {(error || signOutError) && (
            <div className="app-error-banner" role="alert">{signOutError || error}</div>
          )}
          <main className="page-content">
            <Outlet />
          </main>
        </div>
        <BottomNavigation />
      </div>
    </CaptureProvider>
  )
}
