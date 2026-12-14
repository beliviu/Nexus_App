import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Link2, Maximize2, Plus, RotateCcw, Search, X } from 'lucide-react'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { hasWebGL } from '../../study/library/LibraryStates.jsx'
import { useReducedMotion } from '../../study/library/libraryTheme.js'
import { boardKinds, kindOf } from '../noteKinds.js'
import { buildGalaxy, neighbours, searchStars } from './galaxyModel.js'
import useStudyGalaxy from './useStudyGalaxy.js'

// The second brain as a galaxy: every note, Study concept, task, habit and
// goal is a star, gathered by kind around the NEXUS core, with lines where
// things are linked. Drag to turn, pinch to zoom, tap a group to fly there,
// tap a star to read it.

const loadCanvas = () => import('./GalaxyCanvas.jsx')

const typeLabels = { task: 'Task', habit: 'Habit', goal: 'Goal', concept: 'Concept' }
const openLabels = { note: 'Open note', task: 'Open in Planner', habit: 'Open in Growth', goal: 'Open in Growth', concept: 'Open in Knowledge Tree' }
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const dayFormat = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })

function typeLabel(star) {
  if (star.type === 'note') return boardKinds[kindOf({ kind: star.meta?.kind })].label
  return typeLabels[star.type] ?? 'Item'
}

function ago(value) {
  if (!value) return null
  const minutes = Math.round((new Date(value) - Date.now()) / 60_000)
  if (!Number.isFinite(minutes)) return null
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute')
  if (Math.abs(minutes) < 1440) return relative.format(Math.round(minutes / 60), 'hour')
  return relative.format(Math.round(minutes / 1440), 'day')
}

function day(value) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? dayFormat.format(date) : null
}

const words = (value) => String(value ?? '').replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase())

// One short line under the title, from the facts the model kept.
function details(star) {
  const meta = star.meta ?? {}
  if (star.type === 'note') {
    return [
      meta.pinned && 'Pinned',
      star.mark === 'urgent' && 'Urgent',
      star.mark === 'ruled-out' && 'Ruled out',
      ago(meta.updatedAt) && `Edited ${ago(meta.updatedAt)}`,
    ].filter(Boolean).join(' · ')
  }
  if (star.type === 'task') {
    const when = meta.completed ? 'Done' : day(meta.dueAt) ? `Due ${day(meta.dueAt)}` : 'No due date'
    return [when, meta.priority && `${words(meta.priority)} priority`].filter(Boolean).join(' · ')
  }
  if (star.type === 'goal') {
    return [`${Math.round(Number(meta.progress) || 0)}% done`, day(meta.targetDate) && `by ${day(meta.targetDate)}`].filter(Boolean).join(' · ')
  }
  if (star.type === 'concept') return [meta.courseTitle, meta.status && words(meta.status)].filter(Boolean).join(' · ')
  return 'Habit'
}

// A failed chunk (a dropped connection) or a crash inside the 3D scene
// shows the list instead of a blank page.
class SceneGuard extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.warn('The galaxy could not be drawn:', error?.message)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Labels({ anchors, elements }) {
  const register = (id) => (element) => {
    if (element) elements.set(id, element)
    else elements.delete(id)
  }
  return (
    <div aria-hidden="true" className="galaxy-labels">
      {anchors.map((anchor) => (
        <span className={`galaxy-label ${anchor.className}`} key={anchor.id} ref={register(anchor.id)}>
          {anchor.content}
        </span>
      ))}
    </div>
  )
}

