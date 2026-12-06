import { useState } from 'react'
import { Check, Flame, Pencil, Plus, Save, Target, Trash2 } from 'lucide-react'
import Badge from '../../../components/ui/Badge.jsx'
import Card from '../../../components/ui/Card.jsx'
import CollapsibleCard from '../../../components/ui/CollapsibleCard.jsx'
import GoalLinkSelect from '../../../components/ui/GoalLinkSelect.jsx'
import { formatDate, getLocalDateKey } from '../../../lib/dateUtils.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import GoalTrail from '../components/GoalTrail.jsx'
import HabitGarden from '../components/HabitGarden.jsx'
import HabitHeatmap from '../components/HabitHeatmap.jsx'

export default function GrowthPage() {
  const {
    habits,
    habit_logs: habitLogs,
    goals,
    loading,
    saving,
    createHabit,
    updateHabit,
    saveHabitLog,
    removeHabit,
    createGoal,
    updateGoal,
    removeGoal,
  } = useProductivity()
  const today = getLocalDateKey()
  const [habitTitle, setHabitTitle] = useState('')
  const [habitTarget, setHabitTarget] = useState('1')
  const [habitUnit, setHabitUnit] = useState('times')
  const [habitGoalId, setHabitGoalId] = useState('')
  const [goalTitle, setGoalTitle] = useState('')
  const [goalDescription, setGoalDescription] = useState('')
  const [goalDate, setGoalDate] = useState('')
  const [habitValues, setHabitValues] = useState({})
  const [goalDrafts, setGoalDrafts] = useState({})
  const [pageError, setPageError] = useState('')
  const [habitEdit, setHabitEdit] = useState(null)
  const [goalEdit, setGoalEdit] = useState(null)
  // Null until toggled: the create forms start open only when the list is empty.
  const [habitFormOpen, setHabitFormOpen] = useState(null)
  const [goalFormOpen, setGoalFormOpen] = useState(null)

  function getTodayLog(habitId) {
    return habitLogs.find((log) => log.habit_id === habitId && log.log_date === today)
  }

  async function handleHabitEditSubmit(event, habit) {
    event.preventDefault()
    setPageError('')
    try {
      const updated = await updateHabit(habit.id, { ...habit, ...habitEdit })
      const log = getTodayLog(habit.id)
      // A new target can change whether today's progress counts as done.
      if (log) {
        await saveHabitLog({
          habit_id: habit.id,
          log_date: today,
          value: Number(log.value),
          completed: Number(log.value) >= Number(updated.target_value),
        })
      }
      setHabitEdit(null)
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleGoalEditSubmit(event, goal) {
    event.preventDefault()
    setPageError('')
    try {
      await updateGoal(goal.id, {
        ...goal,
        title: goalEdit.title,
        description: goalEdit.description,
        target_date: goalEdit.target_date || null,
      })
      setGoalEdit(null)
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleHabitSubmit(event) {
    event.preventDefault()
    setPageError('')
    try {
      await createHabit({
        title: habitTitle,
        target_value: Number(habitTarget),
        unit: habitUnit,
        goal_id: habitGoalId || null,
      })
      setHabitTitle('')
      setHabitTarget('1')
      setHabitUnit('times')
      setHabitGoalId('')
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function saveHabitProgress(habit) {
    const log = getTodayLog(habit.id)
    const value = Number(habitValues[habit.id] ?? log?.value ?? 0)
    if (!Number.isFinite(value) || value < 0 || value > 100000) {
      setPageError('Enter a valid non-negative habit value.')
      return
    }
    setPageError('')
    try {
      await saveHabitLog({
        habit_id: habit.id,
        log_date: today,
        value,
        completed: value >= Number(habit.target_value),
      })
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleHabitDelete(habit) {
    if (!window.confirm(`Delete “${habit.title}” and its progress history?`)) return
    setPageError('')
    try {
      await removeHabit(habit.id)
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleGoalSubmit(event) {
    event.preventDefault()
    setPageError('')
    try {
      await createGoal({
        title: goalTitle,
        description: goalDescription,
        target_date: goalDate || null,
        status: 'active',
        progress: 0,
      })
      setGoalTitle('')
      setGoalDescription('')
      setGoalDate('')
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function saveGoal(goal) {
    const draft = goalDrafts[goal.id] ?? { progress: goal.progress, status: goal.status }
    const status = draft.status
    const progress = status === 'completed' ? 100 : Number(draft.progress)
    setPageError('')
    try {
      await updateGoal(goal.id, {
        ...goal,
        progress,
        status,
      })
      setGoalDrafts((current) => ({ ...current, [goal.id]: { progress, status } }))
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleGoalDelete(goal) {
    if (!window.confirm(`Delete “${goal.title}”? Tasks linked to this goal will be kept and unlinked.`)) return
    setPageError('')
    try {
      await removeGoal(goal.id)
    } catch (error) {
      setPageError(error.message)
    }
  }

  if (loading) return <div className="page-loading" role="status">Loading your growth system…</div>

  const completedHabits = habits.filter((habit) => getTodayLog(habit.id)?.completed).length
  const activeGoals = goals.filter((goal) => goal.status === 'active').length

  return (
    <div className="module-page">
      <div className="module-heading">
        <div>
          <span className="eyebrow"><Flame size={14} /> Growth</span>
          <h1>Growth & habits</h1>
          <p>Build consistency through small, trackable actions.</p>
        </div>
        <Badge tone="streak"><Flame size={12} /> {completedHabits} {completedHabits === 1 ? "habit" : "habits"} done today</Badge>
      </div>
      {pageError && <p className="form-message form-message-error" role="alert">{pageError}</p>}

      <HabitGarden habits={habits} logs={habitLogs} />
      <div className="growth-visual-row">
        <HabitHeatmap habits={habits} logs={habitLogs} />
        <GoalTrail goals={goals} />
      </div>

      <div className="module-grid">
        <div className="module-column">
          <Card className="module-card">
            <div className="module-card-heading">
              <div><h2>Your habits</h2></div>
              <Badge>{habits.length} active</Badge>
            </div>
            {habits.length === 0 ? (
              <p className="empty-copy">Start with one small practice you want to repeat.</p>
            ) : (
              <div className="growth-habit-list">
                {habits.map((habit) => {
                  const log = getTodayLog(habit.id)
                  const value = habitValues[habit.id] ?? String(log?.value ?? 0)
                  const progress = Math.min(100, Math.round((Number(value) / Number(habit.target_value)) * 100))
                  return (
                    <div className="growth-habit" key={habit.id}>
                      <div className="growth-habit-heading">
                        <div>
                          <strong>{habit.title}</strong>
                          <span>Target: {habit.target_value} {habit.unit} · {progress}% today</span>
                        </div>
                        <button className="row-icon-button" type="button" onClick={() => setHabitEdit({ id: habit.id, title: habit.title, target_value: String(habit.target_value), unit: habit.unit, goal_id: habit.goal_id || '' })} aria-label={`Edit habit ${habit.title}`}><Pencil size={14} /></button>
                        <button className="row-icon-button" type="button" onClick={() => handleHabitDelete(habit)} aria-label={`Delete habit ${habit.title}`}><Trash2 size={15} /></button>
                      </div>
                      {habitEdit?.id === habit.id && (
                        <form className="productivity-form edit-panel" onSubmit={(event) => handleHabitEditSubmit(event, habit)}>
                          <label className="field-wide">
                            <span>Habit name</span>
                            <input maxLength={120} onChange={(event) => setHabitEdit((current) => ({ ...current, title: event.target.value }))} required value={habitEdit.title} />
                          </label>
                          <label>
                            <span>Daily target</span>
                            <input min="0.01" onChange={(event) => setHabitEdit((current) => ({ ...current, target_value: event.target.value }))} required step="any" type="number" value={habitEdit.target_value} />
                          </label>
                          <label>
                            <span>Unit</span>
                            <input maxLength={32} onChange={(event) => setHabitEdit((current) => ({ ...current, unit: event.target.value }))} required value={habitEdit.unit} />
                          </label>
                          <GoalLinkSelect
                            goals={goals}
                            onChange={(value) => setHabitEdit((current) => ({ ...current, goal_id: value }))}
                            value={habitEdit.goal_id}
                          />
                          <button className="primary-button" disabled={saving} type="submit"><Save size={14} /> Save changes</button>
                          <button className="secondary-button" onClick={() => setHabitEdit(null)} type="button">Cancel</button>
                        </form>
                      )}
                      <div className="goal-progress"><span style={{ width: `${progress}%` }} /></div>
                      <div className="habit-entry-row">
                        <label>
                          <span className="sr-only">Today's progress for {habit.title}</span>
                          <input
                            aria-label={`Today's progress for ${habit.title}`}
                            min="0"
                            onChange={(event) => setHabitValues((current) => ({ ...current, [habit.id]: event.target.value }))}
                            step="any"
                            type="number"
                            value={value}
                          />
                          <span>{habit.unit}</span>
                        </label>
                        <button className="secondary-button" disabled={saving} onClick={() => saveHabitProgress(habit)} type="button">
                          <Check size={14} /> Save<span className="wide-only"> progress</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          <CollapsibleCard
            onToggle={() => setHabitFormOpen(!(habitFormOpen ?? habits.length === 0))}
            open={habitFormOpen ?? habits.length === 0}
            title="Create a habit"
          >
            <form className="productivity-form" onSubmit={handleHabitSubmit}>
              <label className="field-wide">
                <span>Habit name</span>
                <input maxLength={120} onChange={(event) => setHabitTitle(event.target.value)} placeholder="e.g. Morning walk" required value={habitTitle} />
              </label>
              <label>
                <span>Daily target</span>
                <input min="0.01" onChange={(event) => setHabitTarget(event.target.value)} required step="any" type="number" value={habitTarget} />
              </label>
              <label>
                <span>Unit</span>
                <input maxLength={32} onChange={(event) => setHabitUnit(event.target.value)} required value={habitUnit} />
              </label>
              <GoalLinkSelect goals={goals} onChange={setHabitGoalId} value={habitGoalId} />
              <button className="primary-button field-wide" disabled={saving} type="submit">
                <Plus size={16} /> {saving ? 'Saving…' : 'Create habit'}
              </button>
            </form>
          </CollapsibleCard>
        </div>

        <div className="module-column">
          <Card className="module-card">
            <div className="module-card-heading">
              <div><h2>Your goals</h2></div>
              <Badge tone="demo">{activeGoals} active</Badge>
            </div>
            {goals.length === 0 ? (
              <p className="empty-copy">Choose one meaningful outcome to work toward.</p>
            ) : (
              <div className="growth-goal-list">
                {goals.map((goal) => {
                  const draft = goalDrafts[goal.id] ?? { progress: goal.progress, status: goal.status }
                  return (
                    <div className="growth-goal" key={goal.id}>
                      <div className="growth-goal-heading">
                        <span className="goal-icon"><Target size={17} /></span>
                        <div>
                          <strong>{goal.title}</strong>
                          <span>{goal.target_date ? `Target · ${formatDate(goal.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'No target date'}</span>
                        </div>
                        <button className="row-icon-button" type="button" onClick={() => setGoalEdit({ id: goal.id, title: goal.title, description: goal.description || '', target_date: goal.target_date || '' })} aria-label={`Edit goal ${goal.title}`}><Pencil size={14} /></button>
                        <button className="row-icon-button" type="button" onClick={() => handleGoalDelete(goal)} aria-label={`Delete goal ${goal.title}`}><Trash2 size={15} /></button>
                      </div>
                      {goalEdit?.id === goal.id ? (
                        <form className="productivity-form edit-panel" onSubmit={(event) => handleGoalEditSubmit(event, goal)}>
                          <label className="field-wide">
                            <span>Goal title</span>
                            <input maxLength={120} onChange={(event) => setGoalEdit((current) => ({ ...current, title: event.target.value }))} required value={goalEdit.title} />
                          </label>
                          <label className="field-wide">
                            <span>Description (optional)</span>
                            <textarea maxLength={2000} onChange={(event) => setGoalEdit((current) => ({ ...current, description: event.target.value }))} rows="3" value={goalEdit.description} />
                          </label>
                          <label className="field-wide">
                            <span>Target date (optional)</span>
                            <input onChange={(event) => setGoalEdit((current) => ({ ...current, target_date: event.target.value }))} type="date" value={goalEdit.target_date} />
                          </label>
                          <button className="primary-button" disabled={saving} type="submit"><Save size={14} /> Save changes</button>
                          <button className="secondary-button" onClick={() => setGoalEdit(null)} type="button">Cancel</button>
                        </form>
                      ) : goal.description && <p className="goal-description">{goal.description}</p>}
                      <div className="growth-goal-progress">
                        <label>
                          <span>Progress</span>
                          <strong>{draft.progress}%</strong>
                        </label>
                        <input
                          aria-label={`Progress for ${goal.title}`}
                          max="100"
                          min="0"
                          onChange={(event) => setGoalDrafts((current) => ({
                            ...current,
                            [goal.id]: { ...draft, progress: Number(event.target.value) },
                          }))}
                          type="range"
                          value={draft.progress}
                        />
                      </div>
                      <div className="goal-edit-row">
                        <label>
                          <span className="sr-only">Status for {goal.title}</span>
                          <select
                            aria-label={`Status for ${goal.title}`}
                            onChange={(event) => setGoalDrafts((current) => ({
                              ...current,
                              [goal.id]: { ...draft, status: event.target.value },
                            }))}
                            value={draft.status}
                          >
                            <option value="active">Active</option>
                            <option value="paused">Paused</option>
                            <option value="completed">Completed</option>
                          </select>
                        </label>
                        <button className="secondary-button" disabled={saving} onClick={() => saveGoal(goal)} type="button">Save goal</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          <CollapsibleCard
            onToggle={() => setGoalFormOpen(!(goalFormOpen ?? goals.length === 0))}
            open={goalFormOpen ?? goals.length === 0}
            title="Create a goal"
          >
            <form className="productivity-form" onSubmit={handleGoalSubmit}>
              <label className="field-wide">
                <span>Goal title</span>
                <input maxLength={120} onChange={(event) => setGoalTitle(event.target.value)} placeholder="What do you want to make happen?" required value={goalTitle} />
              </label>
              <label className="field-wide">
                <span>Description (optional)</span>
                <textarea maxLength={2000} onChange={(event) => setGoalDescription(event.target.value)} placeholder="Why does this matter to you?" rows="3" value={goalDescription} />
              </label>
              <label className="field-wide">
                <span>Target date (optional)</span>
                <input onChange={(event) => setGoalDate(event.target.value)} type="date" value={goalDate} />
              </label>
              <button className="primary-button field-wide" disabled={saving} type="submit">
                <Plus size={16} /> {saving ? 'Saving…' : 'Create goal'}
              </button>
            </form>
          </CollapsibleCard>
        </div>
      </div>
    </div>
  )
}
