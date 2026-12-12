import { useEffect, useState } from 'react'
import { Maximize, Minimize, Search, Settings, Sparkle } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import FocusButton from '../../features/focus/FocusButton.jsx'
import NotificationMenu from '../../features/notifications/NotificationMenu.jsx'
import SearchDialog from '../../features/search/SearchDialog.jsx'
import WorldMenu from '../world/WorldMenu.jsx'
import useFullscreen from '../../hooks/useFullscreen.js'
import { getPageName } from './navigation.js'
import OfflinePill from './OfflinePill.jsx'

// On the home screen only the actions show, faint, like status icons.
export default function Header({ world, onWorld, wallpaper, home = false }) {
  const location = useLocation()
  const [searching, setSearching] = useState(false)
  const fullscreen = useFullscreen()
  const fullscreenLabel = fullscreen.active ? 'Exit full screen' : 'Full screen'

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
    <header className={`topbar${home ? ' is-home' : ''}`}>
      <Link className="mobile-brand" to="/" aria-label="NEXUS home">
        <Sparkle size={19} strokeWidth={1.6} />
        <span>NEXUS</span>
      </Link>
      <div className="breadcrumb">
        <span>Workspace</span>
        <span aria-hidden="true">/</span>
        <strong>{getPageName(location.pathname)}</strong>
      </div>
      {!home && <OfflinePill />}
      <div className="topbar-actions">
        <button className="search-trigger" type="button" onClick={() => setSearching(true)} aria-label="Search">
          <Search size={15} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        {fullscreen.supported && (
          <button aria-label={fullscreenLabel} className="icon-button fullscreen-toggle" data-fullscreen-toggle onClick={fullscreen.toggle} title={fullscreenLabel} type="button">
            {fullscreen.active ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        )}
        <FocusButton />
        {onWorld && <WorldMenu onWorld={onWorld} wallpaper={wallpaper} world={world} />}
        <NotificationMenu />
        <NavLink className="icon-button" to="/settings" aria-label="Settings" title="Settings">
          <Settings size={18} />
        </NavLink>
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </header>
  )
}
