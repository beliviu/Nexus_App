import { useState } from 'react'
import { Check, Flame, Mountain, Pencil, Plus, Save, Sprout, Target, Trash2 } from 'lucide-react'
import { ScreenHeader, ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useTabsId } from '../../../components/layout/OneScreen.jsx'
import Badge from '../../../components/ui/Badge.jsx'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import GoalLinkSelect from '../../../components/ui/GoalLinkSelect.jsx'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { formatDate, getLocalDateKey } from '../../../lib/dateUtils.js'
import { streakForHabit } from '../../analytics/metrics.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import HabitHeatmap from '../components/HabitHeatmap.jsx'
import { Plant, stageFor, stageLabel } from '../components/Plant.jsx'
import TrailPath from '../components/TrailPath.jsx'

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
  // Creating and editing open in a sheet so the garden stays one screen.
  const [habitFormOpen, setHabitFormOpen] = useState(false)
  const [goalFormOpen, setGoalFormOpen] = useState(false)
  const [panel, setPanel] = useState('habits')
  const tabsId = useTabsId('growth')
  // Narrow screens move the consistency map into a third tab.
  const narrow = useMediaQuery('(max-width: 899px)')
  const activePanel = !narrow && panel === 'rhythm' ? 'habits' : panel

  function closeSheets() {
    setHabitFormOpen(false)
    setGoalFormOpen(false)
    setHabitEdit(null)
    setGoalEdit(null)
    setPageError('')
  }

  function openCreate(kind) {
    closeSheets()
    if (kind === 'habit') setHabitFormOpen(true)
    else setGoalFormOpen(true)
    setPanel(kind === 'habit' ? 'habits' : 'goals')
  }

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
      setHabitFormOpen(false)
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
      setGoalFormOpen(false)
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
  const editingHabit = habitEdit ? habits.find((habit) => habit.id === habitEdit.id) : null
  const editingGoal = goalEdit ? goals.find((goal) => goal.id === goalEdit.id) : null
  const sheetOpen = habitFormOpen || goalFormOpen || Boolean(editingHabit) || Boolean(editingGoal)
  const sheetError = pageError && <p className="inline-form-error" role="alert">{pageError}</p>

  const garden = habits.length === 0 ? (
    <div className="growth-empty">
      <Sprout size={22} />
      <p>Start with one small practice you want to repeat.</p>
      <button className="primary-button" onClick={() => openCreate('habit')} type="button"><Plus size={16} /> Plant a habit</button>
    </div>
  ) : (
    <div className="garden habit-beds">
      {habits.map((habit) => {
        const log = getTodayLog(habit.id)
        const value = habitValues[habit.id] ?? String(log?.value ?? 0)
        const progress = Math.min(100, Math.round((Number(value) / Number(habit.target_value)) * 100))
        const streak = streakForHabit(habit.id, habitLogs)
        const stage = stageFor(streak)
        return (
          <article aria-label={habit.title} className={`garden-plot habit-plot${log?.completed ? ' is-watered' : ''}`} key={habit.id}>
            <div className="habit-plot-tools">
              <button className="row-icon-button" type="button" onClick={() => { closeSheets(); setHabitEdit({ id: habit.id, title: habit.title, target_value: String(habit.target_value), unit: habit.unit, goal_id: habit.goal_id || '' }) }} aria-label={`Edit habit ${habit.title}`}><Pencil size={14} /></button>
              <button className="row-icon-button" type="button" onClick={() => handleHabitDelete(habit)} aria-label={`Delete habit ${habit.title}`}><Trash2 size={15} /></button>
            </div>
            <Plant stage={stage} />
            <strong>{habit.title}</strong>
            <span>{stageLabel(stage)} · {streak} {streak === 1 ? 'day' : 'days'}</span>
            {log?.completed && <span className="garden-watered"><Check size={11} strokeWidth={2.6} /> Watered today</span>}
            <div className="goal-progress" title={`${progress}% of today's target`}><span style={{ width: `${progress}%` }} /></div>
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
                <span title={`Target: ${habit.target_value} ${habit.unit}`}>/ {habit.target_value} {habit.unit}</span>
              </label>
              <button className="secondary-button" disabled={saving} onClick={() => saveHabitProgress(habit)} type="button" aria-label={`Save today's progress for ${habit.title}`}>
                <Check size={15} />
              </button>
            </div>
          </article>
        )
      })}
    </div>
  )

  const journey = goals.length === 0 ? (
    <div className="growth-empty">
      <Mountain size={22} />
      <p>Choose one meaningful outcome to work toward.</p>
      <button className="primary-button" onClick={() => openCreate('goal')} type="button"><Plus size={16} /> Set a goal</button>
    </div>
  ) : (
    <div className="growth-goal-list goal-journeys">
      {goals.map((goal) => {
        const draft = goalDrafts[goal.id] ?? { progress: goal.progress, status: goal.status }
        const changed = draft.progress !== goal.progress || draft.status !== goal.status
        return (
          <article aria-label={goal.title} className={`growth-goal goal-journey is-${draft.status}`} key={goal.id}>
            <div className="growth-goal-heading">
              <span className="goal-icon"><Target size={17} /></span>
              <div>
                <strong>{goal.title}</strong>
                <span>{goal.target_date ? `Target · ${formatDate(goal.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'No target date'}</span>
              </div>
              <strong className="goal-journey-percent">{draft.progress}%</strong>
              <button className="row-icon-button" type="button" onClick={() => { closeSheets(); setGoalEdit({ id: goal.id, title: goal.title, description: goal.description || '', target_date: goal.target_date || '' }) }} aria-label={`Edit goal ${goal.title}`}><Pencil size={14} /></button>
              <button className="row-icon-button" type="button" onClick={() => handleGoalDelete(goal)} aria-label={`Delete goal ${goal.title}`}><Trash2 size={15} /></button>
            </div>
            {goal.description && <p className="goal-description">{goal.description}</p>}
            <div className="goal-journey-track">
            <TrailPath
              complete={draft.status === 'completed'}
              onChange={(progress) => setGoalDrafts((current) => ({ ...current, [goal.id]: { ...draft, progress } }))}
              progress={draft.progress}
              title={goal.title}
            />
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
              <button className={changed ? 'primary-button' : 'secondary-button'} disabled={saving} onClick={() => saveGoal(goal)} type="button">Save goal</button>
            </div>
            </div>
          </article>
        )
      })}
    </div>
  )

  const tabs = [
    { id: 'habits', label: 'Habits', icon: <Sprout size={15} />, count: habits.length },
    { id: 'goals', label: 'Goals', icon: <Mountain size={15} />, count: activeGoals },
    ...(narrow ? [{ id: 'rhythm', label: 'Rhythm' }] : []),
  ]

  return (
    <ScreenPage className="growth-page">
      <ScreenHeader
        actions={(
          <>
            <Badge tone="streak"><Flame size={12} /> {completedHabits} of {habits.length} watered</Badge>
            <button className="secondary-button" onClick={() => openCreate('habit')} type="button"><Sprout size={15} /> Habit</button>
            <button className="primary-button" onClick={() => openCreate('goal')} type="button"><Target size={15} /> Goal</button>
          </>
        )}
        className="growth-heading"
        eyebrow="Growth"
        icon={<Flame size={14} />}
        subtitle="Build consistency through small, trackable actions."
        title="Growth & habits"
      />
      {pageError && !sheetOpen && <p className="form-message form-message-error" role="alert">{pageError}</p>}

      <div className="screen-body growth-layout">
        <section className="screen-card growth-main" aria-label="Habits and goals">
          <ScreenTabs idBase={tabsId} label="Show" onChange={setPanel} tabs={tabs} value={activePanel} />
          <ScreenPanel id="habits" idBase={tabsId} value={activePanel}>
            <ScrollArea className="growth-scroll is-capped" label="Habit garden">{garden}</ScrollArea>
          </ScreenPanel>
          <ScreenPanel id="goals" idBase={tabsId} value={activePanel}>
            <ScrollArea className="growth-scroll is-capped" label="Goal journeys">{journey}</ScrollArea>
          </ScreenPanel>
          {narrow && (
            <ScreenPanel id="rhythm" idBase={tabsId} value={activePanel}>
              <ScrollArea className="growth-scroll is-capped" label="Consistency"><HabitHeatmap habits={habits} logs={habitLogs} /></ScrollArea>
            </ScreenPanel>
          )}
        </section>
        {!narrow && (
          <aside className="growth-side">
            <HabitHeatmap habits={habits} logs={habitLogs} />
            <dl className="growth-stats">
              <div className="growth-stat"><dt>Blooming</dt><dd>{habits.filter((habit) => stageFor(streakForHabit(habit.id, habitLogs)) === 3).length}</dd></div>
              <div className="growth-stat"><dt>Watered today</dt><dd>{completedHabits} / {habits.length}</dd></div>
              <div className="growth-stat"><dt>Active goals</dt><dd>{activeGoals}</dd></div>
              <div className="growth-stat"><dt>Goals reached</dt><dd>{goals.filter((goal) => goal.status === 'completed').length}</dd></div>
            </dl>
          </aside>
        )}
      </div>

      {habitFormOpen && (
        <BottomSheet icon={<Sprout size={18} />} onClose={closeSheets} title="Plant a habit">
          {sheetError}
          <form className="productivity-form" onSubmit={handleHabitSubmit}>
            <label className="field-wide">
              <span>Habit name</span>
              <input data-autofocus maxLength={120} onChange={(event) => setHabitTitle(event.target.value)} placeholder="e.g. Morning walk" required value={habitTitle} />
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
        </BottomSheet>
      )}

      {editingHabit && (
        <BottomSheet icon={<Pencil size={17} />} onClose={closeSheets} title="Edit habit">
          {sheetError}
          <form className="productivity-form" onSubmit={(event) => handleHabitEditSubmit(event, editingHabit)}>
            <label className="field-wide">
              <span>Habit name</span>
              <input data-autofocus maxLength={120} onChange={(event) => setHabitEdit((current) => ({ ...current, title: event.target.value }))} required value={habitEdit.title} />
            </label>
            <label>
              <span>Daily target</span>
              <input min="0.01" onChange={(event) => setHabitEdit((current) => ({ ...current, target_value: event.target.value }))} required step="any" type="number" value={habitEdit.target_value} />
            </label>
            <label>
              <span>Unit</span>
              <input maxLength={32} onChange={(event) => setHabitEdit((current) => ({ ...current, unit: event.target.value }))} required value={habitEdit.unit} />
            </label>
            <GoalLinkSelect goals={goals} onChange={(value) => setHabitEdit((current) => ({ ...current, goal_id: value }))} value={habitEdit.goal_id} />
            <button className="primary-button" disabled={saving} type="submit"><Save size={14} /> Save changes</button>
            <button className="secondary-button" onClick={closeSheets} type="button">Cancel</button>
          </form>
        </BottomSheet>
      )}

      {goalFormOpen && (
        <BottomSheet icon={<Target size={18} />} onClose={closeSheets} title="Set a goal">
          {sheetError}
          <form className="productivity-form" onSubmit={handleGoalSubmit}>
            <label className="field-wide">
              <span>Goal title</span>
              <input data-autofocus maxLength={120} onChange={(event) => setGoalTitle(event.target.value)} placeholder="What do you want to make happen?" required value={goalTitle} />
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
        </BottomSheet>
      )}

      {editingGoal && (
        <BottomSheet icon={<Pencil size={17} />} onClose={closeSheets} title="Edit goal">
          {sheetError}
          <form className="productivity-form" onSubmit={(event) => handleGoalEditSubmit(event, editingGoal)}>
            <label className="field-wide">
              <span>Goal title</span>
              <input data-autofocus maxLength={120} onChange={(event) => setGoalEdit((current) => ({ ...current, title: event.target.value }))} required value={goalEdit.title} />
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
            <button className="secondary-button" onClick={closeSheets} type="button">Cancel</button>
          </form>
        </BottomSheet>
      )}
    </ScreenPage>
  )
}
