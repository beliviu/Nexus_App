import { useEffect, useState } from 'react'
import { LogOut, Moon, Search, Sparkle, Sun } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import NotificationMenu from '../../features/notifications/NotificationMenu.jsx'
import SearchDialog from '../../features/search/SearchDialog.jsx'
import { getPageName } from './navigation.js'

export default function Header({ theme, onToggleTheme, onSignOut, isAuthenticated }) {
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

  return (
    <header className="topbar">
      <Link className="mobile-brand" to="/" aria-label="NEXUS home">
        <Sparkle size={19} strokeWidth={1.6} />
        <span>NEXUS</span>
      </Link>
      <div className="breadcrumb">
        <span>Workspace</span>
        <span aria-hidden="true">/</span>
        <strong>{getPageName(location.pathname)}</strong>
      </div>
      <div className="topbar-actions">
        <button className="search-trigger" type="button" onClick={() => setSearching(true)} aria-label="Search">
          <Search size={15} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        <NotificationMenu />
        <button
          className="icon-button mobile-only"
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
        {isAuthenticated && (
          <button className="icon-button mobile-only" type="button" onClick={onSignOut} aria-label="Sign out">
            <LogOut size={16} />
          </button>
        )}
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </header>
  )
}
