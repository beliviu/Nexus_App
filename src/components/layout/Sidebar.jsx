import { Settings, Sparkle } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { navigationItems } from './navigation.js'

export default function Sidebar({ user }) {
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
        <Link className="profile-row" to="/settings" aria-label={`${displayName}, open settings`}>
          <span className="profile-avatar">{avatar}</span>
          <span className="profile-copy">
            <strong>{displayName}</strong>
            <small>{user?.email || 'Local demo'}</small>
          </span>
          <Settings size={15} />
        </Link>
      </div>
    </aside>
  )
}
