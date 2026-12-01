import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Zap } from 'lucide-react'

// Quick commands above the orb. Arrow keys move, Esc closes and returns
// focus to the orb, and a tap outside closes it.
export default function CompanionMenu({ anchorRef, commands, pageLabel, onAsk, onCapture, onClose }) {
  const menuRef = useRef(null)
  const [position, setPosition] = useState(null)

  useLayoutEffect(() => {
    const box = anchorRef.current?.getBoundingClientRect()
    if (!box) return
    setPosition({ right: Math.max(12, window.innerWidth - box.right), bottom: window.innerHeight - box.top + 10 })
  }, [anchorRef])

  useEffect(() => {
    menuRef.current?.querySelector('[role="menuitem"]')?.focus()
    function handlePointer(event) {
      if (!menuRef.current?.contains(event.target) && !anchorRef.current?.contains(event.target)) onClose()
    }
    document.addEventListener('pointerdown', handlePointer)
    return () => document.removeEventListener('pointerdown', handlePointer)
  }, [anchorRef, onClose])

  function handleKeyDown(event) {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')]
    const index = items.indexOf(document.activeElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      anchorRef.current?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length]?.focus()
    } else if (event.key === 'Tab') {
      onClose()
    }
  }

  return (
    <div
      aria-label="Quick commands"
      className="companion-menu"
      onKeyDown={handleKeyDown}
      ref={menuRef}
      role="menu"
      style={position ? { right: position.right, bottom: position.bottom } : { visibility: 'hidden' }}
    >
      <span className="companion-menu-label">{pageLabel}</span>
      {commands.map((command) => (
        <button key={command.label} onClick={() => onAsk(command.prompt)} role="menuitem" type="button">
          <Sparkles size={15} /> {command.label}
        </button>
      ))}
      <span className="companion-menu-divider" role="separator" />
      <button onClick={onCapture} role="menuitem" type="button">
        <Zap size={15} /> Quick capture
      </button>
      <Link onClick={onClose} role="menuitem" to="/assistant">
        <span className="companion-menu-orb" aria-hidden="true" /> Open NEXUS Core
      </Link>
    </div>
  )
}
