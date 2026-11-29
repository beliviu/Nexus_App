import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CircleCheck,
  Compass,
  LayoutDashboard,
  MessageCircle,
  Wallet,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

const activeItems = [
  { label: 'Planner', icon: CalendarDays, to: '/planner' },
  { label: 'Growth', icon: CircleCheck, to: '/growth' },
  { label: 'Assistant', icon: MessageCircle, to: '/assistant' },
  { label: 'Analytics', icon: BarChart3, to: '/analytics' },
]

const upcomingItems = [
  { label: 'Second brain', icon: BookOpen },
  { label: 'Finance', icon: Wallet },
]

export default function Sidebar({ user }) {
  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Alex Morgan'
  const avatar = displayName.slice(0, 1).toUpperCase()

  return (
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="NEXUS home">
        <span className="brand-mark">N</span>
        <span className="brand-name">NEXUS<span>.</span></span>
      </a>

      <div className="workspace-switcher">
        <span className="workspace-avatar">{avatar}</span>
        <span className="workspace-copy">
          <strong>Personal space</strong>
          <small>Private workspace</small>
        </span>
        <span className="switcher-dots" aria-hidden="true">···</span>
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        <span className="nav-section-label">WORKSPACE</span>
        <NavLink to="/" end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <LayoutDashboard size={18} strokeWidth={1.8} />
          <span>Overview</span>
        </NavLink>
        <span className="nav-section-label nav-section-spaced">YOUR SYSTEM</span>
        {activeItems.map(({ label, icon: Icon, to }) => (
          <NavLink
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            key={label}
            to={to}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
        {upcomingItems.map(({ label, icon: Icon }) => (
          <div className="nav-item nav-item-disabled" key={label} aria-disabled="true">
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            <span className="nav-soon">SOON</span>
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <NavLink className="assistant-teaser" to="/assistant">
          <div className="assistant-teaser-icon"><Compass size={17} /></div>
          <div>
            <strong>Your AI companion</strong>
            <p>Plan and reflect with NEXUS</p>
          </div>
          <MessageCircle className="assistant-teaser-chat" size={16} />
        </NavLink>
        <div className="profile-row">
          <span className="profile-avatar">{avatar}</span>
          <span className="profile-copy">
            <strong>{displayName}</strong>
            <small>{user?.email || 'Local demo account'}</small>
          </span>
          <span className="profile-menu" aria-hidden="true">···</span>
        </div>
      </div>
    </aside>
  )
}
