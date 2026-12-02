import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Ellipsis, FoldHorizontal, Info, Network, Search, UnfoldHorizontal, X } from 'lucide-react'

function SearchBox({ query, onQuery, matchCount, matchIndex, onStep }) {
  const searching = query.trim().length > 0
  return (
    <div className="tree-search" role="search">
      <Search aria-hidden="true" size={16} />
      <input
        aria-label="Search concepts"
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onStep(event.shiftKey ? -1 : 1)
          }
          if (event.key === 'Escape' && query) {
            event.stopPropagation()
            onQuery('')
          }
        }}
        placeholder="Search concepts"
        type="search"
        value={query}
      />
      {searching && (
        <>
          <span aria-live="polite" className="tree-search-count">
            {!matchCount ? 'None' : matchIndex < 0 ? `${matchCount} found` : `${matchIndex + 1}/${matchCount}`}
          </span>
          <button aria-label="Previous match" className="tree-tool is-small" disabled={!matchCount} onClick={() => onStep(-1)} type="button">
            <ChevronUp aria-hidden="true" size={15} />
          </button>
          <button aria-label="Next match" className="tree-tool is-small" disabled={!matchCount} onClick={() => onStep(1)} type="button">
            <ChevronDown aria-hidden="true" size={15} />
          </button>
          <button aria-label="Clear search" className="tree-tool is-small" onClick={() => onQuery('')} type="button">
            <X aria-hidden="true" size={15} />
          </button>
        </>
      )}
    </div>
  )
}

function viewActions({ hasBranches, legendOpen, onExpandAll, onCollapseAll, onArrange, onLegend }) {
  return [
    { label: 'Expand all', Icon: UnfoldHorizontal, onClick: onExpandAll, disabled: !hasBranches },
    { label: 'Collapse all', Icon: FoldHorizontal, onClick: onCollapseAll, disabled: !hasBranches },
    { label: 'Auto-arrange', Icon: Network, onClick: onArrange },
    { label: 'Legend', Icon: Info, onClick: onLegend, pressed: legendOpen },
  ]
}

function MoreMenu({ actions }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function handleOutside(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKey(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div className="tree-more" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-label="More tree actions"
        className="tree-tool"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <Ellipsis aria-hidden="true" size={18} />
      </button>
      {open && (
        <div className="tree-more-panel">
          {actions.map(({ label, Icon, onClick, disabled }) => (
            <button
              className="tree-more-item"
              disabled={disabled}
              key={label}
              onClick={() => {
                setOpen(false)
                onClick()
              }}
              type="button"
            >
              <Icon aria-hidden="true" size={17} />{label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function TreeToolbar({ isPhone, search, ...view }) {
  const actions = viewActions(view)
  return (
    <div aria-label="Tree tools" className="tree-toolbar" role="group">
      <SearchBox {...search} />
      {isPhone ? (
        <MoreMenu actions={actions} />
      ) : (
        <div className="tree-toolbar-actions">
          {actions.map(({ label, Icon, onClick, disabled, pressed }) => (
            <button
              aria-label={label}
              aria-pressed={pressed}
              className="tree-tool"
              data-tip={label}
              disabled={disabled}
              key={label}
              onClick={onClick}
              type="button"
            >
              <Icon aria-hidden="true" size={17} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
