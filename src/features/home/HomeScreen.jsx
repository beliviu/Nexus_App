import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, ChevronDown } from 'lucide-react'
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { getSky } from '../../components/scenery/sky.js'
import { formatClock } from '../../lib/dateUtils.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { guideNow, withDoneTasks } from '../today/dayGuide.js'
import { loadDay } from '../today/daySettings.js'
import NowCard from '../today/NowCard.jsx'
import { nextImportant, rankTasks } from '../today/planDay.js'
import HomeClock from './HomeClock.jsx'
import HomeEditBar from './HomeEditBar.jsx'
import HomeWidget from './HomeWidget.jsx'
import { fromFraction, homeItems, layoutFor, layoutKey, snapBox, toFraction } from './homeLayout.js'
import useHomeLook from './useHomeLook.js'

const reflections = [
  'Small, steady steps still move you forward.',
  'Clarity comes from doing, not from waiting.',
  'Protect your attention. It is where your life happens.',
  'Rest is part of the work, not a reward for it.',
  'Progress is quieter than perfection, and lasts longer.',
  'Finish one thing well before starting the next.',
  'A calm plan beats a crowded list.',
  'You do not need more time, only fewer distractions.',
]

const deviceNames = {
  phone: 'This phone, upright',
  'phone-wide': 'This phone, sideways',
  tablet: 'This tablet, sideways',
  'tablet-tall': 'This tablet, upright',
  desktop: 'This screen',
}

// Where a piece sits when its layout has the other piece but not this one.
const fallback = { clock: { x: 0.5, y: 0.34, scale: 1 }, cards: { x: 0.5, y: 0.7, scale: 1 }, widget: { x: 0.5, y: 0.9, scale: 1 } }
const holdMs = 550

