import { AlertCircle, Check, CloudUpload, Dot } from 'lucide-react'

const labels = {
  saved: { text: 'Saved', icon: Check },
  dirty: { text: 'Unsaved changes', icon: Dot },
  saving: { text: 'Saving…', icon: CloudUpload },
  error: { text: 'Could not save', icon: AlertCircle },
  conflict: { text: 'Not saved', icon: AlertCircle },
}

export default function SaveStatus({ status, lastSavedAt }) {
  const entry = labels[status]
  if (!entry) return <span className="study-save" />
  const Icon = entry.icon
  const savedTime = status === 'saved' && lastSavedAt
    ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(lastSavedAt))
    : null
  return (
    <span className={`study-save is-${status}`} role="status" title={savedTime ? `Saved at ${savedTime}` : undefined}>
      <Icon size={15} aria-hidden="true" />
      {entry.text}
    </span>
  )
}
