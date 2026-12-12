import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNavigation from './BottomNavigation.jsx'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'
import useTheme from '../../hooks/useTheme.js'
import useWallpaper from '../../hooks/useWallpaper.js'
import WorldBackdrop from '../world/WorldBackdrop.jsx'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useProductivity } from '../../features/productivity/ProductivityContext.jsx'
import { CaptureProvider } from '../../features/capture/CaptureContext.jsx'
import CompanionProvider from '../../features/intelligence/companion/CompanionProvider.jsx'
import { FocusProvider } from '../../features/focus/FocusContext.jsx'
import { disableReminders } from '../../services/push/push.js'

const sidebarKey = 'nexus-sidebar-collapsed'

function readCollapsed() {
  try {
    return window.localStorage.getItem(sidebarKey) === 'true'
  } catch {
    return false
  }
}

export default function AppLayout() {
  const { theme, setTheme, effectiveTheme, world, setWorld } = useTheme()
  const { user, mode: authMode, signOut } = useAuth()
  const { error } = useProductivity()
  const [signOutError, setSignOutError] = useState('')
  const accountUser = authMode === 'configured' ? user : null
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const wallpaper = useWallpaper()

  // Picking a world from a world picker means "show me that scenery", so it
  // also removes the owner's picture (the pickers say so while one is set).
  // The light/dark theme switches keep the picture.
  function chooseWorld(next) {
    if (wallpaper.hasWallpaper && !wallpaper.busy) wallpaper.clearWallpaper()
    setWorld(next)
  }

  useEffect(() => {
    const root = document.documentElement
    if (wallpaper.url) root.dataset.wallpaper = 'on'
    else delete root.dataset.wallpaper
  }, [wallpaper.url])

  useEffect(() => {
    try {
      window.localStorage.setItem(sidebarKey, String(collapsed))
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  }, [collapsed])

  // Ctrl+B (Cmd+B) folds the sidebar, except while typing.
  useEffect(() => {
    function handleShortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'b') return
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      setCollapsed((current) => !current)
    }
    document.addEventListener('keydown', handleShortcut)
    return () => document.removeEventListener('keydown', handleShortcut)
  }, [])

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
    <FocusProvider>
      <CaptureProvider>
        <CompanionProvider>
          <WorldBackdrop picture={wallpaper.url} world={world} />
          <div className={`app-shell${collapsed ? ' sidebar-is-collapsed' : ''}`}>
            <Sidebar
              collapsed={collapsed}
              onSignOut={handleSignOut}
              onTheme={(next) => { setTheme(next); setWorld('classic') }}
              onToggle={() => setCollapsed((current) => !current)}
              theme={effectiveTheme}
              user={accountUser}
            />
            <div className="app-main">
              <Header onWorld={chooseWorld} wallpaper={wallpaper} world={world} />
              {(error || signOutError) && (
                <div className="app-error-banner" role="alert">{signOutError || error}</div>
              )}
              <main className="page-content">
                <Outlet context={{ theme, setTheme, effectiveTheme, world, setWorld, chooseWorld, wallpaper, onSignOut: handleSignOut }} />
              </main>
            </div>
            <BottomNavigation />
          </div>
        </CompanionProvider>
      </CaptureProvider>
    </FocusProvider>
  )
}
