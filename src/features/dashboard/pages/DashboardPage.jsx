import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, ChevronUp, ListTodo, Sunrise, Zap } from 'lucide-react'
import { ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useTabsId } from '../../../components/layout/OneScreen.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { formatClock, getLocalDateKey } from '../../../lib/dateUtils.js'
import { habitStreak, scheduledHoursPerDay } from '../../analytics/metrics.js'
import HabitTracker from '../components/HabitTracker.jsx'
import ProgressCard from '../components/ProgressCard.jsx'
import QuickActions from '../components/QuickActions.jsx'
import ScheduleCard from '../components/ScheduleCard.jsx'
import TodayTasks from '../components/TodayTasks.jsx'
import { useCapture } from '../../capture/CaptureContext.jsx'
import TodayPanel from '../../today/TodayPanel.jsx'
import WeeklyReview from '../../analytics/components/WeeklyReview.jsx'

const tabs = [
  { id: 'today', label: 'Today', icon: <ListTodo size={16} /> },
  { id: 'progress', label: 'Progress', icon: <BarChart3 size={16} /> },
  { id: 'review', label: 'Review', icon: <Sunrise size={16} /> },
]
const tabKey = 'nexus-dashboard-tab'

function readTab() {
  try {
    const stored = window.sessionStorage.getItem(tabKey)
    return tabs.some((tab) => tab.id === stored) ? stored : 'today'
  } catch {
    return 'today'
  }
}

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
  const today = getLocalDateKey()
  const navigate = useNavigate()
  const location = useLocation()
  const tabsId = useTabsId('dashboard')
  const [tab, setTab] = useState(readTab)
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())

  function chooseTab(next) {
    setTab(next)
    try {
      window.sessionStorage.setItem(tabKey, next)
    } catch {
      // The choice still holds until the page is left.
    }
  }

  // Opened from the home screen: step back in history, so the Android back
  // button and this chevron agree. Opened directly: go to the home screen.
  function backHome() {
    if (location.state?.fromHome && window.history.state?.idx > 0) navigate(-1)
    else navigate('/')
  }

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
    <ScreenPage className="dashboard-page">
      <header className="dash-top">
        <div className="dash-title">
          <h1>Dashboard</h1>
          <span>{dateLabel}</span>
        </div>
        <button aria-label="Back to the home screen" className="dash-home" onClick={backHome} title="Home screen" type="button">
          <ChevronUp size={24} strokeWidth={1.8} />
        </button>
      </header>
      <button className="capture-bar" onClick={openCapture} type="button">
        <Zap size={18} />
        <span>Quick capture: “besok jam 9 rapat, jajan 25rb”</span>
      </button>
      <ScreenTabs className="dash-tabs" idBase={tabsId} label="Dashboard sections" onChange={chooseTab} tabs={tabs} value={tab} />
      <div className="screen-body dash-body">
        <ScreenPanel className="dash-panel" id="today" idBase={tabsId} value={tab}>
          <ScrollArea className="dash-grid dash-today">
            <div className="dash-now"><TodayPanel /></div>
            <ScheduleCard events={todaySchedules} />
            <TodayTasks
              tasks={todayTasks}
              onToggle={toggleTask}
              onAdd={(title) => createTask({ title, priority: 'medium', due_at: new Date().toISOString() })}
            />
          </ScrollArea>
        </ScreenPanel>
        <ScreenPanel className="dash-panel" id="progress" idBase={tabsId} value={tab}>
          <ScrollArea className="dash-grid dash-progress">
            <ProgressCard
              done={tasksDone + habitsDone}
              total={todayTasks.length + habits.length}
              rows={[
                { label: 'Tasks completed', value: `${tasksDone} / ${todayTasks.length}`, tone: 'is-sage' },
                { label: 'Habit streak', value: `${streak} ${streak === 1 ? 'day' : 'days'}`, tone: 'is-accent' },
                { label: 'Planned, next 7 days', value: `${plannedHours} h`, tone: 'is-ink' },
              ]}
            />
            <HabitTracker habits={habits} logs={habitLogs} onToggle={toggleHabit} />
          </ScrollArea>
        </ScreenPanel>
        <ScreenPanel className="dash-panel" id="review" idBase={tabsId} value={tab}>
          <ScrollArea className="dash-grid dash-review">
            <WeeklyReview />
          </ScrollArea>
        </ScreenPanel>
      </div>
      <QuickActions compact />
    </ScreenPage>
  )
}
