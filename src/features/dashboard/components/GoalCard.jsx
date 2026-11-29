import { ArrowUpRight, Target } from 'lucide-react'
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
        <button className="subtle-icon-button" type="button" aria-label="Goal options (coming soon)" disabled>···</button>
      </div>
      <h2>{goal.title}</h2>
      <p>{goal.description || 'A little progress adds up over time.'}</p>
      <div className="goal-progress-copy">
        <strong>68%</strong>
        <span>On your way</span>
      </div>
      <div className="goal-progress"><span /></div>
      <div className="goal-footer">
        <span>Target date · {formatDate(goal.target_date, { month: 'short', day: 'numeric' })}</span>
        <ArrowUpRight size={15} />
      </div>
    </Card>
  )
}
