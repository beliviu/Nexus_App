import { getLocalDateKey } from '../../lib/dateUtils.js'

const minute = 60_000
const historyLimit = 500

export const modes = {
  focus: { label: 'Focus', setting: 'focusMinutes' },
  short: { label: 'Short break', setting: 'shortMinutes' },
  long: { label: 'Long break', setting: 'longMinutes' },
}

export const settingChoices = {
  focusMinutes: [15, 20, 25, 30, 45, 50, 60, 90],
  shortMinutes: [3, 5, 10, 15],
  longMinutes: [10, 15, 20, 30],
  longEvery: [2, 3, 4, 5, 6],
  style: ['hourglass', 'sun'],
}

export const defaultSettings = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  longEvery: 4,
  autoStartBreak: false,
  autoStartFocus: false,
  sound: true,
  vibrate: true,
  notify: false,
  keepAwake: false,
  style: 'hourglass',
}

export const initialState = {
  mode: 'focus',
  status: 'idle',
  endsAt: null,
  remainingMs: null,
  totalMs: null,
  cycle: 0,
  taskId: '',
  taskTitle: '',
  history: [],
}

// Stored values are untrusted: anything unexpected falls back to the default.
export function readSettings(value) {
  const settings = { ...defaultSettings }
  Object.keys(settings).forEach((key) => {
    // The hourglass replaced the ink bowl; keep that choice for old settings.
    const stored = key === 'style' && value?.style === 'ink' ? 'hourglass' : value?.[key]
    if (settingChoices[key] ? settingChoices[key].includes(stored) : typeof stored === 'boolean') {
      settings[key] = stored
    }
  })
  return settings
}

export function readState(value) {
  const valid = value && modes[value.mode] && ['idle', 'running', 'paused'].includes(value.status)
    && (value.status !== 'running' || (Number.isFinite(value.endsAt) && Number.isFinite(value.totalMs)))
    && (value.status !== 'paused' || (Number.isFinite(value.remainingMs) && Number.isFinite(value.totalMs)))
  if (!valid) return { ...initialState }
  return { ...initialState, ...value, history: Array.isArray(value.history) ? value.history : [] }
}

function duration(mode, settings) {
  return settings[modes[mode].setting] * minute
}

export function remainingTime(state, settings, now) {
  if (state.status === 'running') return Math.max(0, state.endsAt - now)
  if (state.status === 'paused') return state.remainingMs
  return duration(state.mode, settings)
}

// 0 at the start of a session, 1 when it is over.
export function sessionProgress(state, settings, now) {
  const total = state.totalMs ?? duration(state.mode, settings)
  return Math.min(1, Math.max(0, 1 - remainingTime(state, settings, now) / total))
}

export function start(state, settings, now) {
  if (state.status === 'running') return state
  const remaining = remainingTime(state, settings, now)
  return {
    ...state,
    status: 'running',
    endsAt: now + remaining,
    remainingMs: null,
    totalMs: state.totalMs ?? duration(state.mode, settings),
  }
}

export function pause(state, settings, now) {
  if (state.status !== 'running') return state
  return { ...state, status: 'paused', remainingMs: remainingTime(state, settings, now), endsAt: null }
}

export function switchMode(state, mode) {
  return { ...state, mode, status: 'idle', endsAt: null, remainingMs: null, totalMs: null }
}

export function reset(state) {
  return switchMode(state, state.mode)
}

function followingMode(mode, cycle, settings, completed) {
  if (mode !== 'focus') return 'focus'
  return completed && cycle % settings.longEvery === 0 ? 'long' : 'short'
}

// Skipping never counts as a finished focus session.
export function skip(state, settings) {
  return switchMode(state, followingMode(state.mode, state.cycle, settings, false))
}

// Finishes at most one session per call, even after a long time away.
export function tick(state, settings, now) {
  if (state.status !== 'running' || now < state.endsAt) return { state, finished: null }
  const finished = state.mode
  const isFocus = finished === 'focus'
  const cycle = isFocus ? state.cycle + 1 : state.cycle
  const history = isFocus
    ? [...state.history, {
        date: getLocalDateKey(new Date(state.endsAt)),
        minutes: Math.round(state.totalMs / minute),
        task: state.taskTitle,
      }].slice(-historyLimit)
    : state.history
  const next = switchMode({ ...state, cycle, history }, followingMode(finished, cycle, settings, true))
  const autoStart = isFocus ? settings.autoStartBreak : settings.autoStartFocus
  return { state: autoStart ? start(next, settings, now) : next, finished }
}

export function focusStats(history, now = new Date()) {
  const today = getLocalDateKey(now)
  const weekStart = new Date(now)
  weekStart.setDate(weekStart.getDate() - 6)
  const firstDay = getLocalDateKey(weekStart)
  const todays = history.filter((entry) => entry.date === today)
  const week = history.filter((entry) => entry.date >= firstDay && entry.date <= today)
  const minutes = (entries) => entries.reduce((total, entry) => total + entry.minutes, 0)
  // Days in a row with at least one session, counting today once it has one.
  const days = new Set(history.map((entry) => entry.date))
  const cursor = new Date(now)
  if (!days.has(today)) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days.has(getLocalDateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return { todaySessions: todays.length, todayMinutes: minutes(todays), weekMinutes: minutes(week), streak }
}

export function formatCountdown(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
