import { getSupabaseClient, supabaseConfigState } from '../../services/supabase/client.js'
import { cleanDay } from './dayGuide.js'

// Wake, sleep, focus limit and routines. The account holds them; this device
// keeps a copy so they are there at once and without a connection.
const key = 'nexus-day'

export function loadDay() {
  try {
    return cleanDay(JSON.parse(localStorage.getItem(key)))
  } catch {
    return cleanDay(null)
  }
}

export function hasSavedDay() {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

export function saveDay(day) {
  try {
    localStorage.setItem(key, JSON.stringify(day))
  } catch {
    // Private windows may refuse storage; the choice then lasts this visit.
  }
}

// Null when there is nothing on the account yet, or no account at all.
export async function fetchDay(userId) {
  if (supabaseConfigState !== 'configured' || !userId) return null
  const client = await getSupabaseClient()
  const { data, error } = await client.from('day_settings').select('wake,sleep,focus_hours,routines').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return cleanDay({ wake: data.wake.slice(0, 5), sleep: data.sleep.slice(0, 5), focusHours: data.focus_hours, routines: data.routines })
}

export async function pushDay(day, userId) {
  if (supabaseConfigState !== 'configured' || !userId) return
  const client = await getSupabaseClient()
  const { error } = await client.from('day_settings').upsert({
    user_id: userId,
    wake: day.wake,
    sleep: day.sleep,
    focus_hours: day.focusHours,
    routines: day.routines,
    updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(error.message)
}
