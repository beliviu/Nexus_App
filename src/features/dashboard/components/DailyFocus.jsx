import { Sparkles } from 'lucide-react'
import Badge from '../../../components/ui/Badge.jsx'
import Card from '../../../components/ui/Card.jsx'

export default function DailyFocus({ tasks }) {
  const priorityOrder = { high: 0, medium: 1, low: 2 }
  const nextTask = tasks
    .filter((task) => !task.completed)
    .sort((left, right) => priorityOrder[left.priority] - priorityOrder[right.priority])[0]

  return (
    <Card className="focus-card">
      <div className="focus-topline">
        <span className="focus-icon"><Sparkles size={17} /></span>
        <Badge tone="demo">RULE-BASED</Badge>
        <span className="focus-label">DAILY FOCUS</span>
      </div>
      <h2>{nextTask ? `Start with ${nextTask.title}.` : 'You’re clear for now.'}</h2>
      <p>
        {nextTask
          ? `This is your highest-priority open task. Work through it at your own pace.`
          : 'No open tasks in today’s list. Add one whenever something comes up.'}
      </p>
      <div className="focus-footer">
        <span>Simple priority rule · No AI request</span>
        {nextTask && <span className="focus-priority">Priority: {nextTask.priority}</span>}
      </div>
    </Card>
  )
}
