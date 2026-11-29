import { LogOut, Moon, Sparkle, Sun } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { navigationItems } from './navigation.js'

export default function Sidebar({ user, theme, onSetTheme, onSignOut }) {
  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Guest'
  const avatar = displayName.slice(0, 1).toUpperCase()

  return (
    <aside className="sidebar">
      <Link className="brand" to="/" aria-label="NEXUS home">
        <Sparkle className="brand-mark" size={22} strokeWidth={1.6} />
        <span className="brand-name">NEXUS</span>
      </Link>

      <nav className="side-nav" aria-label="Main navigation">
        {navigationItems.map(({ label, icon: Icon, to }) => (
          <NavLink
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            end={to === '/'}
            key={to}
            to={to}
          >
            <Icon size={18} strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="theme-switch" role="group" aria-label="Color theme">
          <button aria-pressed={theme === 'light'} onClick={() => onSetTheme('light')} type="button" aria-label="Light theme">
            <Sun size={15} />
          </button>
          <button aria-pressed={theme === 'dark'} onClick={() => onSetTheme('dark')} type="button" aria-label="Dark theme">
            <Moon size={15} />
          </button>
        </div>
        <div className="profile-row">
          <span className="profile-avatar">{avatar}</span>
          <span className="profile-copy">
            <strong>{displayName}</strong>
            <small>{user?.email || 'Local demo'}</small>
          </span>
          {user && (
            <button className="sidebar-icon-button" onClick={onSignOut} type="button" aria-label="Sign out" title="Sign out">
              <LogOut size={15} />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
