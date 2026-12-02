import { useEffect, useId, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

// A small "more" menu. items: [{ label, icon: Icon, onSelect, danger? }]
export default function ActionMenu({ label, items, className = '' }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return undefined
    rootRef.current?.querySelector('[role="menuitem"]')?.focus()
    function handlePointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKey(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        rootRef.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  function moveFocus(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const options = [...rootRef.current.querySelectorAll('[role="menuitem"]')]
    const index = options.indexOf(document.activeElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    options[(index + step + options.length) % options.length]?.focus()
  }

  return (
    <div className={`study-menu ${className}`.trim()} ref={rootRef}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className="study-menu-trigger"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div className="study-menu-list" id={menuId} onKeyDown={moveFocus} role="menu">
          {items.map(({ label: itemLabel, icon: Icon, onSelect, danger }) => (
            <button
              className={`study-menu-item${danger ? ' is-danger' : ''}`}
              key={itemLabel}
              onClick={() => {
                setOpen(false)
                onSelect()
              }}
              role="menuitem"
              type="button"
            >
              {Icon && <Icon size={16} aria-hidden="true" />}
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
