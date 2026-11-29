import { ArrowRight, CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'
import { formatClock } from '../../../lib/dateUtils.js'

export default function ScheduleCard({ events }) {
  const now = new Date()

  return (
    <Card className="dash-card">
      <div className="card-heading">
        <h2><CalendarDays size={18} /> Today’s schedule</h2>
        <Link className="text-link" to="/planner">View all <ArrowRight size={14} /></Link>
      </div>
      {events.length === 0 ? (
        <p className="empty-copy">Your day is open. <Link to="/planner?new=event">Block some time</Link></p>
      ) : (
        <ol className="timeline">
          {events.map((event) => {
            const past = new Date(event.ends_at) < now
            const current = !past && new Date(event.starts_at) <= now
            return (
              <li className={`timeline-item${past ? ' is-past' : ''}${current ? ' is-current' : ''}`} key={event.id}>
                <span className="timeline-dot" aria-hidden="true" />
                <time>{formatClock(event.starts_at)} – {formatClock(event.ends_at)}</time>
                <strong>{event.title}</strong>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
