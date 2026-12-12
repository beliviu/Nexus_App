import { useId } from 'react'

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
export function ScreenTabs({ label, tabs, value, onChange, idBase, className = '' }) {
  function handleKeyDown(event) {
    const index = tabs.findIndex((tab) => tab.id === value)
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }
    if (!(event.key in keys)) return
    event.preventDefault()
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length]
    onChange(next.id)
    document.getElementById(`${idBase}-tab-${next.id}`)?.focus()
  }

  return (
    <div aria-label={label} className={`screen-tabs ${className}`.trim()} onKeyDown={handleKeyDown} role="tablist">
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
export function ScreenPanel({ idBase, id, value, className = '', children }) {
  const active = id === value
  return (
    <div
      aria-labelledby={`${idBase}-tab-${id}`}
      className={`screen-panel ${className}`.trim()}
      hidden={!active}
      id={`${idBase}-panel-${id}`}
      role="tabpanel"
      tabIndex={0}
    >
      {children}
    </div>
  )
}

// A stable id prefix for a tab group.
export function useTabsId(name) {
  return `${name}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
}
