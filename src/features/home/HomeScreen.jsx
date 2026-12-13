import { useEffect, useRef, useState } from 'react'
import { CalendarClock, ChevronDown } from 'lucide-react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { getSky } from '../../components/scenery/sky.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { guideNow, withDoneTasks } from '../today/dayGuide.js'
import NowCard from '../today/NowCard.jsx'
import { nextImportant, rankTasks } from '../today/planDay.js'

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

// Home is a device-style home screen: the scenery (or the owner's picture),
// the time, a greeting, today's one focus and the daily line. The dashboard
// lives one step down at /dashboard: the chevron or a swipe up opens it.
export default function HomeScreen() {
  const { tasks, schedules } = useProductivity()
  const { user } = useAuth()
  const { world, wallpaper } = useOutletContext() ?? {}
  const navigate = useNavigate()
  const [now, setNow] = useState(() => new Date())
  const [leaving, setLeaving] = useState(false)
  const start = useRef(null)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || ''
  const focusTask = rankTasks(tasks)[0]?.task
  const next = nextImportant(tasks, schedules, now)
  const guide = guideNow(withDoneTasks(schedules, tasks), now)
  // Home stays quiet until there is something on today's plan to point at.
  const guiding = Boolean(guide.current || guide.next || guide.missed.length)
  const timeParts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now)
  const clock = timeParts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim()
  const period = timeParts.find((part) => part.type === 'dayPeriod')?.value
  const day = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)
  const greeting = `${getGreeting(now.getHours())}${name ? `, ${name}` : ''}.`

  // Classic paints a daytime sky behind Home, so its text turns dark by day.
  // Worlds are night scenes and a photo gets a dark scrim: light text there.
  const phase = getSky(now).phase
  const tone = world === 'classic' && !wallpaper?.url && !['dusk', 'night'].includes(phase) ? 'light' : 'dark'

  function openDashboard() {
    if (leaving) return
    if (reducedMotion()) {
      navigate('/dashboard', { state: { fromHome: true } })
      return
    }
    setLeaving(true)
    window.setTimeout(() => navigate('/dashboard', { state: { fromHome: true } }), 200)
  }

  // A mostly upward flick of 60px or more opens the dashboard.
  const swipe = {
    onPointerDown(event) {
      if (event.pointerType === 'mouse') return
      start.current = { x: event.clientX, y: event.clientY }
    },
    onPointerUp(event) {
      if (!start.current) return
      const dx = event.clientX - start.current.x
      const dy = event.clientY - start.current.y
      start.current = null
      if (dy <= -60 && Math.abs(dy) > Math.abs(dx) * 1.3) openDashboard()
    },
    onPointerCancel() {
      start.current = null
    },
  }

  return (
    <section
      aria-label="Home screen"
      className={`home-screen tone-${tone}${leaving ? ' is-leaving' : ''}`}
      data-phase={phase}
      {...swipe}
    >
      <div className="home-center">
        <h1 className="sr-only">{`${greeting} ${day}, ${clock}${period ? ` ${period}` : ''}`}</h1>
        <p className="home-date" aria-hidden="true">{day}</p>
        <p className="home-clock" aria-hidden="true">{clock}{period && <small>{period}</small>}</p>
        <p className="home-greeting" aria-hidden="true">{greeting}</p>
        {/* Not twice the same title when the card below is already on it. */}
        {guide.current?.task_id !== focusTask?.id || !focusTask ? (
          <Link className="home-focus" to="/planner">
            <small>{focusTask ? 'Today’s focus' : 'Today'}</small>
            <span>{focusTask ? focusTask.title : 'Choose what matters today'}</span>
          </Link>
        ) : null}
        {guiding && <NowCard className="home-now" onPlan={() => navigate('/planner?plan=1')} />}
        {next && !guiding && (
          <Link className="home-next" to={next.href} aria-label={`Next: ${next.title}, ${next.when}`}>
            <CalendarClock aria-hidden="true" size={14} strokeWidth={2} />
            <span className="home-next-title">{next.title}</span>
            <span className="home-next-when">{next.when}</span>
          </Link>
        )}
      </div>
      <p className="home-quote">{reflections[dayOfYear(now) % reflections.length]}</p>
      <button aria-label="Open the dashboard" className="home-chevron" onClick={openDashboard} title="Dashboard (or swipe up)" type="button">
        <ChevronDown size={26} strokeWidth={1.8} />
      </button>
    </section>
  )
}
