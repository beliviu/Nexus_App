import { useSyncExternalStore } from 'react'
import { getSupabaseClient, supabaseConfigState } from '../../services/supabase/client.js'

// Which parts of NEXUS the AI may read. The choice is kept on this device
// and sent with each request; the account keeps a copy for the Telegram bot
// (syncSharedModules below), which has no device to ask. Planner and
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
  syncSharedModules().catch(() => {})
}

// The Telegram bot has no device to read the choice from, so the account
// keeps a copy of it. This device's choice is the one copied.
export async function syncSharedModules(user) {
  if (supabaseConfigState !== 'configured') return
  const client = await getSupabaseClient()
  const account = user ?? (await client.auth.getSession()).data.session?.user
  if (!account) return
  const modules = readSharedModules()
  const saved = account.user_metadata?.core_modules
  if (Array.isArray(saved) && saved.join() === modules.join()) return
  const { error } = await client.auth.updateUser({ data: { core_modules: modules } })
  if (error) throw new Error(error.message)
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
