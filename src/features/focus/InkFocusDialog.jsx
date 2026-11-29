import { useEffect, useRef } from 'react'
import { Check, Clock3, Flame, Lightbulb, Pause, Play, Settings, SkipForward, Sparkle, Square, Timer, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { endMessage } from './alerts.js'
import { useFocusTimer } from './FocusContext.jsx'
import InkCanvas from './InkCanvas.jsx'
import { focusStats, formatCountdown, modes } from './timer.js'

const headings = {
  focus: { title: 'Deep Focus', line: 'Small steps. Big changes.' },
  short: { title: 'Short Break', line: 'Breathe. Let the water clear.' },
  long: { title: 'Long Break', line: 'Rest well. You earned it.' },
}

const ringRadius = 48
const ringLength = 2 * Math.PI * ringRadius

function encouragement(sessions) {
  if (sessions === 0) return ['Every session starts with a single drop.', 'Press start when you are ready.']
  if (sessions < 3) return ['You are doing great.', 'Keep going, one session at a time.']
  return [`${sessions} sessions today.`, 'Steady and calm. Remember to rest.']
}

export default function InkFocusDialog({ onClose }) {
  const focus = useFocusTimer()
  const { tasks, toggleTask } = useProductivity()
  const navigate = useNavigate()
  const dialogRef = useRef(null)
  const { state, settings, remaining, progress, finished } = focus
  const running = state.status === 'running'
  const openTasks = tasks.filter((task) => !task.completed)
  const currentTask = tasks.find((task) => task.id === state.taskId)
  const missingTask = state.taskId && !openTasks.some((task) => task.id === state.taskId)
  const stats = focusStats(state.history)
  const minutes = settings[modes[state.mode].setting]
  const [cheer, cheerDetail] = encouragement(stats.todaySessions)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  function changeMode(mode) {
    if (state.mode === mode) return
    if (state.status === 'idle' || window.confirm('Stop the current session?')) focus.switchMode(mode)
  }

  return (
    <dialog aria-label="Focus mode" className="ink-focus" onClose={onClose} ref={dialogRef}>
      <div className="ink-room" data-mode={state.mode}>
        <span className="ink-light" aria-hidden="true" />
        <span className="ink-leaves" aria-hidden="true" />

        <header className="ink-top">
          <span className="ink-brand"><Sparkle size={16} strokeWidth={1.6} /> NEXUS</span>
          <div className="ink-heading">
            <span aria-hidden="true" />
            <h2>{headings[state.mode].title}</h2>
            <p>{headings[state.mode].line}</p>
          </div>
          <div className="ink-top-actions">
            <button className="ink-icon" onClick={() => { onClose(); navigate('/settings#focus') }} type="button" aria-label="Timer settings"><Settings size={17} /></button>
            <button className="ink-icon" onClick={onClose} type="button" aria-label="Close focus mode"><X size={18} /></button>
          </div>
        </header>

        <div className="ink-modes" role="radiogroup" aria-label="Session type">
          {Object.entries(modes).map(([mode, { label }]) => (
            <button aria-checked={state.mode === mode} key={mode} onClick={() => changeMode(mode)} role="radio" type="button">{label}</button>
          ))}
        </div>

        <section className="ink-stage">
          <aside className="ink-card ink-stats" aria-label="Focus stats">
            <h3>Focus stats</h3>
            <dl>
              <div><dt><Timer size={15} /></dt><dd><strong>{stats.todaySessions}</strong><span>Sessions</span></dd></div>
              <div><dt><Clock3 size={15} /></dt><dd><strong>{stats.todayMinutes} min</strong><span>Focus time</span></dd></div>
              <div><dt><Flame size={15} /></dt><dd><strong>{stats.streak} {stats.streak === 1 ? 'day' : 'days'}</strong><span>Streak</span></dd></div>
            </dl>
          </aside>

          <div className="ink-centre">
            <div className={`ink-orb${running ? ' is-running' : ''}`}>
              <span className="ink-water" aria-hidden="true" />
              <InkCanvas
                color={settings.inkColor}
                focusSeconds={settings.focusMinutes * 60}
                inkLeft={finished === 'focus'}
                mode={state.mode}
                progress={progress}
                status={state.status}
              />
              <span className="ink-glass" aria-hidden="true" />
              <span className="ink-rim" aria-hidden="true" />
              <svg className="ink-ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r={ringRadius} />
                <circle className="is-progress" cx="50" cy="50" r={ringRadius} strokeDasharray={ringLength} strokeDashoffset={ringLength * (1 - progress)} />
              </svg>
              <div className="ink-time">
                <strong role="timer">{formatCountdown(remaining)}</strong>
                <span>{state.status === 'paused' ? 'Paused' : `${modes[state.mode].label} · ${minutes} min`}</span>
              </div>
            </div>
            <span className="ink-base" aria-hidden="true" />
          </div>

          <aside className="ink-card ink-task">
            <h3>Current task</h3>
            <div className="ink-task-row">
              <button
                aria-label={currentTask ? `Mark ${currentTask.title} ${currentTask.completed ? 'not done' : 'done'}` : 'Choose a task first'}
                aria-pressed={Boolean(currentTask?.completed)}
                className="ink-check"
                disabled={!currentTask}
                onClick={() => toggleTask(currentTask).catch((error) => window.alert(error.message))}
                type="button"
              >
                {currentTask?.completed && <Check size={13} strokeWidth={3} />}
              </button>
              <select
                aria-label="Task for this session"
                onChange={(event) => focus.chooseTask(event.target.value, openTasks.find((task) => task.id === event.target.value)?.title ?? '')}
                value={state.taskId}
              >
                <option value="">Nothing in particular</option>
                {missingTask && <option value={state.taskId}>{state.taskTitle}</option>}
                {openTasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
              </select>
            </div>
          </aside>
        </section>

        {finished && <p className="ink-finished" role="status">{endMessage(finished).title}. {endMessage(finished).body}</p>}

        <footer className="ink-bottom">
          <div className="ink-controls">
            <button className="ink-round" disabled={state.status === 'idle'} onClick={focus.reset} type="button" aria-label="Stop and reset"><Square size={15} /></button>
            <button className="ink-play" onClick={running ? focus.pause : focus.start} type="button" aria-label={running ? 'Pause' : state.status === 'paused' ? 'Resume' : 'Start'}>
              {running ? <Pause size={22} /> : <Play size={22} />}
            </button>
            <button className="ink-round" onClick={focus.skip} type="button" aria-label="Skip to next session"><SkipForward size={16} /></button>
          </div>
          <p className="ink-card ink-cheer"><Lightbulb size={16} /><span><strong>{cheer}</strong> {cheerDetail}</span></p>
        </footer>
      </div>
    </dialog>
  )
}
