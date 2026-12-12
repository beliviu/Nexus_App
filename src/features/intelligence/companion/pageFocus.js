import { useSyncExternalStore } from 'react'

// Which part of the app the Companion was opened from, and the commands that
// make sense there. The focus travels with each question (see ai-assistant).
const pages = [
  { path: '/planner', focus: 'planner', label: 'Planner' },
  { path: '/growth', focus: 'growth', label: 'Growth' },
  { path: '/finance', focus: 'finance', label: 'Finance' },
  { path: '/knowledge', focus: 'knowledge', label: 'Knowledge' },
  { path: '/analytics', focus: 'analytics', label: 'Analytics' },
]

export function pageFocus(pathname) {
  if (pathname === '/' || pathname === '/dashboard') return { focus: 'home', label: 'Home' }
  return pages.find((page) => pathname.startsWith(page.path)) ?? { focus: null, label: 'NEXUS' }
}

const commands = {
  home: [
    { label: 'What should I prioritize?', prompt: 'What should I prioritize today? Look at my open tasks and schedule, then rank the top three and explain briefly.' },
    { label: 'Plan my day', prompt: 'Plan my day. Look at my schedule for today and my open tasks, then propose time blocks I can approve.' },
  ],
  planner: [
    { label: 'Analyze my week', prompt: 'Analyze my schedule for this week: conflicts, crowded days, and free time. Suggest changes.' },
    { label: 'Find time for deadlines', prompt: 'Look at my open tasks with deadlines and my schedule, then propose time blocks to finish them.' },
  ],
  growth: [
    { label: 'How are my habits?', prompt: 'How are my habits going this week compared with last week? Which one is slipping and why might that be?' },
    { label: 'Check my goals', prompt: 'Check my active goals: which are on track and which need attention? Suggest one next step for each.' },
  ],
  finance: [
    { label: 'Where does my money go?', prompt: 'Where did most of my money go this month, and how does it compare with the same days last month?' },
    { label: 'Am I on track?', prompt: 'Is my spending on track this month? Suggest one practical change.' },
  ],
  knowledge: [
    { label: 'What am I writing about?', prompt: 'Look at my notes and tell me the main themes I have been writing about, and which ideas connect.' },
  ],
  analytics: [
    { label: 'Review my week', prompt: 'Review my week: tasks finished, habits, goals, and anything that needs attention.' },
  ],
}

const noteCommands = [
  { label: 'Summarize this note', prompt: 'Summarize the note I have open in a few lines.' },
  { label: 'Connect it to other notes', prompt: 'How does the note I have open connect to my other notes? Suggest links or next steps.' },
]

export function pageCommands(focus, noteId) {
  if (focus === 'knowledge' && noteId) return noteCommands
  return commands[focus] ?? commands.home
}

// The note open in Knowledge, so "Summarize this note" knows which one.
let openNoteId = null
const listeners = new Set()

export function setOpenNote(id) {
  if (openNoteId === id) return
  openNoteId = id
  listeners.forEach((listener) => listener())
}

export function useOpenNote() {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
    () => openNoteId,
  )
}
