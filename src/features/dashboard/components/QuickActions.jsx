import { CalendarPlus, CircleCheck, NotebookPen, Sparkles, Wallet, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'

const actions = [
  { label: 'Add task', icon: CircleCheck, to: '/planner?new=task' },
  { label: 'Add event', icon: CalendarPlus, to: '/planner?new=event' },
  { label: 'New note', icon: NotebookPen, to: '/knowledge?new=1' },
  { label: 'Add expense', icon: Wallet, to: '/finance?new=1' },
  { label: 'Ask NEXUS', icon: Sparkles, to: '/assistant' },
]

export default function QuickActions() {
  return (
    <Card className="dash-card">
      <div className="card-heading">
        <h2><Zap size={18} /> Quick actions</h2>
      </div>
      <div className="quick-actions">
        {actions.map(({ label, icon: Icon, to }) => (
          <Link className="quick-action" key={label} to={to}>
            <span><Icon size={20} strokeWidth={1.7} /></span>
            {label}
          </Link>
        ))}
      </div>
    </Card>
  )
}
