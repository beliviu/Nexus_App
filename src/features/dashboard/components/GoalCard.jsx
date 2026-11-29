import { ArrowUpRight, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'
import { formatDate } from '../../../lib/dateUtils.js'

export default function GoalCard({ goal }) {
  if (!goal) {
    return (
      <Card className="goal-card goal-empty">
        <div className="goal-heading">
          <span className="goal-icon"><Target size={17} /></span>
          <span className="eyebrow">ACTIVE GOAL</span>
        </div>
        <h2>No active goals yet</h2>
        <p>Set a direction for your next milestone in Growth.</p>
      </Card>
    )
  }

  return (
    <Card className="goal-card">
      <div className="goal-heading">
        <span className="goal-icon"><Target size={17} /></span>
        <span className="eyebrow">ACTIVE GOAL</span>
      </div>
      <h2>{goal.title}</h2>
      <p>{goal.description || 'A little progress adds up over time.'}</p>
      <div className="goal-progress-copy">
        <strong>{goal.progress}%</strong>
        <span>{goal.progress >= 100 ? 'Ready to complete' : goal.progress > 0 ? 'On your way' : 'Just getting started'}</span>
      </div>
      <div className="goal-progress"><span style={{ width: `${goal.progress}%` }} /></div>
      <div className="goal-footer">
        <span>{goal.target_date ? `Target date · ${formatDate(goal.target_date, { month: 'short', day: 'numeric' })}` : 'No target date'}</span>
        <Link to="/growth" aria-label="Open goals in Growth"><ArrowUpRight size={15} /></Link>
      </div>
    </Card>
  )
}
