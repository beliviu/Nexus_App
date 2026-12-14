import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  chatLinkUrl,
  createLinkCode,
  loadBot,
  loadTelegramLink,
  unlinkTelegram,
} from '../../services/chat/telegram.js'

const examples = [
  ['makan siang 25rb', 'Saved as an expense'],
  ['besok jam 3 meeting dengan Dina', 'Saved to your schedule'],
  ['agenda gua hari ini apa aja?', 'Answered from your own data'],
  ['pindahin gym ke jam 5', 'Asks you to confirm first'],
  ['/agenda', 'Today’s schedule and tasks'],
  ['selesai 2', 'Ticks off task number 2'],
  ['/batal', 'Undoes the last thing it saved'],
]

export default function TelegramPanel() {
  const { user, mode } = useAuth()
  const unavailable = mode !== 'configured'
  const [link, setLink] = useState(null)
  const [code, setCode] = useState('')
  const [bot, setBot] = useState('')
  const [busy, setBusy] = useState(!unavailable)
  const [error, setError] = useState('')

  useEffect(() => {
    if (unavailable) return undefined
    let active = true
    loadTelegramLink()
      .then((data) => { if (active) setLink(data) })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [unavailable, user?.id])

  // While a code is waiting, notice when the bot has linked the chat.
  useEffect(() => {
    if (!code || link) return undefined
    const timer = window.setInterval(() => {
      loadTelegramLink()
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

  async function connect() {
    // Checking the bot first avoids showing a code nothing can receive.
    setBot(await loadBot())
    setCode(await createLinkCode())
  }

  if (unavailable) {
    return <p className="empty-copy" role="status">Telegram needs a signed-in Supabase account.</p>
  }

  return (
    <>
      {link ? (
        <>
          <p className="plan-intro">Connected. Message your NEXUS bot on Telegram, as text or a voice note.</p>
          <ul className="chat-examples">
            {examples.map(([say, result]) => (
              <li key={say}><code>{say}</code><span>{result}</span></li>
            ))}
          </ul>
          <p className="settings-note">
            The bot is NEXUS Core: it reads only the modules you share with Core in the Assistant, and the chat also shows there as “Telegram”. Reminders also arrive on Telegram. Your daily AI allowance is shared with the app.
          </p>
          <div className="capture-actions">
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => run(async () => { await unlinkTelegram(user.id); setLink(null) })}
              type="button"
            >
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="plan-intro">
            Chat with NEXUS Core on Telegram: ask about your day, or send a message or voice note to save tasks, events and expenses.
          </p>
          {code ? (
            <>
              <p className="settings-note">
                Open Telegram and press <strong>Start</strong> within 15 minutes. This page updates by itself once it works.
              </p>
              <div className="capture-actions">
                <a className="primary-button" href={chatLinkUrl(bot, code)} rel="noreferrer" target="_blank">Open Telegram</a>
                <button className="secondary-button" disabled={busy} onClick={() => run(connect)} type="button">
                  New link
                </button>
              </div>
              <p className="settings-note">No Start button? Send this to @{bot} instead:</p>
              <p className="chat-code">/start {code}</p>
            </>
          ) : (
            <div className="capture-actions">
              <button className="primary-button" disabled={busy} onClick={() => run(connect)} type="button">
                {busy ? 'Please wait…' : 'Connect Telegram'}
              </button>
            </div>
          )}
        </>
      )}
      {error && <p className="inline-form-error" role="alert">{error}</p>}
    </>
  )
}
