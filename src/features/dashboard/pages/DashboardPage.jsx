import { useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { formatClock, getLocalDateKey } from '../../../lib/dateUtils.js'
import { habitStreak, scheduledHoursPerDay } from '../../analytics/metrics.js'
import HabitTracker from '../components/HabitTracker.jsx'
import HeroHeader from '../components/HeroHeader.jsx'
import ProgressCard from '../components/ProgressCard.jsx'
import QuickActions from '../components/QuickActions.jsx'
import ScheduleCard from '../components/ScheduleCard.jsx'
import TodayTasks from '../components/TodayTasks.jsx'
import { Zap } from 'lucide-react'
import { useCapture } from '../../capture/CaptureContext.jsx'
import TodayPanel from '../../today/TodayPanel.jsx'
import { rankTasks } from '../../today/planDay.js'
import WeeklyReview from '../../analytics/components/WeeklyReview.jsx'

function compareDueDate(left, right) {
  if (!left.due_at) return right.due_at ? 1 : 0
  if (!right.due_at) return -1
  return new Date(left.due_at) - new Date(right.due_at)
}

export default function DashboardPage() {
  const {
    tasks,
    schedules,
    habits,
    habit_logs: habitLogs,
    loading,
    createTask,
    toggleTask,
    saveHabitLog,
  } = useProductivity()
  const { user } = useAuth()
  const { world } = useOutletContext() ?? {}
  const today = getLocalDateKey()
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || ''

  const todayTasks = useMemo(() => tasks
    .filter((task) => {
      if (!task.due_at) return !task.completed
      const taskDate = getLocalDateKey(new Date(task.due_at))
      return taskDate === today || (taskDate < today && !task.completed)
    })
    .sort(compareDueDate)
    .map((task) => ({ ...task, time: task.due_at ? formatClock(task.due_at) : '' })), [tasks, today])

  const todaySchedules = schedules
    .filter((event) => getLocalDateKey(new Date(event.starts_at)) === today)
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))

  const focusTask = rankTasks(tasks)[0]?.task
  const openCapture = useCapture()

  const tasksDone = todayTasks.filter((task) => task.completed).length
  const habitsDone = habits.filter((habit) => habitLogs.some((log) =>
    log.habit_id === habit.id && log.log_date === today && log.completed)).length
  const streak = habitStreak(habitLogs)
  const plannedHours = Math.round(scheduledHoursPerDay(schedules).reduce((sum, day) => sum + day.value, 0) * 10) / 10

  async function toggleHabit(habit, dateKey) {
    const log = habitLogs.find((entry) => entry.habit_id === habit.id && entry.log_date === dateKey)
    const completed = !log?.completed
    await saveHabitLog({
      habit_id: habit.id,
      log_date: dateKey,
      value: completed ? Number(habit.target_value) : 0,
      completed,
    })
  }

  if (loading) return <div className="page-loading" role="status">Loading your day…</div>

  return (
    <div className={`dashboard-page${world && world !== 'classic' ? ' is-horizon' : ''}`}>
      <HeroHeader focusTask={focusTask} name={name} world={world} />
      <button className="capture-bar" onClick={openCapture} type="button">
        <Zap size={18} />
        <span>Quick capture: “besok jam 9 rapat, jajan 25rb”</span>
      </button>
      <TodayPanel />
      <div className="dashboard-grid">
        <ScheduleCard events={todaySchedules} />
        <ProgressCard
          done={tasksDone + habitsDone}
          total={todayTasks.length + habits.length}
          rows={[
            { label: 'Tasks completed', value: `${tasksDone} / ${todayTasks.length}`, tone: 'is-sage' },
            { label: 'Habit streak', value: `${streak} ${streak === 1 ? 'day' : 'days'}`, tone: 'is-accent' },
            { label: 'Planned, next 7 days', value: `${plannedHours} h`, tone: 'is-ink' },
          ]}
        />
        <TodayTasks
          tasks={todayTasks}
          onToggle={toggleTask}
          onAdd={(title) => createTask({ title, priority: 'medium', due_at: new Date().toISOString() })}
        />
        <HabitTracker habits={habits} logs={habitLogs} onToggle={toggleHabit} />
        <div className="dashboard-wide"><WeeklyReview /></div>
        <div className="dashboard-wide"><QuickActions /></div>
      </div>
    </div>
  )
}
