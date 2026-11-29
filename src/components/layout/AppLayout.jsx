import { Outlet } from 'react-router-dom'
import BottomNavigation from './BottomNavigation.jsx'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'
import useTheme from '../../hooks/useTheme.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useProductivity } from '../../features/productivity/ProductivityContext.jsx'
import { useState } from 'react'

export default function AppLayout() {
  const { theme, toggleTheme } = useTheme()
  const { user, mode: authMode, signOut } = useAuth()
  const { error } = useProductivity()
  const [signOutError, setSignOutError] = useState('')

  async function handleSignOut() {
    setSignOutError('')
    try {
      await signOut()
    } catch (signOutFailure) {
      setSignOutError(`Could not sign out: ${signOutFailure.message}`)
    }
  }

  return (
    <div className="app-shell">
      <Sidebar user={authMode === 'configured' ? user : null} />
      <div className="app-main">
        <Header
          theme={theme}
          onToggleTheme={toggleTheme}
          user={authMode === 'configured' ? user : null}
          onSignOut={handleSignOut}
          isAuthenticated={authMode === 'configured' && Boolean(user)}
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
  )
}
