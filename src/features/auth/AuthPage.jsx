import { useState } from 'react'
import { ArrowRight, LockKeyhole, Mail, Sparkles } from 'lucide-react'
import { useAuth } from './AuthContext.jsx'

export default function AuthPage() {
  const { signIn, signUp, authError } = useAuth()
  const [mode, setMode] = useState('sign-in')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setSubmitting(true)
    try {
      if (isSignUp) {
        await signUp(email.trim(), password, displayName)
        setMessage('Account created. If email confirmation is enabled, verify your address before signing in.')
        setMode('sign-in')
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
      <section className="auth-card">
        <a className="brand auth-brand" href="/" aria-label="NEXUS home">
          <span className="brand-mark">N</span>
          <span className="brand-name">NEXUS<span>.</span></span>
        </a>
        <div className="auth-intro">
          <span className="auth-icon"><Sparkles size={18} /></span>
          <span className="eyebrow">YOUR PERSONAL SPACE</span>
          <h1>{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
          <p>Sign in to securely access your personal system.</p>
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
          <label>
            <span>Password</span>
            <span className="auth-input-wrap">
              <LockKeyhole size={16} />
              <input
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </span>
          </label>
          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>
        <p className="auth-switch">
          {isSignUp ? 'Already have an account?' : 'New to NEXUS?'}
          <button
            type="button"
            onClick={() => {
              setMode(isSignUp ? 'sign-in' : 'sign-up')
              setError('')
              setMessage('')
            }}
          >
            {isSignUp ? 'Sign in' : 'Create account'}
          </button>
        </p>
        <p className="auth-security-note">Your account is protected by Supabase Authentication and database row-level security.</p>
      </section>
    </main>
  )
}
