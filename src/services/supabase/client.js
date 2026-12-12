const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

export const supabaseConfigState = (() => {
  if (!supabaseUrl && !supabaseAnonKey) return 'demo'
  if (!supabaseUrl || !supabaseAnonKey) return 'incomplete'
  return 'configured'
})()

let clientPromise

// The session supabase-js keeps in storage, for reading saved data while the
// server cannot be reached to renew it.
export function readStoredSession() {
  if (supabaseConfigState !== 'configured') return null
  try {
    const ref = new URL(supabaseUrl).hostname.split('.')[0]
    const stored = JSON.parse(window.localStorage.getItem(`sb-${ref}-auth-token`))
    return stored?.user ? stored : null
  } catch {
    return null
  }
}

export function getSupabaseClient() {
  if (supabaseConfigState !== 'configured') return Promise.resolve(null)
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      }),
    )
  }
  return clientPromise
}
