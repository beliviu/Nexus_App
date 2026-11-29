import { BarChart3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'

const radius = 52
const circumference = 2 * Math.PI * radius

export default function ProgressCard({ done, total, rows }) {
  const percent = total ? Math.round((done / total) * 100) : 0

  return (
    <Card className="dash-card">
      <div className="card-heading">
        <h2><BarChart3 size={18} /> Progress</h2>
        <Link className="text-link" to="/analytics">Today</Link>
      </div>
      <div className="progress-body">
        <div className="progress-ring" role="img" aria-label={total ? `${percent}% of today’s tasks and habits done` : 'Nothing planned for today'}>
          <svg viewBox="0 0 128 128">
            <defs>
              <linearGradient id="progress-gradient" x1="0" x2="1" y1="1" y2="0">
                <stop offset="0" style={{ stopColor: 'var(--sage)' }} />
                <stop offset="1" style={{ stopColor: 'var(--accent)' }} />
              </linearGradient>
            </defs>
            <circle className="progress-ring-track" cx="64" cy="64" r={radius} />
            <circle
              className="progress-ring-value"
              cx="64"
              cy="64"
              r={radius}
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - percent / 100)}
            />
          </svg>
          <strong>{total ? `${percent}%` : '—'}</strong>
        </div>
        <dl className="progress-rows">
          {rows.map((row) => (
            <div key={row.label}>
              <dt><span className={`legend-dot ${row.tone}`} />{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  )
}
