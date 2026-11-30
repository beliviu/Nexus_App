import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, MoreHorizontal, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { noteColors } from '../../../lib/productivityValidation.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import StickyBoard, { stickyColor } from '../components/StickyBoard.jsx'

const emptyDraft = { title: '', content: '', pinned: false }
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function editedLabel(value) {
  if (!value) return 'Not saved yet'
  const minutes = Math.round((new Date(value) - Date.now()) / 60_000)
  if (Math.abs(minutes) < 1) return 'Edited just now'
  if (Math.abs(minutes) < 60) return `Edited ${relative.format(minutes, 'minute')}`
  if (Math.abs(minutes) < 1440) return `Edited ${relative.format(Math.round(minutes / 60), 'hour')}`
  return `Edited ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))}`
}

function preview(note) {
  return note.content.split('\n').find((line) => line.trim())?.replace(/^[-#*>\s]+/, '') || 'No content'
}

export default function KnowledgePage() {
  const { notes, loading, saving, createNote, updateNote, removeNote } = useProductivity()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState('board')
  const titleRef = useRef(null)
  // Phones get a short toolbar; colour, pin and delete move into a menu.
  const compact = useMediaQuery('(max-width: 860px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => setMenuOpen(false), [selectedId])

  useEffect(() => {
    if (!menuOpen) return undefined
    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const sortedNotes = useMemo(() => [...notes].sort((left, right) =>
    Number(right.pinned) - Number(left.pinned)
    || new Date(right.updated_at ?? 0) - new Date(left.updated_at ?? 0)), [notes])
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const visibleNotes = sortedNotes.filter((note) => {
    const text = `${note.title} ${note.content}`.toLocaleLowerCase()
    return words.every((word) => text.includes(word))
  })
  const selectedNote = notes.find((note) => note.id === selectedId)

  function openNote(note) {
    setSelectedId(note.id)
    setDraft({ title: note.title, content: note.content, pinned: note.pinned, color: note.color })
    setDirty(false)
    setError('')
  }

  function startNewNote() {
    setView('notes')
    setSelectedId('new')
    setDraft(emptyDraft)
    setDirty(false)
    setError('')
    window.setTimeout(() => titleRef.current?.focus(), 0)
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).get('new')) startNewNote()
  }, [location.key])

  // Open the most recent note on desktop so the editor is never empty.
  useEffect(() => {
    if (!loading && selectedId === null && sortedNotes[0] && window.matchMedia('(min-width: 900px)').matches) {
      openNote(sortedNotes[0])
    }
  }, [loading, sortedNotes, selectedId])

  async function save(nextDraft = draft) {
    if (!dirty && nextDraft === draft) return
    if (selectedId === 'new' && !nextDraft.title.trim() && !nextDraft.content.trim()) return
    setError('')
    try {
      if (selectedId === 'new') {
        const created = await createNote(nextDraft)
        setSelectedId(created.id)
      } else {
        await updateNote(selectedId, nextDraft)
      }
      setDirty(false)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  function edit(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setDirty(true)
  }

  async function togglePin() {
    const nextDraft = { ...draft, pinned: !draft.pinned }
    setDraft(nextDraft)
    if (selectedId !== 'new') await save(nextDraft)
  }

  async function pickColor(color) {
    const nextDraft = { ...draft, color }
    setDraft(nextDraft)
    if (selectedId === 'new') setDirty(true)
    else await save(nextDraft)
  }

  function openFromBoard(note) {
    openNote(note)
    setView('notes')
  }

  async function handleDelete() {
    if (selectedId === 'new') {
      setSelectedId(null)
      return
    }
    if (!window.confirm(`Delete “${draft.title || 'Untitled'}”?`)) return
    try {
      await removeNote(selectedId)
      setSelectedId(null)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void save()
    }
  }

  if (loading) return <div className="page-loading" role="status">Loading your notes…</div>

  const editorOpen = selectedId !== null
  const draftColor = draft.color ?? (selectedId && selectedId !== 'new' ? stickyColor({ id: selectedId }) : 'yellow')
  const swatches = (
    <div className="color-swatches" role="radiogroup" aria-label="Sticky color">
      {noteColors.map((color) => (
        <button
          aria-checked={draftColor === color}
          aria-label={`${color} sticky`}
          className={`swatch sticky-${color}`}
          key={color}
          onClick={() => pickColor(color)}
          role="radio"
          type="button"
        />
      ))}
    </div>
  )

  return (
    <div className={`module-page knowledge-page${editorOpen && view === 'notes' ? ' is-editing' : ''}`}>
      <div className="module-heading">
        <div>
          <span className="eyebrow"><BookOpen size={14} /> Knowledge</span>
          <h1>Your second brain</h1>
          <p>Capture ideas, lecture notes, and things worth remembering.</p>
        </div>
        <div className="heading-actions">
          <div className="segmented" role="radiogroup" aria-label="Knowledge view">
            <button aria-checked={view === 'board'} onClick={() => { if (dirty) void save(); setView('board') }} role="radio" type="button">Board</button>
            <button aria-checked={view === 'notes'} onClick={() => setView('notes')} role="radio" type="button">Notes</button>
          </div>
          <button className="primary-button" onClick={startNewNote} type="button"><Plus size={16} /> New note</button>
        </div>
      </div>

      {view === 'board' ? (
        <StickyBoard notes={sortedNotes} onNew={startNewNote} onOpen={openFromBoard} />
      ) : (
      <div className="knowledge-layout">
        <aside className="card notes-panel">
          <label className="search-input">
            <Search size={15} />
            <input aria-label="Filter notes" onChange={(event) => setQuery(event.target.value)} placeholder="Filter notes" value={query} />
          </label>
          <ul className="note-list">
            {visibleNotes.map((note) => (
              <li key={note.id}>
                <button
                  className={`note-list-item${note.id === selectedId ? ' active' : ''}`}
                  onClick={() => { if (dirty) void save(); openNote(note) }}
                  type="button"
                >
                  <strong>{note.pinned && <Pin size={12} aria-label="Pinned" />}{note.title || 'Untitled'}</strong>
                  <span>{preview(note)}</span>
                </button>
              </li>
            ))}
          </ul>
          {notes.length === 0 && <p className="empty-copy">No notes yet. Start with something you learned today.</p>}
          {notes.length > 0 && visibleNotes.length === 0 && <p className="empty-copy">Nothing matches “{query.trim()}”.</p>}
        </aside>

        <section className={`card note-editor${editorOpen ? ` tint-${draftColor}` : ''}`} onKeyDown={handleKeyDown}>
          {editorOpen ? (
            <>
              <div className="note-toolbar">
                <button className="icon-button back-button" onClick={() => { if (dirty) void save(); setSelectedId(null) }} type="button" aria-label="Back to notes">
                  <ArrowLeft size={17} />
                </button>
                <span className="note-status">
                  {saving ? 'Saving…' : dirty ? 'Unsaved changes' : editedLabel(selectedNote?.updated_at)}
                </span>
                {compact ? (
                  <>
                    <button className="secondary-button" disabled={!dirty || saving} onClick={() => save()} type="button">Save</button>
                    <div className="note-menu" ref={menuRef}>
                      <button aria-expanded={menuOpen} aria-label="Note options" className="icon-button" onClick={() => setMenuOpen((open) => !open)} type="button">
                        <MoreHorizontal size={18} />
                      </button>
                      {menuOpen && (
                        <div className="note-menu-panel">
                          <span className="note-menu-label">Colour</span>
                          {swatches}
                          <button className="note-menu-item" onClick={() => { setMenuOpen(false); togglePin() }} type="button">
                            {draft.pinned ? <PinOff size={16} /> : <Pin size={16} />} {draft.pinned ? 'Unpin note' : 'Pin note'}
                          </button>
                          <button className="note-menu-item is-danger" onClick={() => { setMenuOpen(false); handleDelete() }} type="button">
                            <Trash2 size={16} /> Delete note
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {swatches}
                    <button className="icon-button" onClick={togglePin} type="button" aria-label={draft.pinned ? 'Unpin note' : 'Pin note'} aria-pressed={draft.pinned}>
                      {draft.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                    </button>
                    <button className="icon-button" onClick={handleDelete} type="button" aria-label="Delete note"><Trash2 size={16} /></button>
                    <button className="secondary-button" disabled={!dirty || saving} onClick={() => save()} type="button">Save</button>
                  </>
                )}
              </div>
              {error && <p className="inline-form-error" role="alert">{error}</p>}
              <input
                aria-label="Note title"
                className="note-title-input"
                maxLength={160}
                onBlur={() => save()}
                onChange={(event) => edit('title', event.target.value)}
                placeholder="Untitled"
                ref={titleRef}
                value={draft.title}
              />
              <textarea
                aria-label="Note content"
                className="note-body-input"
                maxLength={20000}
                onBlur={() => save()}
                onChange={(event) => edit('content', event.target.value)}
                placeholder="Start writing…"
                value={draft.content}
              />
              <p className="note-hint">{compact ? 'Saves when you leave the editor' : 'Saves when you leave the editor · Ctrl+S to save now'}</p>
            </>
          ) : (
            <div className="note-empty">
              <BookOpen size={26} strokeWidth={1.5} />
              <p>Select a note, or start a new one.</p>
              <button className="secondary-button" onClick={startNewNote} type="button"><Plus size={15} /> New note</button>
            </div>
          )}
        </section>
      </div>
      )}
    </div>
  )
}
