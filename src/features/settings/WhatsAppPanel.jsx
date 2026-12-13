import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  botNumber,
  chatLinkUrl,
  createLinkCode,
  loadWhatsAppLink,
  maskNumber,
  unlinkWhatsApp,
} from '../../services/chat/whatsapp.js'

const examples = [
  ['makan siang 25rb', 'Saved as an expense'],
  ['besok jam 3 meeting dengan Dina', 'Saved to your schedule'],
  ['agenda', 'Today’s schedule and tasks'],
  ['selesai 2', 'Ticks off task number 2'],
  ['batal', 'Undoes the last thing it saved'],
]

export default function WhatsAppPanel() {
  const { user, mode } = useAuth()
  const unavailable = mode !== 'configured'
  const [link, setLink] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(!unavailable)
  const [error, setError] = useState('')

  useEffect(() => {
    if (unavailable) return undefined
    let active = true
    loadWhatsAppLink()
      .then((data) => { if (active) setLink(data) })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [unavailable, user?.id])

  // While a code is waiting, notice when the bot has linked the number.
  useEffect(() => {
    if (!code || link) return undefined
    const timer = window.setInterval(() => {
      loadWhatsAppLink()
        .then((data) => { if (data) { setLink(data); setCode('') } })
        .catch(() => {})
    }, 4000)
    return () => window.clearInterval(timer)
  }, [code, link])

  async function run(task) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (taskError) {
      setError(taskError.message)
    } finally {
      setBusy(false)
    }
  }

  if (unavailable) {
    return <p className="empty-copy" role="status">WhatsApp needs a signed-in Supabase account.</p>
  }

  return (
    <>
      {link ? (
        <>
          <p className="plan-intro">Connected to {maskNumber(link.wa_id)}. Message the NEXUS number from WhatsApp, as text or a voice note.</p>
          <ul className="whatsapp-examples">
            {examples.map(([say, result]) => (
              <li key={say}><code>{say}</code><span>{result}</span></li>
            ))}
          </ul>
          <p className="settings-note">
            Reminders also arrive on WhatsApp while you have messaged the bot in the last 24 hours (WhatsApp’s rule for free
            messages). Phone reminders keep working either way. Your daily AI allowance is shared with the app.
          </p>
          <div className="capture-actions">
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => run(async () => { await unlinkWhatsApp(user.id); setLink(null) })}
              type="button"
            >
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="plan-intro">
            Capture tasks, events and expenses from WhatsApp without opening NEXUS. Send a message or a voice note and it is saved.
          </p>
          {code ? (
            <>
              <p className="whatsapp-code" aria-label={`Your code is ${code}`}>{code}</p>
              <p className="settings-note">
                Send <strong>LINK {code}</strong> to the NEXUS number on WhatsApp within 15 minutes. This page updates by itself once it works.
              </p>
              <div className="capture-actions">
                {botNumber && (
                  <a className="primary-button" href={chatLinkUrl(code)} rel="noreferrer" target="_blank">Open WhatsApp</a>
                )}
                <button className="secondary-button" disabled={busy} onClick={() => run(async () => setCode(await createLinkCode()))} type="button">
                  New code
                </button>
              </div>
              {!botNumber && (
                <p className="settings-note">The NEXUS number is not set for this deployment (VITE_WHATSAPP_NUMBER), so send the message to the bot’s number manually.</p>
              )}
            </>
          ) : (
            <div className="capture-actions">
              <button className="primary-button" disabled={busy} onClick={() => run(async () => setCode(await createLinkCode()))} type="button">
                {busy ? 'Please wait…' : 'Connect WhatsApp'}
              </button>
            </div>
          )}
        </>
      )}
      {error && <p className="inline-form-error" role="alert">{error}</p>}
    </>
  )
}