function getGreeting(hour) {
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function dayOfYear(date) {
  return Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86_400_000)
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function relativeBox(element, stage) {
  const rect = element.getBoundingClientRect()
  return { left: rect.left - stage.left, top: rect.top - stage.top, width: rect.width, height: rect.height }
}

// Home is a device-style home screen: the scenery (or the owner's picture),
// the clock in the design they picked, and today's cards. Holding the screen
// arranges it: each piece can be dragged and resized, and every device shape
// keeps its own arrangement. The dashboard is one step down at /dashboard.
export default function HomeScreen() {
  const { tasks, schedules } = useProductivity()
  const { user } = useAuth()
  const { world, wallpaper } = useOutletContext() ?? {}
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { look, setClock, setReminder, setWidget, placeItem, resetLayout, syncError } = useHomeLook()
  const [now, setNow] = useState(() => new Date())
  const [leaving, setLeaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState('clock')
  const [drag, setDrag] = useState(null)
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  const [area, setArea] = useState(null)
  const [sizes, setSizes] = useState({})
  const stageRef = useRef(null)
  const clockRef = useRef(null)
  const cardsRef = useRef(null)
  const widgetRef = useRef(null)
  const itemRefs = { clock: clockRef, cards: cardsRef, widget: widgetRef }
  const hasWidget = look.widget !== 'none'
  const start = useRef(null)
  const hold = useRef(null)
  const dragging = useRef(null)
  const quiet = useRef(false)

  const design = look.clock
  const key = layoutKey(viewport.width, viewport.height)
  const layout = layoutFor(look, key)

  // The HUD shows seconds; the other designs only need the minute.
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, design === 'hud' ? 1000 : 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [design])

  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  // The stage and each piece are measured, so a saved spot is kept on screen
  // whatever the piece's size is now.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const stage = stageRef.current
      if (stage) setArea((old) => (old?.width === stage.clientWidth && old?.height === stage.clientHeight ? old : { width: stage.clientWidth, height: stage.clientHeight }))
      setSizes((old) => {
        const next = {}
        for (const item of homeItems) {
          const element = itemRefs[item].current
          if (element) next[item] = { width: element.offsetWidth, height: element.offsetHeight }
        }
        return JSON.stringify(next) === JSON.stringify(old) ? old : next
      })
    })
    for (const element of [stageRef.current, clockRef.current, cardsRef.current, widgetRef.current]) if (element) observer.observe(element)
    return () => observer.disconnect()
    // The widget comes and goes, so it is watched again when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasWidget])

  // ?edit=1 (from the world menu) opens Home ready to arrange.
  useEffect(() => {
    if (params.get('edit') !== '1') return
    setEditing(true)
    setParams((old) => {
      const next = new URLSearchParams(old)
      next.delete('edit')
      return next
    }, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    if (!editing) return undefined
    const escape = (event) => { if (event.key === 'Escape') setEditing(false) }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [editing])

  const day = useMemo(() => loadDay(), [Math.floor(now.getTime() / 60_000)]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || ''
  const focusTask = rankTasks(tasks)[0]?.task
  const next = nextImportant(tasks, schedules, now)
  const marked = withDoneTasks(schedules, tasks)
  const guide = guideNow(marked, now)
  // Home stays quiet until there is something on today's plan to point at.
  const guiding = Boolean(guide.current || guide.next || guide.missed.length)
  const greeting = `${getGreeting(now.getHours())}${name ? `, ${name}` : ''}.`
  const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)
  const spokenTime = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(now)
  const line = guide.current ? `Now: ${guide.current.title}` : guide.next ? `Next ${formatClock(guide.next.starts_at)}: ${guide.next.title}` : next ? `Next: ${next.title}` : ''
  // The focus line is left out when it would repeat the card under it, and
  // the "choose" prompt when the plan already says what to do.
  const showFocus = focusTask ? guide.current?.task_id !== focusTask.id : !guiding

  // Classic paints a daytime sky behind Home, so its text turns dark by day.
  // Worlds are night scenes and a photo gets a dark scrim: light text there.
  const phase = getSky(now).phase
  const tone = world === 'classic' && !wallpaper?.url && !['dusk', 'night'].includes(phase) ? 'light' : 'dark'

  function openDashboard() {
    if (leaving || editing) return
    if (reducedMotion()) {
      navigate('/dashboard', { state: { fromHome: true } })
      return
    }
    setLeaving(true)
    window.setTimeout(() => navigate('/dashboard', { state: { fromHome: true } }), 200)
  }

  function startEditing() {
    setEditing(true)
    quiet.current = true // the lifted finger must not open a link
    navigator.vibrate?.(12)
  }

  function cancelHold() {
    window.clearTimeout(hold.current)
    hold.current = null
  }

  // The first move or resize pins both pieces where they are drawn now, so
  // nothing jumps when Home leaves its centred column.
  function pinAll() {
    if (layout || !stageRef.current) return
    const stage = stageRef.current.getBoundingClientRect()
    const size = { width: stage.width, height: stage.height }
    for (const item of homeItems) {
      const element = itemRefs[item].current
      if (element) placeItem(key, item, { ...toFraction(relativeBox(element, stage), size), scale: 1 })
    }
  }

  // A mostly upward flick of 60px or more opens the dashboard; holding still
  // for a moment starts arranging.
  const screenEvents = {
    onPointerDown(event) {
      if (editing) return
      start.current = { x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' }
      cancelHold()
      hold.current = window.setTimeout(startEditing, holdMs)
    },
    onPointerMove(event) {
      if (!start.current || !hold.current) return
      if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) cancelHold()
    },
    onPointerUp(event) {
      cancelHold()
      // The click that follows this lift is swallowed, and only that one.
      if (quiet.current) window.setTimeout(() => { quiet.current = false }, 0)
      if (!start.current) return
      const { x, y, touch } = start.current
      start.current = null
      const dx = event.clientX - x
      const dy = event.clientY - y
      if (touch && !editing && dy <= -60 && Math.abs(dy) > Math.abs(dx) * 1.3) openDashboard()
    },
    onPointerCancel() {
      cancelHold()
      start.current = null
      quiet.current = false // a cancelled touch is followed by no click
    },
    onContextMenu(event) {
      event.preventDefault()
    },
    onClickCapture(event) {
      if (quiet.current) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
  }

  function itemEvents(item) {
    if (!editing) return {}
    return {
      onPointerDown(event) {
        event.stopPropagation()
        setSelected(item)
        const element = itemRefs[item].current
        if (!element || !stageRef.current) return
        pinAll()
        const stage = stageRef.current.getBoundingClientRect()
        dragging.current = {
          item,
          x: event.clientX,
          y: event.clientY,
          box: relativeBox(element, stage),
          area: { width: stage.width, height: stage.height },
          last: null,
        }
        event.currentTarget.setPointerCapture?.(event.pointerId)
      },
      onPointerMove(event) {
        const state = dragging.current
        if (!state) return
        const dx = event.clientX - state.x
        const dy = event.clientY - state.y
        if (!state.last && Math.hypot(dx, dy) < 4) return
        const moved = { ...state.box, left: state.box.left + dx, top: state.box.top + dy }
        const snapped = snapBox(moved, state.area)
        state.last = { ...state.box, left: snapped.left, top: snapped.top }
        setDrag({
          item,
          center: { x: snapped.left + state.box.width / 2, y: snapped.top + state.box.height / 2 },
          guides: snapped.guides,
        })
      },
      onPointerUp() {
        const state = dragging.current
        dragging.current = null
        if (state?.last) placeItem(key, state.item, toFraction(state.last, state.area))
        setDrag(null)
      },
      onPointerCancel() {
        dragging.current = null
        setDrag(null)
      },
      // Arrow keys nudge the piece: 1% a press, 5% with Shift.
      onKeyDown(event) {
        const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
        const move = moves[event.key]
        if (!move) return
        event.preventDefault()
        pinAll()
        const place = layoutFor(look, key)?.[item] ?? fallback[item]
        const amount = event.shiftKey ? 0.05 : 0.01
        placeItem(key, item, { x: Math.min(1, Math.max(0, place.x + move[0] * amount)), y: Math.min(1, Math.max(0, place.y + move[1] * amount)) })
      },
    }
  }

  function itemStyle(item) {
    if (drag?.item === item) {
      const scale = layout?.[item]?.scale ?? 1
      return { left: drag.center.x, top: drag.center.y, transform: `translate(-50%, -50%) scale(${scale})` }
    }
    if (!layout) return undefined
    const place = layout[item] ?? fallback[item]
    const size = sizes[item]
    const transform = `translate(-50%, -50%) scale(${place.scale})`
    if (!area || !size) return { left: `${place.x * 100}%`, top: `${place.y * 100}%`, transform }
    const seen = { width: size.width * place.scale, height: size.height * place.scale }
    const spot = fromFraction(place, seen, area)
    return { left: spot.left + seen.width / 2, top: spot.top + seen.height / 2, transform }
  }

  function changeScale(scale) {
    pinAll()
    placeItem(key, selected, { scale })
  }

  const itemClass = (item) => [
    'home-item',
    `home-item-${item}`,
    editing && 'is-editing',
    editing && selected === item && 'is-selected',
    drag?.item === item && 'is-dragging',
  ].filter(Boolean).join(' ')

  const guides = drag?.guides ?? []

  return (
    <section
      aria-label="Home screen"
      className={`home-screen tone-${tone}${leaving ? ' is-leaving' : ''}${editing ? ' is-editing' : ''}`}
      data-clock={design}
      data-phase={phase}
      {...screenEvents}
    >
      <h1 className="sr-only">{`${greeting} ${fullDate}, ${spokenTime}`}</h1>
      <div className={`home-stage${layout ? ' is-free' : ''}`} ref={stageRef}>
        <div
          aria-label={editing ? 'Clock: drag to move' : undefined}
          aria-hidden={editing ? undefined : 'true'}
          className={itemClass('clock')}
          ref={clockRef}
          style={itemStyle('clock')}
          tabIndex={editing ? 0 : undefined}
          {...itemEvents('clock')}
        >
          <HomeClock blocks={marked} day={day} design={design} greeting={greeting} line={line} now={now} />
          {editing && <span aria-hidden="true" className="home-item-shield" />}
        </div>

        <div
          aria-label={editing ? 'Cards: drag to move' : undefined}
          className={itemClass('cards')}
          ref={cardsRef}
          style={itemStyle('cards')}
          tabIndex={editing ? 0 : undefined}
          {...itemEvents('cards')}
        >
          {showFocus && (
            <Link className="home-focus" tabIndex={editing ? -1 : undefined} to="/planner">
              <small>{focusTask ? 'Today’s focus' : 'Today'}</small>
              <span>{focusTask ? focusTask.title : 'Choose what matters today'}</span>
            </Link>
          )}
          {guiding && <NowCard className="home-now" onPlan={() => navigate('/planner?plan=1')} variant={look.reminder} />}
          {next && !guiding && (
            <Link className="home-next" tabIndex={editing ? -1 : undefined} to={next.href} aria-label={`Next: ${next.title}, ${next.when}`}>
              <CalendarClock aria-hidden="true" size={14} strokeWidth={2} />
              <span className="home-next-title">{next.title}</span>
              <span className="home-next-when">{next.when}</span>
            </Link>
          )}
          {editing && <span aria-hidden="true" className="home-item-shield" />}
        </div>

        {hasWidget && (
          <div
            aria-label={editing ? 'Widget: drag to move' : undefined}
            className={itemClass('widget')}
            ref={widgetRef}
            style={itemStyle('widget')}
            tabIndex={editing ? 0 : undefined}
            {...itemEvents('widget')}
          >
            <HomeWidget blocks={marked} day={day} kind={look.widget} now={now} tasks={tasks} />
            {editing && <span aria-hidden="true" className="home-item-shield" />}
          </div>
        )}

        {guides.includes('center-x') && <span aria-hidden="true" className="home-guide is-x" style={{ left: '50%' }} />}
        {guides.includes('left') && <span aria-hidden="true" className="home-guide is-x" style={{ left: 16 }} />}
        {guides.includes('right') && <span aria-hidden="true" className="home-guide is-x" style={{ right: 16 }} />}
        {guides.includes('center-y') && <span aria-hidden="true" className="home-guide is-y" style={{ top: '50%' }} />}
        {guides.includes('top') && <span aria-hidden="true" className="home-guide is-y" style={{ top: 16 }} />}
        {guides.includes('bottom') && <span aria-hidden="true" className="home-guide is-y" style={{ bottom: 16 }} />}
      </div>

      <p className="home-quote">{reflections[dayOfYear(now) % reflections.length]}</p>
      <button aria-label="Open the dashboard" className="home-chevron" onClick={openDashboard} title="Dashboard (or swipe up)" type="button">
        <ChevronDown size={26} strokeWidth={1.8} />
      </button>

      {editing && (
        <HomeEditBar
          deviceLabel={deviceNames[key]}
          look={look}
          note={syncError || 'Drag to move. Each device keeps its own layout.'}
          onClock={setClock}
          onReminder={setReminder}
          onWidget={setWidget}
          onDone={() => setEditing(false)}
          onReset={() => resetLayout(key)}
          onScale={changeScale}
          onSelect={setSelected}
          scale={layout?.[selected]?.scale ?? 1}
          selected={selected}
        />
      )}
    </section>
  )
}
