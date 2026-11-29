import { useEffect, useRef } from 'react'
import { Pause, Play, RotateCcw, Settings, SkipForward, Timer, TreePine, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import useScene from '../../components/scenery/useScene.js'
import Landscape from '../../components/ui/Landscape.jsx'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { endMessage } from './alerts.js'
import { useFocusTimer } from './FocusContext.jsx'
import { focusStats, formatCountdown, modes } from './timer.js'

const maxTrees = 12

// The sun crosses the sky once per focus session; breaks happen at night.
function sessionSky(mode, progress) {
  const altitude = Math.sin(Math.PI * progress)
  if (mode !== 'focus') return { phase: 'night', body: 'moon', progress, altitude }
  const phase = progress < 0.12 ? 'dawn' : progress < 0.4 ? 'morning' : progress < 0.8 ? 'day' : 'dusk'
  return { phase, body: 'sun', progress, altitude }
}

export default function SunFocusDialog({ onClose }) {
  const focus = useFocusTimer()
  const { tasks } = useProductivity()
  const navigate = useNavigate()
  const [scene] = useScene()
  const dialogRef = useRef(null)
  const { state, settings, remaining, progress, finished } = focus
  const running = state.status === 'running'
  const openTasks = tasks.filter((task) => !task.completed)
  const stats = focusStats(state.history)
  const sky = sessionSky(state.mode, progress)
  // Keeps the chosen task listed even after it is completed.
  const missingTask = state.taskId && !openTasks.some((task) => task.id === state.taskId)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog aria-label="Focus timer" className="sheet-dialog focus-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2><Timer size={17} /> Sun timer</h2>
        <div className="focus-heading-actions">
          <button className="icon-button" onClick={() => { onClose(); navigate('/settings#focus') }} type="button" aria-label="Timer settings"><Settings size={17} /></button>
          <button className="icon-button" onClick={onClose} type="button" aria-label="Close timer"><X size={17} /></button>
        </div>
      </div>

      <div className="segmented focus-modes" role="radiogroup" aria-label="Session type">
        {Object.entries(modes).map(([mode, { label }]) => (
          <button aria-checked={state.mode === mode} key={mode} onClick={() => { if (state.mode !== mode && (state.status === 'idle' || window.confirm('Stop the current session?'))) focus.switchMode(mode) }} role="radio" type="button">
            {label}
          </button>
        ))}
      </div>

      <div className={`focus-stage${running ? ' is-running' : ''}`} data-phase={sky.phase}>
        <Landscape scene={scene} sky={sky} />
        <div className="focus-clock">
          <strong role="timer">{formatCountdown(remaining)}</strong>
          <span>{state.status === 'paused' ? 'Paused' : modes[state.mode].label}</span>
          <div className="focus-progress" aria-hidden="true"><span style={{ width: `${progress * 100}%` }} /></div>
        </div>
      </div>

      {finished && <p className="capture-reply" role="status"><strong>{endMessage(finished).title}.</strong> {endMessage(finished).body}</p>}

      <div className="focus-controls">
        <button className="focus-side-button" onClick={focus.reset} type="button" aria-label="Reset session" disabled={state.status === 'idle'}><RotateCcw size={18} /></button>
        <button className="focus-main-button" onClick={running ? focus.pause : focus.start} type="button">
          {running ? <><Pause size={20} /> Pause</> : <><Play size={20} /> {state.status === 'paused' ? 'Resume' : 'Start'}</>}
        </button>
        <button className="focus-side-button" onClick={focus.skip} type="button" aria-label="Skip to next session"><SkipForward size={18} /></button>
      </div>

      <label className="focus-task">
        <span>Working on</span>
        <select
          onChange={(event) => focus.chooseTask(event.target.value, openTasks.find((task) => task.id === event.target.value)?.title ?? '')}
          value={state.taskId}
        >
          <option value="">Nothing in particular</option>
          {missingTask && <option value={state.taskId}>{state.taskTitle}</option>}
          {openTasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>
      </label>

      <div className="focus-harvest">
        <div className="focus-trees" aria-label={`${stats.todaySessions} focus sessions today`} role="img">
          {Array.from({ length: Math.min(maxTrees, stats.todaySessions) }, (_, index) => <TreePine key={index} size={22} />)}
          {Array.from({ length: Math.max(0, settings.longEvery - stats.todaySessions) }, (_, index) => <TreePine className="is-empty" key={`empty-${index}`} size={22} />)}
          {stats.todaySessions > maxTrees && <span>+{stats.todaySessions - maxTrees}</span>}
        </div>
        <p>
          {stats.todaySessions
            ? `${stats.todaySessions} ${stats.todaySessions === 1 ? 'tree' : 'trees'} today · ${stats.todayMinutes} min focused · ${stats.weekMinutes} min this week`
            : 'Finish a focus session to plant your first tree today.'}
        </p>
      </div>
    </dialog>
  )
}
