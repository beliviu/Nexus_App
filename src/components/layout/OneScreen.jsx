import { useId, useRef } from 'react'

// The one-screen frame. A page wrapped in <ScreenPage> fits the window on
// tablets and desktops: the page itself stops scrolling and long lists
// scroll inside their own <ScrollArea>. When the window is too short (a
// phone on its side, large text) the page scrolls normally again, so
// nothing is ever cut off. See src/styles/screen.css.
export function ScreenPage({ className = '', children, ...rest }) {
  return <div className={`screen-page ${className}`.trim()} {...rest}>{children}</div>
}

// One compact row: title (and a short line under it) on the left, actions
// on the right. Replaces the tall module heading on one-screen pages.
export function ScreenHeader({ icon = null, eyebrow, title, subtitle, actions = null, className = '' }) {
  return (
    <header className={`screen-heading ${className}`.trim()}>
      <div className="screen-heading-copy">
        {eyebrow && <span className="screen-eyebrow">{icon}{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="screen-heading-actions">{actions}</div>}
    </header>
  )
}

// A list or panel that scrolls on its own and never drags the page along.
// Focusable so keyboard users can scroll it too.
export function ScrollArea({ as: Tag = 'div', className = '', label, children, ...rest }) {
  return (
    <Tag aria-label={label} className={`screen-scroll ${className}`.trim()} role={label ? 'region' : undefined} tabIndex={label ? 0 : undefined} {...rest}>
      {children}
    </Tag>
  )
}

// Segmented tabs for switching between panels. Arrow keys, Home and End
// move between tabs (WAI-ARIA tabs pattern, automatic activation).
export function ScreenTabs({ label, tabs, value, onChange, idBase, className = '', orientation = 'horizontal' }) {
  function handleKeyDown(event) {
    const index = tabs.findIndex((tab) => tab.id === value)
    const keys = orientation === 'vertical'
      ? { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: tabs.length - 1 }
      : { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }
    if (!(event.key in keys)) return
    event.preventDefault()
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length]
    onChange(next.id)
    document.getElementById(`${idBase}-tab-${next.id}`)?.focus()
  }

  return (
    <div aria-label={label} aria-orientation={orientation} className={`screen-tabs ${className}`.trim()} onKeyDown={handleKeyDown} role="tablist">
      {tabs.map((tab) => {
        const selected = tab.id === value
        return (
          <button
            aria-controls={`${idBase}-panel-${tab.id}`}
            aria-selected={selected}
            className="screen-tab"
            id={`${idBase}-tab-${tab.id}`}
            key={tab.id}
            onClick={() => onChange(tab.id)}
            role="tab"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && <small>{tab.count}</small>}
          </button>
        )
      })}
    </div>
  )
}

// The panel a tab shows. Inactive panels stay mounted (so a half-typed
// field or scroll position survives a switch) but are hidden.
export function ScreenPanel({ idBase, id, value, className = '', children, ...rest }) {
  const active = id === value
  return (
    <div
      aria-labelledby={`${idBase}-tab-${id}`}
      className={`screen-panel ${className}`.trim()}
      hidden={!active}
      id={`${idBase}-panel-${id}`}
      role="tabpanel"
      tabIndex={0}
      {...rest}
    >
      {children}
    </div>
  )
}

// A stable id prefix for a tab group.
export function useTabsId(name) {
  return `${name}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
}

// Horizontal swipe on touch screens: returns handlers for the element that
// should react. A mostly sideways flick of 50px or more counts; vertical
// scrolling inside the element is left alone.
export function useSwipe({ onPrev, onNext }) {
  const start = useRef(null)
  return {
    onPointerDown(event) {
      if (event.pointerType === 'mouse') return
      start.current = { x: event.clientX, y: event.clientY }
    },
    onPointerUp(event) {
      if (!start.current) return
      const dx = event.clientX - start.current.x
      const dy = event.clientY - start.current.y
      start.current = null
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx < 0) onNext?.()
      else onPrev?.()
    },
    onPointerCancel() {
      start.current = null
    },
  }
}
