import { useMemo } from 'react'
import { ArrowDownRight, CalendarClock, CheckCheck, Sun, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import DailyFocus from '../components/DailyFocus.jsx'
import GoalCard from '../components/GoalCard.jsx'
import HabitOverview from '../components/HabitOverview.jsx'
import ScheduleCard from '../components/ScheduleCard.jsx'
import TodayTasks from '../components/TodayTasks.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { formatClock, getLocalDateKey } from '../../../lib/dateUtils.js'

const habitIconRules = [
  ['water', /\b(water|hydrate|liters?|litres?|air|minum)\b/i],
  ['reading', /\b(read|reading|books?|pages?|baca|buku)\b/i],
  ['movement', /\b(move|walk|run|gym|workout|exercise|steps?|olahraga|jalan|lari)\b/i],
]

function getHabitIcon(habit) {
  const text = `${habit.title} ${habit.unit}`
  return habitIconRules.find(([, pattern]) => pattern.test(text))?.[0] ?? 'generic'
}

function compareDueDate(left, right) {
  if (!left.due_at) return right.due_at ? 1 : 0
  if (!right.due_at) return -1
  return new Date(left.due_at) - new Date(right.due_at)
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function DashboardPage() {
  const {
    tasks,
    schedules,
    habits,
    habit_logs: habitLogs,
    goals,
    loading,
    mode,
    createTask,
    toggleTask,
    saveHabitLog,
  } = useProductivity()
  const { user } = useAuth()
  const today = getLocalDateKey()
  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Alex'
  const todayTasks = useMemo(() => tasks
    .filter((task) => {
      if (!task.due_at) return !task.completed
      const taskDate = getLocalDateKey(new Date(task.due_at))
      return taskDate === today || (taskDate < today && !task.completed)
    })
    .sort(compareDueDate)
    .map((task) => ({
      ...task,
      done: task.completed,
      time: formatClock(task.due_at),
    })), [tasks, today])
  const todaySchedules = schedules
    .filter((event) => getLocalDateKey(new Date(event.starts_at)) === today)
    .sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at))
    .map((event) => ({
      ...event,
      time: formatClock(event.starts_at),
      detail: `${formatClock(event.starts_at)} – ${formatClock(event.ends_at)}`,
      color: 'mint',
    }))
  const todayHabits = habits.map((habit) => {
    const log = habitLogs.find((entry) => entry.habit_id === habit.id && entry.log_date === today)
    const value = Number(log?.value ?? 0)
    return {
      ...habit,
      done: Boolean(log?.completed),
      progress: Math.min(100, Math.round((value / Number(habit.target_value)) * 100)),
      detail: `${value} / ${habit.target_value} ${habit.unit}`,
      icon: getHabitIcon(habit),
    }
  })
  const activeGoal = goals.find((goal) => goal.status === 'active')
  const completedTasks = todayTasks.filter((task) => task.done).length
  const completeHabits = todayHabits.filter((habit) => habit.done).length

  async function addTask(title) {
    await createTask({ title, priority: 'medium' })
  }

  async function toggleTaskById(taskId) {
    const task = tasks.find((item) => item.id === taskId)
    if (task) await toggleTask(task)
  }

  async function toggleHabit(habitId) {
    const habit = habits.find((item) => item.id === habitId)
    const log = habitLogs.find((entry) => entry.habit_id === habitId && entry.log_date === today)
    if (!habit) return
    const completed = !log?.completed
    await saveHabitLog({
      habit_id: habit.id,
      log_date: today,
      value: completed ? Number(habit.target_value) : 0,
      completed,
    })
  }

  if (loading) return <div className="page-loading" role="status">Loading your day…</div>

  return (
    <div className="dashboard-page">
      <div className={`demo-notice${mode === 'supabase' ? ' connected-notice' : ''}`}>
        <span className="demo-notice-dot" />
        {mode === 'supabase'
          ? 'Supabase connected · Your data is synced to your account'
          : 'Local demo · Saved in this browser only'}
      </div>

      <section className="welcome-row">
        <div>
          <div className="welcome-eyebrow"><Sun size={15} /> YOUR PERSONAL INTELLIGENCE SYSTEM</div>
          <h1>{getGreeting()}, {displayName}<span>.</span></h1>
          <p>One step at a time. Let’s make today count.</p>
        </div>
        <div className="today-date-card">
          <span className="today-date-label">TODAY</span>
          <strong>{new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(new Date())}</strong>
          <span>{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date())}</span>
        </div>
      </section>

      <section className="stats-grid" aria-label="Today at a glance">
        <Card className="stat-card">
          <span className="stat-icon stat-icon-tasks"><CheckCheck size={17} /></span>
          <span className="stat-label">TASKS DONE</span>
          <strong>{completedTasks}<small> / {todayTasks.length}</small></strong>
          <span className="stat-footnote">For today</span>
        </Card>
        <Card className="stat-card">
          <span className="stat-icon stat-icon-time"><CalendarClock size={17} /></span>
          <span className="stat-label">SCHEDULED BLOCKS</span>
          <strong>{todaySchedules.length}</strong>
          <span className="stat-footnote">On your calendar</span>
        </Card>
        <Card className="stat-card">
          <span className="stat-icon stat-icon-habits"><Sun size={17} /></span>
          <span className="stat-label">HABITS TODAY</span>
          <strong>{completeHabits}<small> / {todayHabits.length}</small></strong>
          <span className="stat-footnote">Consistency over intensity</span>
        </Card>
        <Card className="stat-card stat-card-energy">
          <span className="stat-icon stat-icon-energy"><Target size={17} /></span>
          <span className="stat-label">ACTIVE GOALS</span>
          <strong>{goals.filter((goal) => goal.status === 'active').length}</strong>
          <span className="stat-footnote">Keep your direction in view</span>
        </Card>
      </section>

      <div className="dashboard-grid">
        <div className="dashboard-column dashboard-column-main">
          <DailyFocus tasks={todayTasks} />
          <TodayTasks tasks={todayTasks} onToggle={toggleTaskById} onAdd={addTask} />
          <ScheduleCard events={todaySchedules} />
        </div>
        <div className="dashboard-column dashboard-column-side">
          <HabitOverview habits={todayHabits} onToggle={toggleHabit} />
          <GoalCard goal={activeGoal} />
        </div>
      </div>

      <footer className="dashboard-footer">
        <span>NEXUS is growing with you.</span>
        <Link to="/planner">Plan your day <ArrowDownRight size={13} /></Link>
      </footer>
    </div>
  )
}
