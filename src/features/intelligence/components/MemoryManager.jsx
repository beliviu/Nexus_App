import { useCallback, useEffect, useState } from 'react'
import { Brain, Plus, Pencil, Trash2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext.jsx'
import {
  createAssistantMemory,
  deleteAssistantMemory,
  listAssistantMemories,
  updateAssistantMemory,
} from '../../../services/ai/memoryService.js'

const types = [
  { id: 'profile', label: 'Profile' },
  { id: 'project', label: 'Project' },
  { id: 'experience', label: 'Experience' },
]
const emptyDraft = { memory_type: 'profile', title: '', content: '' }
const memoryChangedEvent = 'nexus-ai-memories-changed'

export default function MemoryManager() {
  const { user, mode } = useAuth()
  const [memories, setMemories] = useState([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setMemories([])
    setEditing(null)
    setDraft(emptyDraft)
    setError('')
    try {
      setMemories(await listAssistantMemories(user?.id, mode))
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [mode, user?.id])

  useEffect(() => {
    void refresh()
    const handleMemoryChange = (event) => {
      const { operation, memory, id } = event.detail ?? {}
      if (operation === 'deleted') setMemories((current) => current.filter((item) => item.id !== id))
      if (operation === 'saved' && memory) {
        setMemories((current) => [memory, ...current.filter((item) => item.id !== memory.id)])
      }
    }
    window.addEventListener(memoryChangedEvent, handleMemoryChange)
    return () => window.removeEventListener(memoryChangedEvent, handleMemoryChange)
  }, [refresh])

  function beginCreate() {
    setEditing('new')
    setDraft(emptyDraft)
    setError('')
  }

  function beginEdit(memory) {
    setEditing(memory.id)
    setDraft({ memory_type: memory.memory_type, title: memory.title, content: memory.content })
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (editing === 'new') {
        await createAssistantMemory(draft, user?.id, mode)
      } else {
        const memory = memories.find((item) => item.id === editing)
        if (!memory) throw new Error('This memory is no longer available. Reload and try again.')
        await updateAssistantMemory(memory.id, draft, memory.updated_at, user?.id, mode)
      }
      setEditing(null)
      await refresh()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(memory) {
    if (!window.confirm(`Delete “${memory.title}” from Memory? This cannot be undone.`)) return
    setError('')
    try {
      await deleteAssistantMemory(memory.id, memory.updated_at, user?.id, mode)
      setMemories((current) => current.filter((item) => item.id !== memory.id))
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <section className="core-section core-memory" aria-labelledby="core-memory-title">
      <div className="core-section-heading">
        <h2 className="core-section-title" id="core-memory-title"><Brain size={16} /> Memory</h2>
        <button className="core-link-button" onClick={beginCreate} type="button"><Plus size={14} /> Add</button>
      </div>
      <p className="core-memory-description">
        Structured profile, project, and experience notes. NEXUS reads them only when Memory is shared above.
        AI-suggested memories are saved only after you confirm them.
      </p>
      {mode === 'demo' && <p className="core-memory-local">Local demo: memories stay in this browser.</p>}
      {error && <p className="core-memory-error" role="alert">{error}</p>}
      {editing && (
        <form className="core-memory-form" onSubmit={save}>
          <label>
            <span>Type</span>
            <select onChange={(event) => setDraft((current) => ({ ...current, memory_type: event.target.value }))} value={draft.memory_type}>
              {types.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select>
          </label>
          <label>
            <span>Title</span>
            <input maxLength={120} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} required value={draft.title} />
          </label>
          <label>
            <span>Details</span>
            <textarea maxLength={2000} onChange={(event) => setDraft((current) => ({ ...current, content: event.target.value }))} required rows={3} value={draft.content} />
          </label>
          <div className="core-memory-actions">
            <button className="primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save memory'}</button>
            <button className="secondary-button" disabled={saving} onClick={() => setEditing(null)} type="button"><X size={13} /> Cancel</button>
          </div>
        </form>
      )}
      {loading ? (
        <p className="core-memory-empty" role="status">Loading memories…</p>
      ) : memories.length ? (
        <ul className="core-memory-list">
          {memories.map((memory) => (
            <li key={memory.id}>
              <div>
                <small>{types.find((type) => type.id === memory.memory_type)?.label ?? 'Memory'}</small>
                <strong>{memory.title}</strong>
                <p>{memory.content}</p>
              </div>
              <span className="core-memory-item-actions">
                <button aria-label={`Edit ${memory.title}`} className="icon-button" onClick={() => beginEdit(memory)} type="button"><Pencil size={14} /></button>
                <button aria-label={`Delete ${memory.title}`} className="icon-button" onClick={() => void remove(memory)} type="button"><Trash2 size={14} /></button>
              </span>
            </li>
          ))}
        </ul>
      ) : !editing ? (
        <p className="core-memory-empty">No saved memories. Add one, or ask NEXUS to remember something specific.</p>
      ) : null}
    </section>
  )
}
