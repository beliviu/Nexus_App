import { ArrowUp, Mic, Square } from 'lucide-react'

export const maxMessageLength = 2000

// The message box, shared by the Core view and the chat. The draft and the
// microphone live in the page so both places show the same text.
export default function Composer({ id, draft, onDraft, onSubmit, sending, speech, error, compact = false, placeholder }) {
  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  const buttons = (
    <>
      {speech.supported && (
        <button
          aria-label={speech.listening ? 'Stop listening' : 'Speak your message'}
          aria-pressed={speech.listening}
          className={`composer-mic${speech.listening ? ' is-listening' : ''}`}
          disabled={sending}
          onClick={speech.toggle}
          type="button"
        >
          {speech.listening ? <Square size={14} /> : <Mic size={17} />}
        </button>
      )}
      <button type="submit" className="assistant-send-button" disabled={sending || !draft.trim()} aria-label="Send message">
        <ArrowUp size={17} />
      </button>
    </>
  )

  return (
    <form className={`assistant-composer${compact ? ' is-compact' : ''}`} onSubmit={onSubmit}>
      {error && <p className="assistant-form-error" role="alert">{error}</p>}
      {speech.error && <p className="assistant-form-error" role="alert">{speech.error}</p>}
      <label className="sr-only" htmlFor={id}>Message NEXUS</label>
      <div className="composer-row">
        <textarea
          id={id}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={compact ? 1 : 2}
          maxLength={maxMessageLength}
          disabled={sending}
        />
        {compact && <span className="composer-buttons">{buttons}</span>}
      </div>
      {!compact && (
        <div className="assistant-composer-footer">
          <span>Enter to send · Shift + Enter for a new line</span>
          <span className="assistant-composer-actions">
            <small>{draft.length}/{maxMessageLength}</small>
            {buttons}
          </span>
        </div>
      )}
    </form>
  )
}
