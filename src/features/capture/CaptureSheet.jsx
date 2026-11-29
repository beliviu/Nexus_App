import { useEffect, useRef, useState } from 'react'
import { ArrowUp, CheckCheck, Mic, Square, X, Zap } from 'lucide-react'
import { sendCaptureMessage } from '../../services/ai/aiRouter.js'
import { useAuth } from '../auth/AuthContext.jsx'
import ProposalCard from '../assistant/components/ProposalCard.jsx'
import { findConflicts, saveProposal, toPendingActions } from '../assistant/proposals.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import useSpeechInput from './useSpeechInput.js'

const maxLength = 2000

export default function CaptureSheet({ onClose }) {
  const productivity = useProductivity()
  const { mode } = useAuth()
  const [text, setText] = useState('')
  const [reply, setReply] = useState('')
  const [actions, setActions] = useState([])
  const [sending, setSending] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const speech = useSpeechInput((heard) => setText((current) => `${current} ${heard}`.trim().slice(0, maxLength)))
  const available = mode === 'configured'
  const pending = actions.filter((action) => action.status === 'pending')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  function resolve(actionId, status) {
    setActions((current) => current.map((action) => action.id === actionId ? { ...action, status } : action))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const message = text.trim()
    if (!message || sending) return
    if (pending.length && !window.confirm('Replace the suggestions you have not saved yet?')) return
    setSending(true)
    setError('')
    setReply('')
    try {
      const result = await sendCaptureMessage({ message })
      setActions(toPendingActions(result.actions))
      setReply(result.actions.length ? '' : result.reply || 'Nothing to record was found. Try adding a time or amount.')
      if (result.actions.length) setText('')
    } catch (captureError) {
      setError(captureError.message)
    } finally {
      setSending(false)
    }
  }

  // Overlapping blocks stay pending so each one is confirmed on purpose.
  async function saveAll() {
    setSavingAll(true)
    setError('')
    const savedEvents = []
    try {
      for (const action of pending) {
        if (findConflicts(action, [...productivity.schedules, ...savedEvents]).length) continue
        await saveProposal(productivity, action)
        if (action.type === 'schedule') savedEvents.push(action.data)
        resolve(action.id, 'saved')
      }
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSavingAll(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <dialog aria-label="Quick capture" className="sheet-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2><Zap size={17} /> Quick capture</h2>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close quick capture"><X size={17} /></button>
      </div>

      {!available && (
        <p className="assistant-notice" role="status">
          Quick capture uses Gemini, so it works after you connect Supabase and sign in.
        </p>
      )}

      <form className="capture-form" onSubmit={handleSubmit}>
        <textarea
          aria-label="What do you want to record?"
          autoFocus
          disabled={!available || sending}
          maxLength={maxLength}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="besok jam 9 rapat, tugas basis data deadline Jumat, jajan 25rb"
          rows={3}
          value={text}
        />
        <div className="capture-actions">
          {speech.supported && (
            <button
              aria-pressed={speech.listening}
              className={`mic-button${speech.listening ? ' is-listening' : ''}`}
              disabled={!available || sending}
              onClick={speech.toggle}
              type="button"
            >
              {speech.listening ? <><Square size={14} /> Stop</> : <><Mic size={16} /> Speak</>}
            </button>
          )}
          <button className="primary-button" disabled={!available || sending || !text.trim()} type="submit">
            {sending ? 'Reading…' : <><ArrowUp size={15} /> Sort it out</>}
          </button>
        </div>
      </form>

      {(error || speech.error) && <p className="inline-form-error" role="alert">{error || speech.error}</p>}
      {reply && <p className="capture-reply" role="status">{reply}</p>}

      {actions.length > 0 && (
        <div className="capture-results">
          <div className="capture-results-head">
            <span>{pending.length ? `${pending.length} to review` : 'All done'}</span>
            {pending.length > 1 && (
              <button className="secondary-button" disabled={savingAll || productivity.saving} onClick={saveAll} type="button">
                <CheckCheck size={15} /> {savingAll ? 'Saving…' : 'Save all'}
              </button>
            )}
          </div>
          {actions.map((action) => (
            <ProposalCard
              action={action}
              disabled={savingAll}
              key={action.id}
              onResolve={(status) => resolve(action.id, status)}
            />
          ))}
        </div>
      )}
    </dialog>
  )
}
