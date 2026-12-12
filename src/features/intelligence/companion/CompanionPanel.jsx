import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, Maximize2, Plus, ShieldCheck, Sparkles, X, Zap } from 'lucide-react'
import CoreOrb from '../CoreOrb.jsx'
import Composer, { maxMessageLength } from '../components/Composer.jsx'
import ReplyBlocks from '../components/ReplyBlocks.jsx'
import VoiceToggle from '../components/VoiceToggle.jsx'

// While the on-screen keyboard is up, the visible area is shorter than the
// layout; the sheet moves up by the difference so the message box stays in view.
function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)))
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}

export default function CompanionPanel({
  assistant, commands, core, draft, noteOpen, page, pendingAsk, speech, voice,
  onAsk, onCancelShare, onCapture, onClose, onDraft, onShareAndAsk,
}) {
  const { messages, sending, error, mode, selectedConversationId, newConversation, resolveProposal } = assistant
  const dialogRef = useRef(null)
  const endRef = useRef(null)
  const bodyRef = useRef(null)
  const navigate = useNavigate()
  const inset = useKeyboardInset()
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
    // Start on the conversation, not the first header button, and without
    // raising the phone keyboard.
    bodyRef.current?.focus()
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, sending, pendingAsk])

  function submit(event) {
    event.preventDefault()
    const message = draft.trim()
    if (!message) {
      setFormError('Write a message before sending.')
      return
    }
    if (message.length > maxMessageLength) {
      setFormError('Messages must be 2,000 characters or fewer.')
      return
    }
    setFormError('')
    onAsk(message)
  }

  function openInCore() {
    onClose()
    navigate('/assistant', selectedConversationId ? { state: { open: selectedConversationId } } : undefined)
  }

  const where = page.focus === 'knowledge' && noteOpen ? 'this note' : page.label

  return (
    <dialog
      aria-label="NEXUS Companion"
      className="companion-dialog"
      onClose={onClose}
      ref={dialogRef}
      style={{ '--keyboard': `${inset}px` }}
    >
      <header className="companion-header">
        <CoreOrb size={30} state={core.state} />
        <span className="companion-title">
          <strong>NEXUS</strong>
          <small>{sending || speech.listening ? core.label : `Context: ${where}`}</small>
        </span>
        <VoiceToggle voice={voice} />
        {messages.length > 0 && (
          <button className="icon-button" disabled={sending} onClick={newConversation} type="button" aria-label="New conversation" title="New conversation">
            <Plus size={17} />
          </button>
        )}
        <button className="icon-button" onClick={openInCore} type="button" aria-label="Open in NEXUS Core" title="Open in NEXUS Core">
          <Maximize2 size={16} />
        </button>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close the Companion">
          <X size={17} />
        </button>
      </header>

      <div aria-live="polite" className="companion-body" ref={bodyRef} tabIndex={-1}>
        {mode === 'demo' && (
          <p className="companion-note"><CircleAlert size={14} /> Local demo: replies are rule-based, not Gemini.</p>
        )}
        {error && <p className="companion-note is-error" role="alert"><CircleAlert size={14} /> {error}</p>}

        {!messages.length && !pendingAsk && (
          <div className="companion-empty">
            <p>How can I help with {where}?</p>
            <div className="companion-chips">
              {commands.map((command) => (
                <button disabled={sending} key={command.label} onClick={() => onAsk(command.prompt, { fromCommand: true })} type="button">
                  <Sparkles size={13} /> {command.label}
                </button>
              ))}
              <button onClick={onCapture} type="button">
                <Zap size={13} /> Quick capture
              </button>
            </div>
            <button className="companion-core-link" onClick={openInCore} type="button">
              Open NEXUS Core <ArrowRight size={14} />
            </button>
          </div>
        )}

        {messages.map((message) => (
          <article className={`assistant-message ${message.role}${message.fallback ? ' fallback' : ''}`} key={message.id}>
            <div className="assistant-message-content">
              {message.fallback && <div className="assistant-message-meta"><span>LOCAL FALLBACK</span></div>}
              <p>{message.content}</p>
              <ReplyBlocks disabled={sending} message={message} onResolveProposal={resolveProposal} />
            </div>
          </article>
        ))}

        {pendingAsk && (
          <div className="companion-share" role="group" aria-label={`Share ${pendingAsk.module.label}?`}>
            <ShieldCheck size={18} />
            <div>
              <strong>Share {pendingAsk.module.label} with the AI?</strong>
              <p>This needs your {pendingAsk.module.label} data, which stays on this device right now. You can turn it off again in NEXUS Core.</p>
              <div className="core-share-actions">
                <button className="primary-button" onClick={onShareAndAsk} type="button">Share and ask</button>
                <button className="secondary-button" onClick={onCancelShare} type="button">Not now</button>
              </div>
            </div>
          </div>
        )}

        {sending && (
          <div className="assistant-thinking" role="status">
            <CoreOrb size={24} state="processing" />
            <span>Reading your {page.label === 'NEXUS' ? '' : `${page.label} `}data and thinking…</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="companion-composer">
        <Composer
          compact
          draft={draft}
          error={formError}
          id="companion-message"
          onDraft={(value) => { onDraft(value); if (formError) setFormError('') }}
          onSubmit={submit}
          placeholder={`Ask about ${where}…`}
          sending={sending}
          speech={speech}
        />
      </div>
    </dialog>
  )
}
