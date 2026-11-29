import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getSupabaseClient, supabaseConfigState } from '../../services/supabase/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(supabaseConfigState === 'configured')
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    if (supabaseConfigState !== 'configured') {
      setLoading(false)
      return undefined
    }

    let active = true
    let subscription

    async function initializeSession() {
      try {
        const client = await getSupabaseClient()
        if (!active || !client) return
        const { data: { subscription: authSubscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return
          setSession(nextSession)
          setLoading(false)
          setAuthError('')
        })
        subscription = authSubscription
        const { data, error } = await client.auth.getSession()
        if (!active) return
        if (error) {
          setAuthError(`Could not restore your sign-in session: ${error.message}`)
          return
        }
        setSession(data.session)
      } catch (error) {
        if (active) setAuthError(`Could not restore your sign-in session: ${error.message}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    initializeSession()

    return () => {
      active = false
      subscription?.unsubscribe()
    }
  }, [])

  async function signIn(email, password) {
    const client = await getSupabaseClient()
    if (!client) throw new Error('Supabase authentication is not configured.')
    setAuthError('')
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
  }

  async function signUp(email, password, displayName) {
    const client = await getSupabaseClient()
    if (!client) throw new Error('Supabase authentication is not configured.')
    const normalizedName = displayName.trim()
    if (!normalizedName || normalizedName.length > 80) {
      throw new Error('Your name is required and must be 80 characters or fewer.')
    }
    if (password.length < 8) throw new Error('Password must be at least 8 characters long.')
    setAuthError('')
    const { error } = await client.auth.signUp({
      email,
      password,
      options: { data: { display_name: normalizedName } },
    })
    if (error) throw new Error(error.message)
  }

  async function signOut() {
    const client = await getSupabaseClient()
    if (!client) return
    const { error } = await client.auth.signOut()
    if (error) throw new Error(error.message)
  }

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    loading,
    authError,
    mode: supabaseConfigState,
    signIn,
    signUp,
    signOut,
  }), [session, loading, authError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider.')
  return value
}
