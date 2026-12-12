import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { claimOfflineData, clearOfflineData, isOffline } from '../../services/offline/cache.js'
import { getSupabaseClient, readStoredSession, supabaseConfigState } from '../../services/supabase/client.js'

const AuthContext = createContext(null)
const RECOVERY_KEY = 'nexus-password-recovery'

// Remembered per tab so a refresh does not skip the new-password step.
function readRecoveryFlag() {
  try {
    return window.sessionStorage.getItem(RECOVERY_KEY) === '1'
  } catch {
    return false
  }
}

function writeRecoveryFlag(active) {
  try {
    if (active) window.sessionStorage.setItem(RECOVERY_KEY, '1')
    else window.sessionStorage.removeItem(RECOVERY_KEY)
  } catch {
    // Without storage the flag only lasts until the next reload.
  }
}

// Supabase reports expired or reused email links in the URL fragment.
function readLinkError() {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const description = params.get('error_description')
  return description ? `That email link did not work: ${description}` : ''
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(supabaseConfigState === 'configured')
  const [authError, setAuthError] = useState(readLinkError)
  const [recovering, setRecovering] = useState(readRecoveryFlag)

  useEffect(() => {
    if (supabaseConfigState !== 'configured') {
      setLoading(false)
      return undefined
    }

    let active = true
    let subscription

    // Offline, an expired token cannot be renewed; the stored sign-in still
    // says whose saved data this is.
    const orStored = (next) => next ?? (isOffline() ? readStoredSession() : null)
    function accept(next) {
      claimOfflineData(next?.user?.id)
      setSession(next)
    }

    async function initializeSession() {
      if (isOffline() && readStoredSession()) {
        accept(readStoredSession())
        setLoading(false)
      }
      try {
        const client = await getSupabaseClient()
        if (!active || !client) return
        const { data: { subscription: authSubscription } } = client.auth.onAuthStateChange((event, nextSession) => {
          if (!active) return
          if (event === 'SIGNED_OUT') clearOfflineData()
          if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_OUT') {
            const isRecovery = event === 'PASSWORD_RECOVERY'
            writeRecoveryFlag(isRecovery)
            setRecovering(isRecovery)
          }
          accept(event === 'SIGNED_OUT' ? null : orStored(nextSession))
          setLoading(false)
          if (nextSession) setAuthError('')
        })
        subscription = authSubscription
        const { data, error } = await client.auth.getSession()
        if (!active) return
        if (error && !orStored(null)) {
          setAuthError(`Could not restore your sign-in session: ${error.message}`)
          return
        }
        accept(orStored(data.session))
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

  async function requestPasswordReset(email) {
    const client = await getSupabaseClient()
    if (!client) throw new Error('Supabase authentication is not configured.')
    setAuthError('')
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    })
    if (error) throw new Error(error.message)
  }

  async function updatePassword(password) {
    const client = await getSupabaseClient()
    if (!client) throw new Error('Supabase authentication is not configured.')
    if (password.length < 8) throw new Error('Password must be at least 8 characters long.')
    const { error } = await client.auth.updateUser({ password })
    if (error) throw new Error(error.message)
    writeRecoveryFlag(false)
    setRecovering(false)
  }

  async function updateDisplayName(displayName) {
    const client = await getSupabaseClient()
    if (!client) throw new Error('Supabase authentication is not configured.')
    const normalizedName = displayName.trim()
    if (!normalizedName || normalizedName.length > 80) {
      throw new Error('Your name is required and must be 80 characters or fewer.')
    }
    const { error } = await client.auth.updateUser({ data: { display_name: normalizedName } })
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
    recovering,
    requestPasswordReset,
    updatePassword,
    updateDisplayName,
  }), [session, loading, authError, recovering])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider.')
  return value
}
