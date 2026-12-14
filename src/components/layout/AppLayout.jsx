import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import BottomNavigation from './BottomNavigation.jsx'
import CoreMenuButton from './CoreMenuButton.jsx'
import Header from './Header.jsx'
import OfflinePill from './OfflinePill.jsx'
import Sidebar from './Sidebar.jsx'
import useTheme from '../../hooks/useTheme.js'
import useStatusBarColor from '../../hooks/useStatusBarColor.js'
import useWallpaper from '../../hooks/useWallpaper.js'
import WorldBackdrop from '../world/WorldBackdrop.jsx'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useProductivity } from '../../features/productivity/ProductivityContext.jsx'
import { CaptureProvider } from '../../features/capture/CaptureContext.jsx'
import CompanionProvider from '../../features/intelligence/companion/CompanionProvider.jsx'
import { syncSharedModules } from '../../features/intelligence/coreModules.js'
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
  const location = useLocation()
  // Home is a full-screen home screen: no sidebar or dock, only a drawer.
  const isHome = location.pathname === '/'
  const [drawerOpen, setDrawerOpen] = useState(false)
  const coreButton = useRef(null)
  const homeRef = useRef(isHome)
  homeRef.current = isHome

  useEffect(() => setDrawerOpen(false), [location.key])

  // The Telegram bot answers from the modules shared on this device.
  useEffect(() => {
    if (accountUser) syncSharedModules(accountUser).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountUser?.id])

  // Picking a world from a world picker means "show me that scenery", so it
  // also removes the owner's picture (the pickers say so while one is set).
  // The light/dark theme switches keep the picture.
  function chooseWorld(next) {
    if (wallpaper.hasWallpaper && !wallpaper.busy) wallpaper.clearAll()
    setWorld(next)
  }

  useEffect(() => {
    const root = document.documentElement
    if (wallpaper.url) root.dataset.wallpaper = 'on'
    else delete root.dataset.wallpaper
  }, [wallpaper.url])

  // Declared after the wallpaper flag above, which the backdrop styles depend on.
  useStatusBarColor(wallpaper.url, world, effectiveTheme, location.pathname)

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
      if (homeRef.current) setDrawerOpen((current) => !current)
      else setCollapsed((current) => !current)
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
          <WorldBackdrop
            home={isHome}
            kind={wallpaper.kind}
            live={wallpaper.isLive && !wallpaper.liveFailed}
            onLiveFail={wallpaper.reportLiveFailure}
            picture={wallpaper.url}
            world={world}
          />
          <div className={`app-shell${collapsed && !isHome ? ' sidebar-is-collapsed' : ''}${isHome ? ' is-home' : ''}`}>
            {isHome && <CoreMenuButton onOpen={() => setDrawerOpen(true)} open={drawerOpen} ref={coreButton} />}
            <Sidebar
              collapsed={collapsed}
              drawer={isHome}
              onClose={() => setDrawerOpen(false)}
              open={drawerOpen}
              returnFocusRef={coreButton}
              onSignOut={handleSignOut}
              onTheme={(next) => { setTheme(next); setWorld('classic') }}
              onToggle={() => setCollapsed((current) => !current)}
              theme={effectiveTheme}
              user={accountUser}
            />
            <div className="app-main">
              <Header home={isHome} onWorld={chooseWorld} wallpaper={wallpaper} world={world} />
              {(error || signOutError) && (
                <div className="app-error-banner" role="alert">{signOutError || error}</div>
              )}
              <main className="page-content">
                <Outlet context={{ theme, setTheme, effectiveTheme, world, setWorld, chooseWorld, wallpaper, onSignOut: handleSignOut }} />
              </main>
            </div>
            {!isHome && <BottomNavigation />}
            {isHome && <OfflinePill floating />}
          </div>
        </CompanionProvider>
      </CaptureProvider>
    </FocusProvider>
  )
}
