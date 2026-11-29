const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

export const supabaseConfigState = (() => {
  if (!supabaseUrl && !supabaseAnonKey) return 'demo'
  if (!supabaseUrl || !supabaseAnonKey) return 'incomplete'
  return 'configured'
})()

let clientPromise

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
