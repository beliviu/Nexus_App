import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Bot,
  CircleAlert,
  Clock3,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import ProposalCard from '../components/ProposalCard.jsx'
import { useAssistant } from '../hooks/useAssistant.js'

const suggestions = [
  'Help me choose today’s priority',
  'Help me plan my day',
  'How are my habits going?',
]

function formatConversationDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))
}

export default function AssistantPage() {
  const {
    conversations,
    messages,
    usage,
    mode,
    loading,
    loadingMessages,
    sending,
    error,
    selectedConversationId,
    newConversation,
    openConversation,
    removeConversation,
    sendMessage,
    resolveAction,
  } = useAssistant()
  const [draft, setDraft] = useState('')
  const [messageError, setMessageError] = useState('')
  const messageEndRef = useRef(null)

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  async function submitMessage(event) {
    event.preventDefault()
    const message = draft.trim()
    if (!message) {
      setMessageError('Write a message before sending.')
      return
    }
    if (message.length > 2000) {
      setMessageError('Messages must be 2,000 characters or fewer.')
      return
    }
    setMessageError('')
    setDraft('')
    await sendMessage(message)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function handleNewConversation() {
    setDraft('')
    setMessageError('')
    newConversation()
  }

  function handleDeleteConversation(conversation) {
    if (!window.confirm(`Delete “${conversation.title}” and its messages?`)) return
    void removeConversation(conversation.id)
  }

  const savedReplies = usage.requests
    ? `${usage.requests} requests · ${usage.tokens.toLocaleString()} tokens`
    : 'No AI requests tracked yet'

  return (
    <div className="assistant-page module-page">
      <header className="module-heading assistant-heading">
        <div>
          <span className="eyebrow"><Sparkles size={14} /> YOUR PERSONAL AI</span>
          <h1>Think clearly, move deliberately.</h1>
          <p>Ask for help with priorities, your schedule, habits, or goals.</p>
        </div>
        <span className={`assistant-connection ${mode === 'configured' ? 'is-configured' : ''}`}>
          <span />
          {mode === 'configured' ? 'Supabase account' : 'Local demo'}
        </span>
      </header>

      {mode === 'demo' && (
        <div className="assistant-notice" role="status">
          <CircleAlert size={16} />
          <p>
            Gemini is offline in local demo mode. Replies use a small, deterministic local
            fallback and are not sent to an AI service or saved as chat history.
          </p>
        </div>
      )}

      {error && (
        <div className="assistant-error" role="alert">
          <CircleAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="assistant-layout">
        <aside className="assistant-rail">
          <Card className="assistant-history-card">
            <div className="assistant-history-heading">
              <div>
                <span className="eyebrow">YOUR SPACE</span>
                <h2>Conversations</h2>
              </div>
              <button
                className="assistant-new-button"
                type="button"
                onClick={handleNewConversation}
                aria-label="Start a new conversation"
                title="New conversation"
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="assistant-history-list">
              {loading ? (
                <p className="assistant-empty-history">Loading saved conversations…</p>
              ) : conversations.length ? conversations.map((conversation) => (
                <div className="assistant-history-row" key={conversation.id}>
                  <button
                    className={`assistant-history-item${selectedConversationId === conversation.id ? ' active' : ''}`}
                    type="button"
                    onClick={() => openConversation(conversation.id)}
                  >
                    <MessageCircle size={15} />
                    <span>
                      <strong>{conversation.title}</strong>
                      <small>{formatConversationDate(conversation.updated_at)}</small>
                    </span>
                  </button>
                  <button
                    className="row-icon-button"
                    type="button"
                    disabled={sending}
                    onClick={() => handleDeleteConversation(conversation)}
                    aria-label={`Delete conversation ${conversation.title}`}
                    title="Delete conversation"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )) : (
                <p className="assistant-empty-history">
                  {mode === 'configured'
                    ? 'Your saved conversations will show up here.'
                    : 'Saved chat history is available after connecting Supabase.'}
                </p>
              )}
            </div>
          </Card>

          <Card className="assistant-usage-card">
            <div className="assistant-usage-icon"><Clock3 size={16} /></div>
            <div>
              <span className="eyebrow">LAST 30 DAYS</span>
              <strong>{savedReplies}</strong>
              <small>Usage is recorded by the server; token totals may be estimated.</small>
            </div>
          </Card>
        </aside>

        <Card className="assistant-chat-card">
          <div className="assistant-chat-topline">
            <div className="assistant-chat-identity">
              <span className="assistant-bot-icon"><Bot size={17} /></span>
              <span>
                <strong>NEXUS Assistant</strong>
                <small>
                  {mode === 'configured'
                    ? 'Gemini runs through a protected Supabase function'
                    : 'Local guidance · No AI API calls'}
                </small>
              </span>
            </div>
            {mode === 'configured' && (
              <button className="assistant-new-label" type="button" onClick={handleNewConversation}>
                <Plus size={14} /> New chat
              </button>
            )}
          </div>

          <div className="assistant-messages" aria-live="polite">
            {loadingMessages ? (
              <div className="assistant-chat-empty" role="status">Loading conversation…</div>
            ) : messages.length ? (
              messages.map((message) => (
                <article className={`assistant-message ${message.role}${message.fallback ? ' fallback' : ''}`} key={message.id}>
                  {message.role === 'assistant' && (
                    <span className="assistant-message-icon"><Sparkles size={14} /></span>
                  )}
                  <div className="assistant-message-content">
                    <div className="assistant-message-meta">
                      <strong>{message.role === 'user' ? 'You' : 'NEXUS'}</strong>
                      {message.fallback && <span>LOCAL FALLBACK</span>}
                    </div>
                    <p>{message.content}</p>
                    {message.actions?.map((action) => (
                      <ProposalCard
                        action={action}
                        key={action.id}
                        onResolve={(status) => resolveAction(action.id, status)}
                      />
                    ))}
                  </div>
                </article>
              ))
            ) : (
              <div className="assistant-chat-empty">
                <span className="assistant-welcome-icon"><Sparkles size={20} /></span>
                <h2>What would make today easier?</h2>
                <p>
                  {mode === 'configured'
                    ? 'Ask for a recommendation. NEXUS retrieves only relevant tasks, schedule, habits, or goals.'
                    : 'Try a prompt below. Local replies are rule-based and never pretend to be Gemini.'}
                </p>
                <div className="assistant-suggestions">
                  {suggestions.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      disabled={sending}
                      onClick={() => {
                        setDraft('')
                        void sendMessage(suggestion)
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {sending && (
              <div className="assistant-thinking" role="status">
                <span className="assistant-message-icon"><Sparkles size={14} /></span>
                <span>NEXUS is thinking…</span>
              </div>
            )}
            <div ref={messageEndRef} />
          </div>

          <form className="assistant-composer" onSubmit={submitMessage}>
            {messageError && <p className="assistant-form-error" role="alert">{messageError}</p>}
            <label className="sr-only" htmlFor="assistant-message">Message NEXUS</label>
            <textarea
              id="assistant-message"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                if (messageError) setMessageError('')
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your day, priorities, habits…"
              rows={2}
              maxLength={2000}
              disabled={sending}
            />
            <div className="assistant-composer-footer">
              <span>Enter to send · Shift + Enter for a new line</span>
              <span className="assistant-composer-actions">
                <small>{draft.length}/2000</small>
                <button type="submit" className="assistant-send-button" disabled={sending || !draft.trim()} aria-label="Send message">
                  <ArrowUp size={17} />
                </button>
              </span>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
