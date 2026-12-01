import { MessageCircle, Trash2 } from 'lucide-react'

function formatConversationDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))
}

export default function ConversationList({ conversations, loading, mode, selectedId, sending, onOpen, onDelete, limit }) {
  if (loading) return <p className="assistant-empty-history">Loading saved conversations…</p>
  if (!conversations.length) {
    return (
      <p className="assistant-empty-history">
        {mode === 'configured'
          ? 'Your saved conversations will show up here.'
          : 'Saved chat history is available after connecting Supabase.'}
      </p>
    )
  }
  return (
    <div className="assistant-history-list">
      {conversations.slice(0, limit).map((conversation) => (
        <div className="assistant-history-row" key={conversation.id}>
          <button
            className={`assistant-history-item${selectedId === conversation.id ? ' active' : ''}`}
            type="button"
            onClick={() => onOpen(conversation.id)}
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
            onClick={() => onDelete(conversation)}
            aria-label={`Delete conversation ${conversation.title}`}
            title="Delete conversation"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
