import { useState } from 'react'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import Badge from '../../../components/ui/Badge.jsx'
import Card from '../../../components/ui/Card.jsx'

export default function TodayTasks({ tasks, onToggle, onAdd }) {
  const [isAdding, setIsAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [formError, setFormError] = useState('')
  const completedCount = tasks.filter((task) => task.done).length

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) return
    setFormError('')
    try {
      await onAdd(trimmedTitle)
      setTitle('')
      setIsAdding(false)
    } catch (error) {
      setFormError(error.message)
    }
  }

  return (
    <Card className="tasks-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">STAY ON TRACK</span>
          <h2>Today’s tasks</h2>
        </div>
        <Badge>{completedCount} / {tasks.length} done</Badge>
      </div>
      <div className="task-progress" aria-label={`${completedCount} of ${tasks.length} tasks complete`}>
        <span style={{ width: tasks.length ? `${(completedCount / tasks.length) * 100}%` : '0%' }} />
      </div>
      <div className="task-list">
        {tasks.length === 0 && <p className="empty-copy">No tasks for today yet.</p>}
        {tasks.map((task) => (
          <div className={`task-row${task.done ? ' task-done' : ''}`} key={task.id}>
            <button
              className="task-check"
              type="button"
              aria-label={`${task.done ? 'Mark incomplete' : 'Complete'}: ${task.title}`}
              aria-pressed={task.done}
              onClick={() => onToggle(task.id).catch((error) => setFormError(error.message))}
            >
              {task.done && <Check size={13} strokeWidth={2.5} />}
            </button>
            <span className="task-title">{task.title}</span>
            <span className={`priority-dot priority-${task.priority.toLowerCase()}`} title={`${task.priority} priority`} />
            <span className="task-time">{task.time}</span>
          </div>
        ))}
      </div>
      {isAdding ? (
        <form className="quick-add-form" onSubmit={handleSubmit}>
          <input
            autoFocus
            aria-label="New task title"
            placeholder="What needs to get done?"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <button className="quick-add-submit" type="submit" aria-label="Save task"><Check size={16} /></button>
          <button className="quick-add-cancel" type="button" onClick={() => setIsAdding(false)}>Cancel</button>
        </form>
      ) : (
        <button className="add-task-button" type="button" onClick={() => setIsAdding(true)}>
          <Plus size={16} /> Add a task
        </button>
      )}
      {formError && <p className="inline-form-error" role="alert">{formError}</p>}
      <Link className="card-link" to="/planner">
        All tasks <ArrowRight size={15} />
      </Link>
    </Card>
  )
}
