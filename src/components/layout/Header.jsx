import { useEffect, useState } from 'react'
import { LogOut, Moon, Search, Sun } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import NotificationMenu from '../../features/notifications/NotificationMenu.jsx'
import SearchDialog from '../../features/search/SearchDialog.jsx'

const pageNames = {
  '/planner': 'Planner',
  '/growth': 'Growth',
  '/assistant': 'Assistant',
  '/analytics': 'Analytics',
}

export default function Header({ theme, onToggleTheme, user, onSignOut, isAuthenticated }) {
  const location = useLocation()
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching(true)
      }
    }
    document.addEventListener('keydown', handleShortcut)
    return () => document.removeEventListener('keydown', handleShortcut)
  }, [])

  const pageName = pageNames[location.pathname] ?? 'Overview'
  const formattedDate = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date())

  return (
    <header className="topbar">
      <div className="mobile-brand">
        <span className="brand-mark">N</span>
        <span className="brand-name">NEXUS<span>.</span></span>
      </div>
      <div className="breadcrumb">
        <span>Workspace</span>
        <span className="breadcrumb-divider">/</span>
        <strong>{pageName}</strong>
      </div>
      <div className="topbar-actions">
        <span className="topbar-date">{formattedDate}</span>
        <button className="icon-button search-button" type="button" aria-label="Search" title="Search (Ctrl+K)" onClick={() => setSearching(true)}>
          <Search size={18} />
        </button>
        <button
          className="icon-button theme-button"
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
        <NotificationMenu />
        <button
          className="topbar-profile"
          type="button"
          aria-label={isAuthenticated ? 'Sign out' : 'Local demo account'}
          onClick={onSignOut}
          disabled={!isAuthenticated}
          title={user?.email || 'Local demo account'}
        >
          <span className="profile-avatar">{(user?.user_metadata?.display_name || user?.email || 'A').slice(0, 1).toUpperCase()}</span>
          {isAuthenticated ? <LogOut size={14} /> : null}
        </button>
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </header>
  )
}
