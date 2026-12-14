import { getSupabaseClient, supabaseConfigState } from '../../services/supabase/client.js'
import { cleanLook } from './homeLayout.js'

// The clock design and where each Home item sits. The account metadata holds
// them so every device agrees; this device keeps a copy for an instant start.
const key = 'nexus-home-look'

export function loadLook() {
  try {
    return cleanLook(JSON.parse(localStorage.getItem(key)))
  } catch {
    return cleanLook(null)
  }
}

export function saveLook(look) {
  try {
    localStorage.setItem(key, JSON.stringify(look))
  } catch {
    // Private windows may refuse storage; the look then lasts this visit.
  }
}

// Null when the account has no look yet. Returns undefined when the server
// cannot be asked.
export async function fetchLook() {
  if (supabaseConfigState !== 'configured') return undefined
  try {
    const client = await getSupabaseClient()
    const { data, error } = await client.auth.getUser()
    if (error || !data?.user) return undefined
    const saved = data.user.user_metadata?.home_look
    return saved ? cleanLook(saved) : null
  } catch {
    return undefined
  }
}

export async function pushLook(look) {
  if (supabaseConfigState !== 'configured') return
  const client = await getSupabaseClient()
  const { error } = await client.auth.updateUser({ data: { home_look: look } })
  if (error) throw new Error(error.message)
}
