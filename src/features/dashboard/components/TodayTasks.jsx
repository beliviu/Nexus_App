import { useState } from 'react'
import { ArrowRight, Check, ListTodo, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'

export default function TodayTasks({ tasks, onToggle, onAdd }) {
  const [title, setTitle] = useState('')
  const [formError, setFormError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) return
    setFormError('')
    try {
      await onAdd(trimmedTitle)
      setTitle('')
    } catch (error) {
      setFormError(error.message)
    }
  }

  return (
    <Card className="dash-card">
      <div className="card-heading">
        <h2><ListTodo size={18} /> Today’s tasks</h2>
        <Link className="text-link" to="/planner">Planner <ArrowRight size={14} /></Link>
      </div>
      <ul className="task-list">
        {tasks.map((task) => (
          <li className={`task-row${task.completed ? ' is-done' : ''}`} key={task.id}>
            <button
              className="check-button"
              type="button"
              aria-label={`${task.completed ? 'Mark incomplete' : 'Complete'}: ${task.title}`}
              aria-pressed={task.completed}
              onClick={() => onToggle(task).catch((error) => setFormError(error.message))}
            >
              {task.completed && <Check size={12} strokeWidth={2.6} />}
            </button>
            <span className="task-title">{task.title}</span>
            <span className={`priority-tag priority-${task.priority}`}>{task.priority}</span>
            <span className="task-time">{task.time}</span>
          </li>
        ))}
      </ul>
      <form className="quick-add" onSubmit={handleSubmit}>
        <Plus size={16} />
        <input
          aria-label="New task title"
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add a task for today"
          value={title}
        />
        {title.trim() && <button className="text-button" type="submit">Add</button>}
      </form>
      {formError && <p className="inline-form-error" role="alert">{formError}</p>}
    </Card>
  )
}
