import { Flag, Mountain } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { formatDate } from '../../../lib/dateUtils.js'

export default function GoalTrail({ goals }) {
  const trailGoals = goals.filter((goal) => goal.status !== 'paused')

  return (
    <Card className="module-card">
      <div className="card-heading">
        <h2><Mountain size={18} /> Goal journey</h2>
        <span className="muted-label">Every step counts</span>
      </div>
      {trailGoals.length === 0 ? (
        <p className="empty-copy">Set a goal below to start the journey.</p>
      ) : (
        <ul className="trails">
          {trailGoals.map((goal) => (
            <li className={`trail${goal.status === 'completed' ? ' is-complete' : ''}`} key={goal.id}>
              <div className="trail-copy">
                <strong>{goal.title}</strong>
                <span>{goal.progress}%{goal.target_date ? ` · ${formatDate(goal.target_date, { month: 'short', day: 'numeric' })}` : ''}</span>
              </div>
              <div className="trail-path" role="img" aria-label={`${goal.title}: ${goal.progress}% of the way`}>
                <span className="trail-done" style={{ width: `${goal.progress}%` }} />
                {[25, 50, 75].map((mark) => (
                  <span className={`trail-mark${goal.progress >= mark ? ' is-passed' : ''}`} key={mark} style={{ left: `${mark}%` }} />
                ))}
                <span className="trail-walker" style={{ left: `${goal.progress}%` }} />
                <Flag className="trail-flag" size={16} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
