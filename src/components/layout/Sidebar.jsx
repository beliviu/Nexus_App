import { useEffect, useRef, useState } from 'react'
import { Flame, LogOut, Moon, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pin, Sparkle, Sun, UserRound, X } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useSwipe } from './OneScreen.jsx'
import { habitStreak } from '../../features/analytics/metrics.js'
import CoreOrb from '../../features/intelligence/CoreOrb.jsx'
import { useCompanion } from '../../features/intelligence/companion/CompanionProvider.jsx'
import { useProductivity } from '../../features/productivity/ProductivityContext.jsx'
import { isNavActive, navigationItems } from './navigation.js'

const maxPinned = 4

function CoreCard({ collapsed }) {
  const companion = useCompanion()
  const { habit_logs: logs } = useProductivity()
  const streak = habitStreak(logs)
  const state = companion?.core.state ?? 'idle'
  const count = companion?.attentionCount ?? 0
  const status = state === 'attention'
    ? `${count} thing${count === 1 ? '' : 's'} need${count === 1 ? 's' : ''} a look`
    : companion?.core.label ?? 'Ready'

  return (
    <Link className="sidebar-core" to="/assistant" title={collapsed ? `NEXUS Core · ${status}` : undefined}>
      <CoreOrb size={collapsed ? 30 : 34} state={state} />
      <span className="sidebar-core-copy">
        <strong>NEXUS Core</strong>
        <small>{status}</small>
        {streak > 0 && <small className="sidebar-streak"><Flame size={12} /> {streak}-day habit streak</small>}
      </span>
    </Link>
  )
}

function PinnedNotes() {
  const { notes } = useProductivity()
  const pinned = notes
    .filter((note) => note.pinned)
    .sort((left, right) => new Date(right.updated_at) - new Date(left.updated_at))
    .slice(0, maxPinned)
  if (!pinned.length) return null
  return (
    <section className="sidebar-pinned" aria-labelledby="sidebar-pinned-title">
      <h2 id="sidebar-pinned-title">Pinned</h2>
      {pinned.map((note) => (
        <Link className="sidebar-pinned-item" key={note.id} to={`/knowledge?note=${note.id}`}>
          <Pin size={13} />
          <span>{note.title.trim() || 'Untitled'}</span>
        </Link>
      ))}
    </section>
  )
}

// The profile opens a small account menu; the gear in the header stays the
// way into app settings.
function AccountMenu({ user, theme, onTheme, onSignOut, collapsed }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Guest'

  useEffect(() => {
    if (!open) return undefined
    ref.current?.querySelector('[role="menuitem"]')?.focus()
    function handlePointer(event) {
      if (!ref.current?.contains(event.target)) setOpen(false)
    }
    function handleKey(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        ref.current?.querySelector('.profile-row')?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div className="sidebar-bottom" ref={ref}>
      {open && (
        <div className="account-menu" role="menu" aria-label="Account">
          <Link className="account-menu-item" onClick={() => setOpen(false)} role="menuitem" to="/settings#account">
            <UserRound size={16} /> Account
          </Link>
          <button className="account-menu-item" onClick={() => onTheme(theme === 'dark' ? 'light' : 'dark')} role="menuitem" type="button">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
          {user && (
            <button className="account-menu-item is-danger" onClick={() => { setOpen(false); onSignOut() }} role="menuitem" type="button">
              <LogOut size={16} /> Sign out
            </button>
          )}
        </div>
      )}
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${displayName}, account menu`}
        className="profile-row"
        onClick={() => setOpen((current) => !current)}
        title={collapsed ? displayName : undefined}
        type="button"
      >
        <span className="profile-avatar">{displayName.slice(0, 1).toUpperCase()}</span>
        <span className="profile-copy">
          <strong>{displayName}</strong>
          <small>{user?.email || 'Local demo'}</small>
        </span>
        <MoreHorizontal size={16} />
      </button>
    </div>
  )
}

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

// On the home screen the sidebar slides in from the left as a drawer. It
// closes on a tap outside, Escape, a swipe to the left or any navigation
// (the layout closes it when the route changes). Focus moves into it, stays
// there while it is open, and goes back to the button that opened it.
function Drawer({ open, onClose, returnFocusRef, children }) {
  const panel = useRef(null)
  const swipe = useSwipe({ onNext: onClose })

  useEffect(() => {
    if (!open) return undefined
    const node = panel.current
    node?.querySelector('.drawer-close')?.focus()
    function handleKey(event) {
      if (event.key === 'Escape') {
        // The account menu inside closes first.
        if (node?.querySelector('.account-menu')) return
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll(focusable)].filter((element) => element.offsetParent)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (!node.contains(document.activeElement)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      const active = document.activeElement
      if (!active || active === document.body || node?.contains(active)) returnFocusRef?.current?.focus()
    }
  }, [open])

  return (
    <div className={`sidebar-drawer${open ? ' is-open' : ''}`} inert={!open}>
      <div aria-hidden="true" className="sidebar-drawer-scrim" onClick={onClose} />
      <div aria-label="NEXUS menu" aria-modal="true" className="sidebar-drawer-panel" id="nexus-drawer" ref={panel} role="dialog" {...swipe}>
        {children}
      </div>
    </div>
  )
}

export default function Sidebar({ user, collapsed, onToggle, theme, onTheme, onSignOut, drawer = false, open = false, onClose, returnFocusRef }) {
  const { pathname } = useLocation()
  const folded = collapsed && !drawer
  const aside = (
    <aside className={`sidebar${folded ? ' is-collapsed' : ''}${drawer ? ' is-drawer' : ''}`}>
      <div className="sidebar-top">
        <Link className="brand" to="/" aria-label="NEXUS home">
          <Sparkle className="brand-mark" size={22} strokeWidth={1.6} />
          <span className="brand-name">NEXUS</span>
        </Link>
        {drawer ? (
          <button aria-label="Close the menu" className="sidebar-toggle drawer-close" onClick={onClose} title="Close (Esc)" type="button">
            <X size={18} />
          </button>
        ) : (
          <button
            aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'}
            aria-pressed={collapsed}
            className="sidebar-toggle"
            onClick={onToggle}
            title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl+B)`}
            type="button"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        )}
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        {navigationItems.map(({ label, icon: Icon, to }) => (
          <NavLink
            aria-label={folded ? label : undefined}
            className={({ isActive }) => `nav-item${isNavActive(to, pathname, isActive) ? ' active' : ''}`}
            end={to === '/'}
            key={to}
            title={folded ? label : undefined}
            to={to}
          >
            <Icon size={18} strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-middle">
        <CoreCard collapsed={folded} />
        {!folded && <PinnedNotes />}
      </div>

      <AccountMenu collapsed={folded} onSignOut={onSignOut} onTheme={onTheme} theme={theme} user={user} />
    </aside>
  )
  if (!drawer) return aside
  return <Drawer onClose={onClose} open={open} returnFocusRef={returnFocusRef}>{aside}</Drawer>
}