function labelAnchors(galaxy, { focusId, selectedKey, hoveredKey, matchKeys, neighbourKeys }) {
  // The core is named only in the overview; from inside a group it would float in empty sky.
  const anchors = focusId || selectedKey ? [] : [{ id: 'core', position: [0, -11, 0], className: 'is-core', content: 'NEXUS' }]
  galaxy.clusters.forEach((cluster) => {
    anchors.push({
      id: `cluster:${cluster.id}`,
      position: [cluster.center[0], cluster.center[1] + cluster.radius * 0.9 + 1.2, cluster.center[2]],
      className: `is-cluster${cluster.id === focusId ? ' is-active' : ''}`,
      content: (
        <>
          <i style={{ background: cluster.color }} />
          <span>{cluster.label}</span>
          <small>{cluster.count}</small>
        </>
      ),
    })
  })
  // Star names only where they help: the group in view, the chosen star and
  // what it links to, search matches, and the star under the pointer.
  const named = new Set()
  if (focusId && !matchKeys) {
    galaxy.stars.filter((star) => star.cluster === focusId).sort((a, b) => b.size - a.size).slice(0, 24).forEach((star) => named.add(star.key))
  }
  if (matchKeys) [...matchKeys].slice(0, 12).forEach((key) => named.add(key))
  if (selectedKey) {
    named.add(selectedKey)
    neighbourKeys.forEach((key) => named.add(key))
  }
  if (hoveredKey) named.add(hoveredKey)
  galaxy.stars.forEach((star) => {
    if (!named.has(star.key)) return
    const chosen = star.key === selectedKey || star.key === hoveredKey
    anchors.push({
      priority: star.key === selectedKey ? 2 : star.key === hoveredKey ? 1 : 0,
      id: `star:${star.key}`,
      position: [star.position[0], star.position[1] + 0.25 + star.size * 0.2, star.position[2]],
      className: `is-star${chosen ? ' is-selected' : ''}`,
      content: <span>{star.title}</span>,
    })
  })
  return anchors
}

function StarCard({ star, galaxy, linked, onSelect, onClose, onOpen, cardRef }) {
  const cluster = galaxy.clusters.find((item) => item.id === star.cluster)
  const preview = star.meta?.preview
  return (
    <section aria-label={`${typeLabel(star)}: ${star.title}`} className="galaxy-card" ref={cardRef}>
      <header className="galaxy-card-head">
        <span className="galaxy-card-type">
          <i style={{ background: star.color }} />
          {typeLabel(star)}{cluster && cluster.kind === 'course' ? ` · ${cluster.label}` : ''}
        </span>
        <button aria-label="Close" className="galaxy-icon" onClick={onClose} type="button"><X size={16} /></button>
      </header>
      <h3>{star.title}</h3>
      {details(star) && <p className="galaxy-card-meta">{details(star)}</p>}
      {preview && <p className="galaxy-card-preview">{preview}</p>}
      {linked.length > 0 && (
        <div className="galaxy-card-links">
          <span><Link2 size={13} /> Linked</span>
          <div>
            {linked.slice(0, 8).map((other) => (
              <button key={other.key} onClick={() => onSelect(other.key)} type="button">
                <i style={{ background: other.color }} />{other.title}
              </button>
            ))}
          </div>
        </div>
      )}
      <button className="galaxy-open" onClick={() => onOpen(star)} type="button">
        {openLabels[star.type] ?? 'Open'} <ArrowUpRight size={15} />
      </button>
    </section>
  )
}

