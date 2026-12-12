import { useEffect, useState } from 'react'
import { ArrowRight, Quote, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSky } from '../../../components/scenery/sky.js'
import useScene from '../../../components/scenery/useScene.js'
import Landscape from '../../../components/ui/Landscape.jsx'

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

export default function HeroHeader({ name, focusTask, world = 'classic' }) {
  const [now, setNow] = useState(() => new Date())
  const [scene] = useScene()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 20_000)
    return () => window.clearInterval(timer)
  }, [])

  const timeParts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now)
  const clock = timeParts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim()
  const period = timeParts.find((part) => part.type === 'dayPeriod')?.value
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(now)

  const greeting = `${getGreeting(now.getHours())}${name ? `, ${name}` : ''}.`

  // In a world the landscape already fills the screen, so Home opens like a
  // lock screen: the time, a greeting and today's one focus, nothing else.
  if (world !== 'classic') {
    const day = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)
    return (
      <section className="horizon-hero" aria-label={`${day}, ${clock} ${period ?? ''}`}>
        <p className="horizon-date">{day}</p>
        <p className="horizon-clock" aria-hidden="true">{clock}{period && <small>{period}</small>}</p>
        <h1 className="horizon-greeting">{greeting}</h1>
        <Link className="horizon-focus" to="/planner">
          <small>{focusTask ? 'Today’s focus' : 'Today'}</small>
          <span>{focusTask ? focusTask.title : 'Choose what matters today'}</span>
        </Link>
        <p className="horizon-reflection">{reflections[dayOfYear(now) % reflections.length]}</p>
      </section>
    )
  }

  return (
    <section className="hero" data-phase={getSky(now).phase}>
      <Landscape now={now} scene={scene} />
      <div className="hero-content">
        <div className="hero-greeting">
          <h1>{greeting}</h1>
          <p>Make today count.</p>
        </div>
        <div className="hero-clock" aria-label={`${date}, ${clock} ${period ?? ''}`}>
          <span>{date}</span>
          <strong>{clock}{period && <small>{period}</small>}</strong>
        </div>
      </div>
      <div className="hero-cards">
        <figure className="glass-card hero-quote">
          <Quote size={18} aria-hidden="true" />
          <blockquote>{reflections[dayOfYear(now) % reflections.length]}</blockquote>
        </figure>
        <Link className="glass-card hero-focus" to="/planner">
          <span className="hero-focus-icon"><Target size={18} /></span>
          <span>
            <small>Daily focus</small>
            <strong>{focusTask ? focusTask.title : 'Choose what matters today'}</strong>
          </span>
          <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  )
}
