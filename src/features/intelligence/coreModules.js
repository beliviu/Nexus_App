import { useSyncExternalStore } from 'react'

// Which parts of NEXUS the AI may read. The choice is kept on this device
// and sent with each request; the server reads nothing else. Planner and
// Growth start shared, as the assistant always read them; other modules start
// private until the user shares them.
const storageKey = 'nexus-core-modules'
export const coreModules = [
  { id: 'planner', label: 'Planner' },
  { id: 'growth', label: 'Growth' },
  { id: 'finance', label: 'Finance' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'memory', label: 'Memory' },
]
const defaults = ['planner', 'growth']
const known = new Set(coreModules.map((module) => module.id))
const listeners = new Set()
let cached = null

export function readSharedModules() {
  if (cached) return cached
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey))
    cached = Array.isArray(stored) ? stored.filter((id) => known.has(id)) : defaults
  } catch {
    cached = defaults
  }
  return cached
}

export function setModuleShared(id, shared) {
  const current = readSharedModules()
  const next = shared ? [...new Set([...current, id])] : current.filter((item) => item !== id)
  cached = coreModules.map((module) => module.id).filter((item) => next.includes(item))
  localStorage.setItem(storageKey, JSON.stringify(cached))
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  const onStorage = (event) => {
    if (event.key !== storageKey) return
    cached = null
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSharedModules() {
  return useSyncExternalStore(subscribe, readSharedModules)
}
