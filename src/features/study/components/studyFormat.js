import { courseColors } from '../utils/studyConstants.js'

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })

export function editedAgo(value) {
  if (!value) return ''
  const minutes = Math.round((new Date(value) - Date.now()) / 60_000)
  if (Math.abs(minutes) < 1) return 'just now'
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relative.format(hours, 'hour')
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 7) return relative.format(days, 'day')
  return shortDate.format(new Date(value))
}

export const noteTitle = (note) => note?.title?.trim() || 'Untitled note'

export const toneClass = (color) => `study-tone-${courseColors.includes(color) ? color : 'lavender'}`

export const notePath = (id) => `/study/note/${id}`

export function treePath(courseId, nodeId) {
  const params = new URLSearchParams()
  if (courseId) params.set('course', courseId)
  if (nodeId) params.set('node', nodeId)
  const query = params.toString()
  return query ? `/study/tree?${query}` : '/study/tree'
}

export function plural(count, word, many = `${word}s`) {
  return `${count} ${count === 1 ? word : many}`
}

export function greeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 5) return 'Still up'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const motivations = [
  'A few quiet minutes today keep what you learned yesterday.',
  'Understanding grows one connected idea at a time.',
  'Write it in your own words, and it becomes yours.',
  'Small, steady sessions beat long, rushed ones.',
  'Pick up one thread and follow it a little further.',
]

export function motivation(date = new Date()) {
  const day = Math.floor(date.getTime() / 86_400_000)
  return motivations[day % motivations.length]
}

export function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeFlag(key, on) {
  try {
    if (on) window.localStorage.setItem(key, '1')
    else window.localStorage.removeItem(key)
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}
