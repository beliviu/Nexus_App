import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CalendarPlus, Check, Clock3, ListPlus, Pencil, Plus, Repeat, Save, Trash2, Wand2 } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ScreenHeader, ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useTabsId } from '../../../components/layout/OneScreen.jsx'
import Badge from '../../../components/ui/Badge.jsx'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import GoalLinkSelect from '../../../components/ui/GoalLinkSelect.jsx'
import CalendarView from '../components/CalendarView.jsx'
import { formatClock, formatDate, getLocalDateKey, overlaps, toDateTimeLocalValue } from '../../../lib/dateUtils.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import NowCard from '../../today/NowCard.jsx'
import PlanDayDialog from '../../today/PlanDayDialog.jsx'

function timeOnDate(dateKey, hour, minute = 0) {
  const date = new Date(`${dateKey}T00:00:00`)
  date.setHours(hour, minute, 0, 0)
  return toDateTimeLocalValue(date)
}

export default function PlannerPage() {
  const {
    tasks,
    schedules,
    goals,
    loading,
    saving,
    createTask,
    toggleTask,
    updateTask,
    removeTask,
    createSchedule,
    updateSchedule,
    removeSchedule,
    removeScheduleSeries,
    refresh,
  } = useProductivity()
  const [selectedDate, setSelectedDate] = useState(getLocalDateKey)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDate, setTaskDate] = useState(() => timeOnDate(getLocalDateKey(), 10))
  const [taskPriority, setTaskPriority] = useState('medium')
  const [taskGoalId, setTaskGoalId] = useState('')
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [taskEditDraft, setTaskEditDraft] = useState(null)
  const [eventTitle, setEventTitle] = useState('')
  const [eventDescription, setEventDescription] = useState('')
  const [eventGoalId, setEventGoalId] = useState('')
  const [eventStart, setEventStart] = useState(() => timeOnDate(getLocalDateKey(), 13))
  const [eventEnd, setEventEnd] = useState(() => timeOnDate(getLocalDateKey(), 13, 30))
  const [allowConflict, setAllowConflict] = useState(false)
  const [editingScheduleId, setEditingScheduleId] = useState(null)
  const [scheduleEditDraft, setScheduleEditDraft] = useState(null)
  const [pageError, setPageError] = useState('')
  const [repeatWeeks, setRepeatWeeks] = useState('1')
  const [seriesDelete, setSeriesDelete] = useState(null)
  // Adding and editing happen in a sheet so the planner stays one screen.
  const [taskFormOpen, setTaskFormOpen] = useState(false)
  const [eventFormOpen, setEventFormOpen] = useState(false)
  // The calendar gets the whole width; tasks and blocks are tabs beside it.
  const [panel, setPanel] = useState('calendar')
  const [planning, setPlanning] = useState(false)
  const tabsId = useTabsId('planner')

  const location = useLocation()
  const navigate = useNavigate()

  function selectDate(dateKey) {
    setSelectedDate(dateKey)
    setTaskDate(timeOnDate(dateKey, 10))
    setEventStart(timeOnDate(dateKey, 13))
    setEventEnd(timeOnDate(dateKey, 13, 30))
  }

  // Search results and reminders link here with ?date=YYYY-MM-DD.
  useEffect(() => {
    const linkedDate = new URLSearchParams(location.search).get('date')
    if (/^\d{4}-\d{2}-\d{2}$/.test(linkedDate ?? '') && !Number.isNaN(Date.parse(linkedDate))) {
      selectDate(linkedDate)
    }
    // Quick actions on Home link here with ?new=task or ?new=event.
    const requested = new URLSearchParams(location.search).get('new')
    if (requested === 'event') openSheet('event')
    if (requested === 'task') openSheet('task')
  }, [location.key])

  // The morning reminder links here with ?plan=1. Fetch first, so the plan is
  // built on what is on the calendar now rather than on the saved copy.
  useEffect(() => {
    if (loading || new URLSearchParams(location.search).get('plan') !== '1') return
    refresh({ quiet: true }).finally(() => {
      setPlanning(true)
      navigate(location.pathname, { replace: true })
    })
  }, [location.key, loading])

  // One sheet at a time: adding a task, adding an event, or editing either.
  function closeSheets() {
    setTaskFormOpen(false)
    setEventFormOpen(false)
    setEditingTaskId(null)
    setTaskEditDraft(null)
    setEditingScheduleId(null)
    setScheduleEditDraft(null)
    setAllowConflict(false)
    setPageError('')
  }

  function openSheet(kind) {
    closeSheets()
    if (kind === 'task') setTaskFormOpen(true)
    else setEventFormOpen(true)
  }

  const dayTasks = useMemo(() => tasks.filter((task) => {
    if (!task.due_at) return !task.completed
    const taskDateKey = getLocalDateKey(new Date(task.due_at))
    return taskDateKey === selectedDate || (taskDateKey < selectedDate && !task.completed)
  }).sort((left, right) => {
    if (!left.due_at && !right.due_at) return 0
    if (!left.due_at) return 1
    if (!right.due_at) return -1
    return new Date(left.due_at) - new Date(right.due_at)
  }), [tasks, selectedDate])

  const daySchedules = useMemo(() => schedules
    .filter((event) => getLocalDateKey(new Date(event.starts_at)) === selectedDate)
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at)),
  [schedules, selectedDate])
  const conflictingScheduleIds = new Set()
  daySchedules.forEach((event, index) => {
    daySchedules.slice(index + 1).forEach((otherEvent) => {
      if (overlaps(event.starts_at, event.ends_at, otherEvent.starts_at, otherEvent.ends_at)) {
        conflictingScheduleIds.add(event.id)
        conflictingScheduleIds.add(otherEvent.id)
      }
    })
  })

  const formDate = eventStart ? getLocalDateKey(new Date(eventStart)) : selectedDate
  const formConflicts = schedules.filter((event) =>
    getLocalDateKey(new Date(event.starts_at)) === formDate
    && overlaps(eventStart, eventEnd, event.starts_at, event.ends_at),
  )

  async function handleTaskSubmit(event) {
    event.preventDefault()
    setPageError('')
    try {
      await createTask({
        title: taskTitle,
        due_at: taskDate ? new Date(taskDate).toISOString() : null,
        priority: taskPriority,
        goal_id: taskGoalId || null,
      })
      if (taskDate) setSelectedDate(getLocalDateKey(new Date(taskDate)))
      setTaskTitle('')
      setTaskGoalId('')
      setTaskFormOpen(false)
      setPanel('tasks')
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleScheduleSubmit(event) {
    event.preventDefault()
    setPageError('')
    if (formConflicts.length && !allowConflict) {
      setPageError('This block overlaps an existing event. Review the conflict or confirm that you want to schedule anyway.')
      return
    }
    try {
      await createSchedule({
        title: eventTitle,
        description: eventDescription,
        starts_at: new Date(eventStart).toISOString(),
        ends_at: new Date(eventEnd).toISOString(),
        repeat_weeks: Number(repeatWeeks),
        goal_id: eventGoalId || null,
      })
      setRepeatWeeks('1')
      setSelectedDate(getLocalDateKey(new Date(eventStart)))
      setEventTitle('')
      setEventDescription('')
      setEventGoalId('')
      setAllowConflict(false)
      const nextDate = getLocalDateKey(new Date(eventStart))
      setEventStart(timeOnDate(nextDate, 13))
      setEventEnd(timeOnDate(nextDate, 13, 30))
      setEventFormOpen(false)
      setPanel('schedule')
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleToggleTask(task) {
    setPageError('')
    try {
      await toggleTask(task)
    } catch (error) {
      setPageError(error.message)
    }
  }

  function startTaskEdit(task) {
    closeSheets()
    setEditingTaskId(task.id)
    setTaskEditDraft({
      title: task.title,
      description: task.description || '',
      due_at: task.due_at ? toDateTimeLocalValue(new Date(task.due_at)) : '',
      priority: task.priority,
      goal_id: task.goal_id || '',
    })
  }

  async function handleTaskEditSubmit(event, task) {
    event.preventDefault()
    setPageError('')
    try {
      await updateTask(task.id, {
        ...taskEditDraft,
        due_at: taskEditDraft.due_at ? new Date(taskEditDraft.due_at).toISOString() : null,
        completed: task.completed,
      })
      if (taskEditDraft.due_at) setSelectedDate(getLocalDateKey(new Date(taskEditDraft.due_at)))
      setEditingTaskId(null)
      setTaskEditDraft(null)
    } catch (error) {
      setPageError(error.message)
    }
  }

  function startScheduleEdit(event) {
    closeSheets()
    setEditingScheduleId(event.id)
    setScheduleEditDraft({
      title: event.title,
      description: event.description || '',
      starts_at: toDateTimeLocalValue(new Date(event.starts_at)),
      ends_at: toDateTimeLocalValue(new Date(event.ends_at)),
      goal_id: event.goal_id || '',
    })
    setAllowConflict(false)
  }

  const scheduleEditConflicts = editingScheduleId && scheduleEditDraft
    ? schedules.filter((event) =>
        event.id !== editingScheduleId
        && getLocalDateKey(new Date(event.starts_at)) === getLocalDateKey(new Date(scheduleEditDraft.starts_at))
        && overlaps(scheduleEditDraft.starts_at, scheduleEditDraft.ends_at, event.starts_at, event.ends_at),
      )
    : []

  async function handleScheduleEditSubmit(event) {
    event.preventDefault()
    setPageError('')
    if (scheduleEditConflicts.length && !allowConflict) {
      setPageError('This edit overlaps another event. Review the conflict or confirm that you want to save anyway.')
      return
    }
    try {
      await updateSchedule(editingScheduleId, {
        ...scheduleEditDraft,
        starts_at: new Date(scheduleEditDraft.starts_at).toISOString(),
        ends_at: new Date(scheduleEditDraft.ends_at).toISOString(),
        goal_id: scheduleEditDraft.goal_id || null,
      })
      setSelectedDate(getLocalDateKey(new Date(scheduleEditDraft.starts_at)))
      setEditingScheduleId(null)
      setScheduleEditDraft(null)
      setAllowConflict(false)
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleDeleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return
    setPageError('')
    try {
      await removeTask(task.id)
    } catch (error) {
      setPageError(error.message)
    }
  }

  async function handleDeleteSchedule(event) {
    // Weekly events ask which occurrences to remove instead.
    if (event.series_id) {
      setSeriesDelete(event.id)
      return
    }
    if (!window.confirm(`Delete “${event.title}” from your schedule?`)) return
    await runScheduleDelete(() => removeSchedule(event.id))
  }

  async function runScheduleDelete(remove) {
    setPageError('')
    try {
      await remove()
      setSeriesDelete(null)
    } catch (error) {
      setPageError(error.message)
    }
  }

  function pickCalendarSlot(dateKey, hour) {
    selectDate(dateKey)
    openSheet('event')
    setEventStart(timeOnDate(dateKey, hour))
    setEventEnd(timeOnDate(dateKey, hour + 1))
  }

  function openEventFromCalendar(event) {
    selectDate(getLocalDateKey(new Date(event.starts_at)))
    startScheduleEdit(event)
  }

  if (loading) return <div className="page-loading" role="status">Loading your planner…</div>

  const dayLabel = formatDate(`${selectedDate}T12:00:00`, { weekday: 'long', month: 'long', day: 'numeric' })
  const openCount = dayTasks.filter((task) => !task.completed).length
  const editingTask = editingTaskId ? tasks.find((task) => task.id === editingTaskId) : null
  const sheetError = pageError && <p className="inline-form-error" role="alert">{pageError}</p>

  const calendar = (
    <CalendarView
      onOpenEvent={openEventFromCalendar}
      onPickSlot={pickCalendarSlot}
      onSelectDate={selectDate}
      schedules={schedules}
      selectedDate={selectedDate}
      tasks={tasks}
    />
  )

  const taskList = dayTasks.length === 0 ? (
    <p className="empty-copy">Nothing due on this day. Use “Task” to add one.</p>
  ) : (
    <div className="management-list">
      {dayTasks.map((task) => (
        <div className={`management-row${task.completed ? ' is-complete' : ''}`} key={task.id}>
          <button className={`task-check${task.completed ? ' task-check-complete' : ''}`} type="button" onClick={() => handleToggleTask(task)} aria-label={`${task.completed ? 'Mark incomplete' : 'Complete'} ${task.title}`} aria-pressed={task.completed}>
            {task.completed && <Check size={13} />}
          </button>
          <div className="management-copy">
            <strong>{task.title}</strong>
            <span>
              <Clock3 size={12} /> {task.due_at ? formatClock(task.due_at) : 'Unscheduled'}
              {task.due_at && getLocalDateKey(new Date(task.due_at)) < selectedDate && <span className="carry-label">from {formatDate(task.due_at, { month: 'short', day: 'numeric' })}</span>}
              <span className={`priority-label priority-text-${task.priority}`}>{task.priority}</span>
            </span>
          </div>
          {task.goal_id && <Badge tone="demo">{goals.find((goal) => goal.id === task.goal_id)?.title || 'Goal'}</Badge>}
          <button className="row-icon-button" type="button" onClick={() => startTaskEdit(task)} aria-label={`Edit ${task.title}`}><Pencil size={14} /></button>
          <button className="row-icon-button" type="button" onClick={() => handleDeleteTask(task)} aria-label={`Delete ${task.title}`}><Trash2 size={15} /></button>
        </div>
      ))}
    </div>
  )

  const scheduleList = daySchedules.length === 0 ? (
    <p className="empty-copy">Your calendar is open. Use “Event” or tap an empty hour to block out time.</p>
  ) : (
    <div className="management-list">
      {daySchedules.map((event) => (
        <div className="management-row schedule-management-row" id={`schedule-row-${event.id}`} key={event.id}>
          {seriesDelete === event.id ? (
            <div className="series-delete" role="group" aria-label={`Delete ${event.title}`}>
              <span>“{event.title}” repeats weekly. Delete which?</span>
              <button className="secondary-button" disabled={saving} onClick={() => runScheduleDelete(() => removeSchedule(event.id))} type="button">Only this one</button>
              <button className="secondary-button" disabled={saving} onClick={() => runScheduleDelete(() => removeScheduleSeries(event.series_id))} type="button">Whole series</button>
              <button className="text-button" onClick={() => setSeriesDelete(null)} type="button">Cancel</button>
            </div>
          ) : (
            <>
              <span className="schedule-marker marker-mint" />
              <div className="management-copy">
                <strong>{event.title}{event.series_id && <Repeat size={12} aria-label="Repeats weekly" />}</strong>
                <span><Clock3 size={12} /> {formatClock(event.starts_at)} – {formatClock(event.ends_at)} {event.description && `· ${event.description}`}</span>
              </div>
              {conflictingScheduleIds.has(event.id) && <Badge tone="warning">Overlap</Badge>}
              <button className="row-icon-button" type="button" onClick={() => startScheduleEdit(event)} aria-label={`Edit ${event.title}`}><Pencil size={14} /></button>
              <button className="row-icon-button" type="button" onClick={() => handleDeleteSchedule(event)} aria-label={`Delete ${event.title}`}><Trash2 size={15} /></button>
            </>
          )}
        </div>
      ))}
    </div>
  )

  const tabs = [
    { id: 'calendar', label: 'Calendar' },
    { id: 'tasks', label: 'Tasks', count: openCount },
    { id: 'schedule', label: 'Schedule', count: daySchedules.length },
  ]

  return (
    <ScreenPage className="planner-page">
      <ScreenHeader
        actions={(
          <>
            <label className="planner-date-tools">
              <span className="sr-only">Choose planner date</span>
              <input
                aria-label="Choose planner date"
                onChange={(event) => { if (event.target.value) selectDate(event.target.value) }}
                type="date"
                value={selectedDate}
              />
            </label>
            <button className="secondary-button" onClick={() => setPlanning(true)} type="button"><Wand2 size={16} /> Plan</button>
            <button className="secondary-button" onClick={() => openSheet('task')} type="button"><ListPlus size={16} /> Task</button>
            <button className="primary-button" onClick={() => openSheet('event')} type="button"><CalendarPlus size={16} /> Event</button>
          </>
        )}
        className="planner-heading"
        eyebrow="Planner"
        icon={<CalendarDays size={14} />}
        subtitle={`${dayLabel} · ${openCount} open ${openCount === 1 ? 'task' : 'tasks'}`}
        title="Daily planner"
      />
      {pageError && !taskFormOpen && !eventFormOpen && !editingTaskId && !editingScheduleId && (
        <p className="form-message form-message-error" role="alert">{pageError}</p>
      )}

      <NowCard onPlan={() => setPlanning(true)} />

      <div className="screen-body planner-layout">
        <section className="screen-card planner-day" aria-label={`Plan for ${dayLabel}`}>
          <ScreenTabs idBase={tabsId} label="Day plan" onChange={setPanel} tabs={tabs} value={panel} />
          <ScreenPanel className="planner-calendar" id="calendar" idBase={tabsId} value={panel}>
            {calendar}
          </ScreenPanel>
          <ScreenPanel id="tasks" idBase={tabsId} value={panel}>
            <ScrollArea className="planner-scroll is-capped" label={`Tasks for ${dayLabel}`}>{taskList}</ScrollArea>
          </ScreenPanel>
          <ScreenPanel id="schedule" idBase={tabsId} value={panel}>
            <ScrollArea className="planner-scroll is-capped" label={`Schedule for ${dayLabel}`}>{scheduleList}</ScrollArea>
          </ScreenPanel>
        </section>
      </div>

      {planning && <PlanDayDialog onClose={() => setPlanning(false)} />}

      {taskFormOpen && (
        <BottomSheet icon={<ListPlus size={18} />} onClose={closeSheets} title="Add a task">
          {sheetError}
          <form className="productivity-form" onSubmit={handleTaskSubmit}>
            <label className="field-wide">
              <span>Task title</span>
              <input data-autofocus maxLength={200} onChange={(event) => setTaskTitle(event.target.value)} placeholder="What needs to get done?" required value={taskTitle} />
            </label>
            <label>
              <span>Due date & time</span>
              <input onChange={(event) => setTaskDate(event.target.value)} type="datetime-local" value={taskDate} />
            </label>
            <label>
              <span>Priority</span>
              <select onChange={(event) => setTaskPriority(event.target.value)} value={taskPriority}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            {goals.length > 0 && (
              <label className="field-wide">
                <span>Linked goal (optional)</span>
                <select onChange={(event) => setTaskGoalId(event.target.value)} value={taskGoalId}>
                  <option value="">No linked goal</option>
                  {goals.filter((goal) => goal.status === 'active').map((goal) => (
                    <option key={goal.id} value={goal.id}>{goal.title}</option>
                  ))}
                </select>
              </label>
            )}
            <button className="primary-button field-wide" disabled={saving} type="submit">
              <Plus size={16} /> {saving ? 'Saving…' : 'Add task'}
            </button>
          </form>
        </BottomSheet>
      )}

      {editingTask && taskEditDraft && (
        <BottomSheet icon={<Pencil size={17} />} onClose={closeSheets} title="Edit task">
          {sheetError}
          <form className="productivity-form" onSubmit={(event) => handleTaskEditSubmit(event, editingTask)}>
            <label className="field-wide">
              <span>Task title</span>
              <input data-autofocus maxLength={200} onChange={(event) => setTaskEditDraft((current) => ({ ...current, title: event.target.value }))} required value={taskEditDraft.title} />
            </label>
            <label>
              <span>Due date & time</span>
              <input onChange={(event) => setTaskEditDraft((current) => ({ ...current, due_at: event.target.value }))} type="datetime-local" value={taskEditDraft.due_at} />
            </label>
            <label>
              <span>Priority</span>
              <select onChange={(event) => setTaskEditDraft((current) => ({ ...current, priority: event.target.value }))} value={taskEditDraft.priority}>
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
              </select>
            </label>
            <GoalLinkSelect goals={goals} onChange={(value) => setTaskEditDraft((current) => ({ ...current, goal_id: value }))} value={taskEditDraft.goal_id} />
            <button className="primary-button" disabled={saving} type="submit"><Save size={15} /> Save changes</button>
            <button className="secondary-button" onClick={closeSheets} type="button">Cancel</button>
          </form>
        </BottomSheet>
      )}

      {eventFormOpen && (
        <BottomSheet icon={<CalendarPlus size={18} />} onClose={closeSheets} title="Add to your schedule">
          {sheetError}
          <form className="productivity-form" onSubmit={handleScheduleSubmit}>
            <label className="field-wide">
              <span>Event title</span>
              <input data-autofocus maxLength={160} onChange={(event) => setEventTitle(event.target.value)} placeholder="Study block, meeting…" required value={eventTitle} />
            </label>
            <label className="field-wide">
              <span>Notes (optional)</span>
              <input maxLength={2000} onChange={(event) => setEventDescription(event.target.value)} placeholder="Add a little context" value={eventDescription} />
            </label>
            <label>
              <span>Starts</span>
              <input onChange={(event) => setEventStart(event.target.value)} required type="datetime-local" value={eventStart} />
            </label>
            <label>
              <span>Ends</span>
              <input onChange={(event) => setEventEnd(event.target.value)} required type="datetime-local" value={eventEnd} />
            </label>
            <GoalLinkSelect goals={goals} onChange={setEventGoalId} value={eventGoalId} />
            <label className="field-wide">
              <span>Repeat</span>
              <select onChange={(event) => setRepeatWeeks(event.target.value)} value={repeatWeeks}>
                <option value="1">Does not repeat</option>
                <option value="4">Weekly for 4 weeks</option>
                <option value="8">Weekly for 8 weeks</option>
                <option value="14">Weekly for 14 weeks (one semester)</option>
                <option value="16">Weekly for 16 weeks</option>
              </select>
            </label>
            {formConflicts.length > 0 && (
              <div className="conflict-notice field-wide" role="status">
                <strong>Time conflict</strong>
                <span>Overlaps {formConflicts.map((item) => item.title).join(', ')}.</span>
                <label className="conflict-confirm">
                  <input checked={allowConflict} onChange={(event) => setAllowConflict(event.target.checked)} type="checkbox" />
                  Save this block anyway
                </label>
              </div>
            )}
            <button className="primary-button field-wide" disabled={saving} type="submit">
              <Plus size={16} /> {saving ? 'Saving…' : 'Add schedule block'}
            </button>
          </form>
        </BottomSheet>
      )}

      {editingScheduleId && scheduleEditDraft && (
        <BottomSheet icon={<Pencil size={17} />} onClose={closeSheets} title="Edit schedule block">
          {sheetError}
          <form className="productivity-form" onSubmit={handleScheduleEditSubmit}>
            <label className="field-wide">
              <span>Event title</span>
              <input data-autofocus maxLength={160} onChange={(change) => setScheduleEditDraft((current) => ({ ...current, title: change.target.value }))} required value={scheduleEditDraft.title} />
            </label>
            <label className="field-wide">
              <span>Notes (optional)</span>
              <input maxLength={2000} onChange={(change) => setScheduleEditDraft((current) => ({ ...current, description: change.target.value }))} value={scheduleEditDraft.description} />
            </label>
            <label>
              <span>Starts</span>
              <input onChange={(change) => setScheduleEditDraft((current) => ({ ...current, starts_at: change.target.value }))} required type="datetime-local" value={scheduleEditDraft.starts_at} />
            </label>
            <label>
              <span>Ends</span>
              <input onChange={(change) => setScheduleEditDraft((current) => ({ ...current, ends_at: change.target.value }))} required type="datetime-local" value={scheduleEditDraft.ends_at} />
            </label>
            <GoalLinkSelect goals={goals} onChange={(value) => setScheduleEditDraft((current) => ({ ...current, goal_id: value }))} value={scheduleEditDraft.goal_id} />
            {scheduleEditConflicts.length > 0 && (
              <div className="conflict-notice field-wide" role="status">
                <span>Overlaps {scheduleEditConflicts.map((item) => item.title).join(', ')}.</span>
                <label className="conflict-confirm"><input checked={allowConflict} onChange={(change) => setAllowConflict(change.target.checked)} type="checkbox" /> Save anyway</label>
              </div>
            )}
            <button className="primary-button" disabled={saving} type="submit"><Save size={15} /> Save changes</button>
            <button className="secondary-button" onClick={closeSheets} type="button">Cancel</button>
          </form>
        </BottomSheet>
      )}
    </ScreenPage>
  )
}
