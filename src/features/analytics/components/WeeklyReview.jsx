import { ArrowDown, ArrowUp, Lightbulb, Minus, Sunrise } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { money } from '../../../lib/format.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { weeklyReview } from '../metrics.js'

const items = [
  { key: 'tasks', label: 'Tasks done', format: (value) => String(value) },
  { key: 'hours', label: 'Hours scheduled', format: (value) => `${value} h` },
  { key: 'habits', label: 'Habit check-ins', format: (value) => `${value}%` },
  // For spending a rise is the thing to watch; for the rest it is good news.
  { key: 'spending', label: 'Spent', format: (value) => money.format(value), lowerIsBetter: true },
]

function Change({ current, previous, format, lowerIsBetter = false }) {
  const difference = Math.round((current - previous) * 10) / 10
  if (difference === 0) return <span className="review-change"><Minus size={12} /> Same as before</span>
  const better = lowerIsBetter ? difference < 0 : difference > 0
  const Icon = difference > 0 ? ArrowUp : ArrowDown
  return (
    <span className={`review-change ${better ? 'is-better' : 'is-worse'}`}>
      <Icon size={12} aria-label={difference > 0 ? 'Up' : 'Down'} /> {format(Math.abs(difference))}
    </span>
  )
}

export default function WeeklyReview() {
  const review = weeklyReview(useProductivity())

  return (
    <Card className="module-card weekly-review">
      <div className="card-heading">
        <h2><Sunrise size={18} /> Your week</h2>
        <span className="muted-label">Last 7 days vs the 7 before</span>
      </div>
      <dl className="review-grid">
        {items.map((item) => (
          <div key={item.key}>
            <dt>{item.label}</dt>
            <dd>{item.format(review[item.key].current)}</dd>
            <dd className="review-delta">
              <Change {...review[item.key]} format={item.format} lowerIsBetter={item.lowerIsBetter} />
            </dd>
          </div>
        ))}
      </dl>
      <ul className="review-suggestions">
        {review.suggestions.map((suggestion) => (
          <li key={suggestion}><Lightbulb size={15} /> {suggestion}</li>
        ))}
      </ul>
    </Card>
  )
}
