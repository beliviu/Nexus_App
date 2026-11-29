import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'

export default function AccountPanel({ onSignOut }) {
  const { user, mode, updateDisplayName, updatePassword } = useAuth()
  const [name, setName] = useState(user?.user_metadata?.display_name ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function run(event, task, success) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await task()
      setMessage(success)
    } catch (taskError) {
      setError(taskError.message)
    } finally {
      setBusy(false)
    }
  }

  if (mode !== 'configured' || !user) {
    return <p className="empty-copy">Local demo: data stays in this browser. Connect Supabase to create an account.</p>
  }

  return (
    <>
      <p className="plan-intro">Signed in as <strong>{user.email}</strong></p>
      <form className="settings-inline-form" onSubmit={(event) => run(event, () => updateDisplayName(name), 'Name updated.')}>
        <label>
          <span>Your name</span>
          <input autoComplete="name" maxLength={80} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <button className="secondary-button" disabled={busy || !name.trim()} type="submit">Save name</button>
      </form>
      <form className="settings-inline-form" onSubmit={(event) => run(event, async () => { await updatePassword(password); setPassword('') }, 'Password changed.')}>
        <label>
          <span>New password</span>
          <input autoComplete="new-password" minLength={8} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required type="password" value={password} />
        </label>
        <button className="secondary-button" disabled={busy || password.length < 8} type="submit">Change password</button>
      </form>
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      {message && <p className="capture-reply" role="status">{message}</p>}
      <button className="secondary-button settings-sign-out" onClick={onSignOut} type="button"><LogOut size={15} /> Sign out</button>
    </>
  )
}
