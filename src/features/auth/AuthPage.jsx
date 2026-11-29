import { useState } from 'react'
import { ArrowRight, LockKeyhole, Mail, Sparkle } from 'lucide-react'
import useScene from '../../components/scenery/useScene.js'
import Landscape from '../../components/ui/Landscape.jsx'
import { useAuth } from './AuthContext.jsx'

const copy = {
  'sign-in': { title: 'Welcome back', intro: 'Sign in to securely access your personal system.', submit: 'Sign in' },
  'sign-up': { title: 'Create your account', intro: 'Sign in to securely access your personal system.', submit: 'Create account' },
  forgot: { title: 'Reset your password', intro: 'We will email you a link to choose a new password.', submit: 'Send reset link' },
  reset: { title: 'Choose a new password', intro: 'Use at least 8 characters.', submit: 'Save password' },
}

export default function AuthPage() {
  const { signIn, signUp, signOut, requestPasswordReset, updatePassword, recovering, user, authError } = useAuth()
  const [selectedMode, setSelectedMode] = useState('sign-in')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [scene] = useScene()
  const mode = recovering && user ? 'reset' : selectedMode
  const isSignUp = mode === 'sign-up'
  const { title, intro, submit } = copy[mode]

  function switchMode(nextMode) {
    setSelectedMode(nextMode)
    setPassword('')
    setError('')
    setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setSubmitting(true)
    try {
      if (mode === 'reset') {
        await updatePassword(password)
      } else if (mode === 'forgot') {
        await requestPasswordReset(email.trim())
        setMessage('If an account exists for that address, a reset link is on its way.')
      } else if (isSignUp) {
        await signUp(email.trim(), password, displayName)
        setSelectedMode('sign-in')
        setMessage('Account created. If email confirmation is enabled, verify your address before signing in.')
      } else {
        await signIn(email.trim(), password)
      }
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <Landscape scene={scene} />
      <section className="auth-card">
        <a className="brand auth-brand" href="/" aria-label="NEXUS home">
          <Sparkle className="brand-mark" size={22} strokeWidth={1.6} />
          <span className="brand-name">NEXUS</span>
        </a>
        <div className="auth-intro">
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
        {(authError || error) && <div className="form-message form-message-error" role="alert">{error || authError}</div>}
        {message && <div className="form-message form-message-success" role="status">{message}</div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <label>
              <span>Your name</span>
              <input
                autoComplete="name"
                maxLength={80}
                onChange={(event) => setDisplayName(event.target.value)}
                required
                value={displayName}
              />
            </label>
          )}
          {mode !== 'reset' && (
            <label>
              <span>Email address</span>
              <span className="auth-input-wrap">
                <Mail size={16} />
                <input
                  autoComplete="email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </span>
            </label>
          )}
          {mode !== 'forgot' && (
            <label>
              <span>{mode === 'reset' ? 'New password' : 'Password'}</span>
              <span className="auth-input-wrap">
                <LockKeyhole size={16} />
                <input
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
              </span>
            </label>
          )}
          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : submit}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>
        {mode === 'sign-in' && (
          <p className="auth-switch">
            <button type="button" onClick={() => switchMode('forgot')}>Forgot password?</button>
          </p>
        )}
        {mode === 'reset' ? (
          <p className="auth-switch">
            <button type="button" onClick={() => signOut().catch((signOutError) => setError(signOutError.message))}>Cancel and sign out</button>
          </p>
        ) : (
          <p className="auth-switch">
            {mode === 'sign-in' ? 'New to NEXUS?' : isSignUp ? 'Already have an account?' : 'Remembered it?'}
            <button type="button" onClick={() => switchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
              {mode === 'sign-in' ? 'Create account' : 'Sign in'}
            </button>
          </p>
        )}
        <p className="auth-security-note">Your account is protected by Supabase Authentication and database row-level security.</p>
      </section>
    </main>
  )
}