// Without 3D (no WebGL, a lost context, a failed download) the same galaxy
// is a plain list, grouped the same way.
function GalaxyList({ galaxy, onOpen, message, onRetry }) {
  const byCluster = useMemo(() => {
    const groups = new Map(galaxy.clusters.map((cluster) => [cluster.id, []]))
    galaxy.stars.forEach((star) => groups.get(star.cluster)?.push(star))
    return groups
  }, [galaxy])
  return (
    <div className="galaxy-fallback screen-scroll">
      <p className="galaxy-fallback-note">
        {message}
        {onRetry && <button className="galaxy-chip" onClick={onRetry} type="button"><RotateCcw size={14} /> Try again</button>}
      </p>
      {galaxy.clusters.map((cluster) => (
        <section key={cluster.id}>
          <h3><i style={{ background: cluster.color }} />{cluster.label} <small>{cluster.count}</small></h3>
          <ul>
            {byCluster.get(cluster.id).map((star) => (
              <li key={star.key}>
                <button className={star.dim ? 'is-dim' : ''} onClick={() => onOpen(star)} type="button">
                  {star.title}<small>{details(star)}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function GalaxyView({ notes, tasks, habits, goals, onNewNote }) {
  const navigate = useNavigate()
  const study = useStudyGalaxy()
  const reducedMotion = useReducedMotion()
  const phone = useMediaQuery('(max-width: 860px)')
  const webgl = useMemo(hasWebGL, [])
  const [attempt, setAttempt] = useState(0)
  const GalaxyCanvas = useMemo(() => lazy(loadCanvas), [attempt])
  const [lost, setLost] = useState(false)

  const [focusId, setFocusId] = useState(null)
  const [selectedKey, setSelectedKey] = useState(null)
  const [hoveredKey, setHoveredKey] = useState(null)
  const [query, setQuery] = useState('')
  const [token, setToken] = useState(0)
  const [hint, setHint] = useState(true)
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 })
  const cardRef = useRef(null)
  const searchRef = useRef(null)
  const elements = useRef(new Map()).current

  const galaxy = useMemo(() => buildGalaxy({
    notes,
    tasks,
    habits,
    goals,
    courses: study.courses,
    concepts: study.concepts,
    conceptLinks: study.conceptLinks,
  }), [goals, habits, notes, study, tasks])
  const byKey = useMemo(() => new Map(galaxy.stars.map((star) => [star.key, star])), [galaxy])

  const selected = selectedKey ? byKey.get(selectedKey) ?? null : null
  const focusCluster = focusId ? galaxy.clusters.find((cluster) => cluster.id === focusId) ?? null : null

  // Something deleted elsewhere leaves nothing behind to point at.
  useEffect(() => {
    if (selectedKey && !byKey.has(selectedKey)) setSelectedKey(null)
    if (focusId && !focusCluster) setFocusId(null)
  }, [byKey, focusCluster, focusId, selectedKey])

  // Escape closes the card, as it closes menus elsewhere in the app.
  useEffect(() => {
    if (!selectedKey) return undefined
    const close = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelectedKey(null)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [selectedKey])

  useEffect(() => {
    const timer = window.setTimeout(() => setHint(false), 9000)
    return () => window.clearTimeout(timer)
  }, [])

  // The card covers part of the sky; the camera centres on what is left.
  useEffect(() => {
    const element = cardRef.current
    if (!element) {
      setCardSize({ width: 0, height: 0 })
      return undefined
    }
    const observer = new ResizeObserver(([entry]) => {
      setCardSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [selected])
  const insets = useMemo(() => (selected
    ? phone ? { bottom: cardSize.height + 24, right: 0 } : { bottom: 0, right: cardSize.width + 28 }
    : { bottom: 56, right: 0 }), [cardSize, phone, selected])

  const matches = useMemo(() => (query.trim() ? searchStars(galaxy.stars, query, Infinity) : null), [galaxy.stars, query])
  const matchKeys = useMemo(() => (matches ? new Set(matches.map((star) => star.key)) : null), [matches])
  const neighbourKeys = useMemo(() => new Set(selectedKey ? neighbours(galaxy.links, selectedKey) : []), [galaxy.links, selectedKey])
  const linked = useMemo(() => [...neighbourKeys].map((key) => byKey.get(key)).filter(Boolean), [byKey, neighbourKeys])
  const focus = useMemo(() => ({ selectedKey, neighbourKeys, matchKeys, hoveredKey }), [hoveredKey, matchKeys, neighbourKeys, selectedKey])

  const target = useMemo(() => {
    if (selected) return { type: 'star', position: selected.position }
    if (focusCluster) return { type: 'cluster', center: focusCluster.center, radius: focusCluster.radius }
    return { type: 'overview', radius: galaxy.radius * 1.18 }
  }, [focusCluster, galaxy.radius, selected])

  const anchors = useMemo(
    () => labelAnchors(galaxy, { focusId, selectedKey, hoveredKey, matchKeys, neighbourKeys }),
    [focusId, galaxy, hoveredKey, matchKeys, neighbourKeys, selectedKey],
  )

  const select = useCallback((key) => {
    setHint(false)
    if (!key) {
      setSelectedKey(null)
      return
    }
    const star = byKey.get(key)
    if (!star) return
    setSelectedKey(key)
    setFocusId(star.cluster)
    setToken((value) => value + 1)
  }, [byKey])

  const fly = useCallback((clusterId) => {
    setHint(false)
    setSelectedKey(null)
    setFocusId(clusterId)
    setToken((value) => value + 1)
  }, [])

  function open(star) {
    navigate(star.url)
  }

  function choose(star) {
    setQuery('')
    searchRef.current?.blur()
    select(star.key)
  }

  function handleSearchKey(event) {
    if (event.key === 'Escape') {
      setQuery('')
      event.currentTarget.blur()
    }
    if (event.key === 'Enter' && matches?.[0]) choose(matches[0])
  }

  const empty = study.ready && galaxy.stars.length === 0
  const label = `Your knowledge galaxy: ${galaxy.stars.length} stars in ${galaxy.clusters.length} groups, ${galaxy.links.length} links.`
  const list = (message, onRetry) => <GalaxyList galaxy={galaxy} message={message} onOpen={open} onRetry={onRetry} />
  const retry = () => {
    setLost(false)
    setAttempt((value) => value + 1)
  }

  let stage
  if (!study.ready) stage = <p className="galaxy-loading" role="status">Gathering your stars…</p>
  else if (!webgl) stage = list('3D isn’t available on this device, so here is your galaxy as a list.')
  else if (lost) stage = list('The galaxy was paused to save memory.', retry)
  else {
    stage = (
      <SceneGuard fallback={list('The galaxy could not load.', retry)} key={attempt}>
        <Suspense fallback={<p className="galaxy-loading" role="status">Opening your galaxy…</p>}>
          <div className="galaxy-stage">
            <GalaxyCanvas
              anchors={anchors}
              byKey={byKey}
              elements={elements}
              focus={focus}
              galaxy={galaxy}
              insets={insets}
              label={label}
              onHover={setHoveredKey}
              onLost={() => setLost(true)}
              onPick={select}
              onPickCluster={fly}
              reducedMotion={reducedMotion}
              target={target}
              token={token}
            />
            <Labels anchors={anchors} elements={elements} />
          </div>
        </Suspense>
      </SceneGuard>
    )
  }
  const drawn = study.ready && webgl && !lost

  return (
    <div className={`galaxy${selected ? ' has-card' : ''}`}>
      {stage}

      {drawn && (
        <div className="galaxy-top">
          <div className="galaxy-search-wrap">
            <label className="galaxy-search">
              <Search size={16} />
              <input
                aria-label="Search your galaxy"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKey}
                placeholder="Search your galaxy"
                ref={searchRef}
                value={query}
              />
              {query && <button aria-label="Clear search" className="galaxy-icon" onClick={() => setQuery('')} type="button"><X size={15} /></button>}
            </label>
            {matches && (
              <ul className="galaxy-results">
                {matches.slice(0, 8).map((star) => (
                  <li key={star.key}>
                    <button onClick={() => choose(star)} type="button">
                      <i style={{ background: star.color }} />
                      <span>{star.title}</span>
                      <small>{typeLabel(star)}</small>
                    </button>
                  </li>
                ))}
                {matches.length === 0 && <li className="galaxy-results-none">No star matches “{query.trim()}”.</li>}
              </ul>
            )}
          </div>
          {(focusId || selected) ? (
            <button aria-label="Show the whole galaxy" className="galaxy-icon is-glass" onClick={() => fly(null)} title="Whole galaxy" type="button">
              <Maximize2 size={16} />
            </button>
          ) : (
            !phone && <span className="galaxy-stats">{galaxy.stars.length} stars · {galaxy.links.length} links</span>
          )}
        </div>
      )}

      {drawn && empty && (
        <div className="galaxy-empty">
          <strong>Your galaxy is still dark</strong>
          <p>Notes, tasks, habits, goals and Study concepts appear here as stars, and links between them as light.</p>
          <button className="galaxy-open" onClick={onNewNote} type="button"><Plus size={15} /> Write the first note</button>
        </div>
      )}

      {drawn && selected && (
        <StarCard
          cardRef={cardRef}
          galaxy={galaxy}
          linked={linked}
          onClose={() => select(null)}
          onOpen={open}
          onSelect={select}
          star={selected}
        />
      )}

      {drawn && !selected && !empty && (
        <div className="galaxy-bottom">
          {hint && <p className="galaxy-hint">{phone ? 'Drag to turn · pinch to zoom · tap a star' : 'Drag to turn · scroll to zoom · click a star'}</p>}
          <nav aria-label="Groups" className="galaxy-clusters">
            <button aria-pressed={!focusId} className="galaxy-chip" onClick={() => fly(null)} type="button">All</button>
            {galaxy.clusters.map((cluster) => (
              <button aria-pressed={focusId === cluster.id} className="galaxy-chip" key={cluster.id} onClick={() => fly(cluster.id)} type="button">
                <i style={{ background: cluster.color }} />
                {cluster.label}
                <small>{cluster.count}</small>
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  )
}
