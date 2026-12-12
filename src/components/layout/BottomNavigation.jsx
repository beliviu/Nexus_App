import { useEffect, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import CoreOrb from '../../features/intelligence/CoreOrb.jsx'
import { useCompanion } from '../../features/intelligence/companion/CompanionProvider.jsx'
import useLongPress from '../../features/intelligence/companion/useLongPress.js'
import { isNavActive, navigationItems } from './navigation.js'

const leftPaths = ['/', '/planner']
const rightPaths = ['/finance']
const docked = [...leftPaths, ...rightPaths]

function NavItem({ item: { label, icon: Icon, to } }) {
  const { pathname } = useLocation()
  return (
    <NavLink className={({ isActive }) => `bottom-nav-item${isNavActive(to, pathname, isActive) ? ' active' : ''}`} end={to === '/'} to={to}>
      <Icon size={19} strokeWidth={1.7} />
      <span>{label}</span>
    </NavLink>
  )
}

// On NEXUS Core itself the orb puts the cursor in the page's own message
// box instead of opening a second chat over it.
function focusCoreMessageBox() {
  const box = [document.getElementById('core-ask'), document.getElementById('assistant-message')]
    .find((element) => element?.offsetParent)
  box?.focus()
}

// The Core Dock: a floating bar on phones with the NEXUS Core orb in the
// middle. Tap the orb to ask or capture; hold it to start talking.
export default function BottomNavigation() {
  const location = useLocation()
  const companion = useCompanion()
  const [moreOpen, setMoreOpen] = useState(false)
  const left = navigationItems.filter((item) => leftPaths.includes(item.to))
  const right = navigationItems.filter((item) => rightPaths.includes(item.to))
  const secondary = navigationItems.filter((item) => !docked.includes(item.to))
  const secondaryActive = secondary.some((item) => item.to !== '/assistant' && (item.to === location.pathname || location.pathname.startsWith(`${item.to}/`)))
  const onCore = companion?.onCorePage

  const press = useLongPress({
    onTap: () => (onCore ? focusCoreMessageBox() : companion?.open()),
    onHold: () => (onCore ? focusCoreMessageBox() : companion?.openListening()),
  })

  useEffect(() => setMoreOpen(false), [location.key])

  useEffect(() => {
    if (!moreOpen) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [moreOpen])

  const state = companion?.core.state ?? 'idle'

  return (
    <>
      {moreOpen && (
        <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <nav className="more-sheet" aria-label="More pages" onClick={(event) => event.stopPropagation()}>
            {secondary.map(({ label, icon: Icon, to }) => (
              <NavLink className={({ isActive }) => `more-sheet-item${isActive ? ' active' : ''}`} key={to} to={to}>
                <Icon size={18} strokeWidth={1.7} />
                <span>{to === '/assistant' ? 'NEXUS Core' : label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <nav className="bottom-navigation" aria-label="Mobile navigation">
        {left.map((item) => <NavItem item={item} key={item.to} />)}
        <button
          {...press}
          aria-label={onCore
            ? 'NEXUS Core: write a message'
            : `NEXUS Core: ${companion?.core.label ?? 'Ready'}. Tap to ask or capture, hold to speak.`}
          className={`bottom-nav-core is-${state}${onCore ? ' active' : ''}`}
          type="button"
        >
          <span className="bottom-nav-core-orb">
            <CoreOrb size={40} state={state} />
          </span>
          <span>Core</span>
        </button>
        {right.map((item) => <NavItem item={item} key={item.to} />)}
        <button
          aria-expanded={moreOpen}
          className={`bottom-nav-item${secondaryActive || moreOpen ? ' active' : ''}`}
          onClick={() => setMoreOpen((open) => !open)}
          type="button"
        >
          <MoreHorizontal size={19} strokeWidth={1.7} />
          <span>More</span>
        </button>
      </nav>
    </>
  )
}
