import { useEffect, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import { navigationItems } from './navigation.js'

const primaryPaths = ['/', '/planner', '/growth', '/assistant']

export default function BottomNavigation() {
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const primary = navigationItems.filter((item) => primaryPaths.includes(item.to))
  const secondary = navigationItems.filter((item) => !primaryPaths.includes(item.to))
  const secondaryActive = secondary.some((item) => item.to === location.pathname)

  useEffect(() => setMoreOpen(false), [location.key])

  useEffect(() => {
    if (!moreOpen) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [moreOpen])

  return (
    <>
      {moreOpen && (
        <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <nav className="more-sheet" aria-label="More pages" onClick={(event) => event.stopPropagation()}>
            {secondary.map(({ label, icon: Icon, to }) => (
              <NavLink className={({ isActive }) => `more-sheet-item${isActive ? ' active' : ''}`} key={to} to={to}>
                <Icon size={18} strokeWidth={1.7} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <nav className="bottom-navigation" aria-label="Mobile navigation">
        {primary.map(({ label, icon: Icon, to }) => (
          <NavLink className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`} end={to === '/'} key={to} to={to}>
            <Icon size={19} strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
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
