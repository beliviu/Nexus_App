import { ArrowRight, Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'

export default function ScheduleCard({ events }) {
  return (
    <Card className="schedule-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">YOUR DAY, AT A GLANCE</span>
          <h2>Today’s schedule</h2>
        </div>
      </div>
      <div className="schedule-list">
        {events.length === 0 && <p className="empty-copy">Nothing scheduled today. Block some time in Planner.</p>}
        {events.map((event) => (
          <div className="schedule-row" key={event.id}>
            <time className="schedule-time">{event.time}</time>
            <span className={`schedule-marker marker-${event.color}`} />
            <div className="schedule-event">
              <strong>{event.title}</strong>
              <span><Clock3 size={12} /> {event.detail}</span>
            </div>
          </div>
        ))}
      </div>
      <Link className="card-link" to="/planner">
        Open planner <ArrowRight size={15} />
      </Link>
    </Card>
  )
}
