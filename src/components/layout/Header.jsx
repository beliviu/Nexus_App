import { Bell, LogOut, Moon, Search, Sun } from 'lucide-react'
import { useLocation } from 'react-router-dom'

export default function Header({ theme, onToggleTheme, user, onSignOut, isAuthenticated }) {
  const location = useLocation()
  const pageName = location.pathname === '/planner'
    ? 'Planner'
    : location.pathname === '/growth'
      ? 'Growth'
      : location.pathname === '/assistant'
        ? 'Assistant'
      : 'Overview'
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
        <button className="icon-button search-button" type="button" aria-label="Search (coming soon)" disabled>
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
        <button className="icon-button notification-button" type="button" aria-label="Notifications (coming soon)" disabled>
          <Bell size={18} />
          <span className="notification-dot" />
        </button>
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
    </header>
  )
}
