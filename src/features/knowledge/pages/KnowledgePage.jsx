import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, Camera, ChevronDown, Hash, Link2, MoreHorizontal, Pin, PinOff, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { ScreenHeader, ScreenPage } from '../../../components/layout/OneScreen.jsx'
import GoalLinkSelect from '../../../components/ui/GoalLinkSelect.jsx'
import { noteColors } from '../../../lib/productivityValidation.js'
import { removeNoteImage, uploadNoteImage } from '../../../services/productivity/noteImages.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import GalaxyView from '../galaxy/GalaxyView.jsx'
import { connectedNotes, plainText } from '../links.js'
import { boardKinds, boardMarks, initials, kindOf, stickyColor } from '../noteKinds.js'
import useNoteImage from '../useNoteImage.js'
import { setOpenNote } from '../../intelligence/companion/pageFocus.js'

const emptyDraft = { title: '', content: '', pinned: false, kind: 'sticky', mark: null, image_path: null, details: {}, goal_id: '' }

const bodyHints = {
  sticky: 'Start writing… Link ideas with [[Note title]] or #tags.',
  photo: 'What is in this photo, and why keep it? #tags and [[links]] work here too.',
  clipping: 'Paste the quote, passage or summary worth keeping.',
  person: 'Notes about this person: how you met, what they are working on…',
}

function NoteMedia({ path, kind, title, busy, onPick, onRemove }) {
  const url = useNoteImage(path)
  return (
    <div className={`note-media is-${kind}`}>
      {url
        ? <img alt="" src={url} />
        : <span className="note-media-empty">{kind === 'person' ? initials(title) : <Camera size={22} strokeWidth={1.5} />}</span>}
      <div className="note-media-actions">
        <button className="secondary-button" disabled={busy} onClick={onPick} type="button">
          <Camera size={15} /> {busy ? 'Uploading…' : path ? 'Change photo' : 'Add photo'}
        </button>
        {path && kind === 'person' && <button className="text-button" disabled={busy} onClick={onRemove} type="button">Remove</button>}
      </div>
    </div>
  )
}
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
  return plainText(note.content).split('\n').find((line) => line.trim())?.replace(/^[-#*>\s]+/, '') || 'No content'
}

// A small type icon in the notes list for anything that is not a sticky.
function KindMark({ note }) {
  const kind = kindOf(note)
  if (kind === 'sticky') return null
  const { icon: Icon, label } = boardKinds[kind]
  return <Icon className="note-list-kind" size={13} aria-label={label} />
}

export default function KnowledgePage() {
  const { notes, goals, tasks, habits, loading, saving, createNote, updateNote, removeNote } = useProductivity()
  const { user } = useAuth()
  const photoInputRef = useRef(null)
  // 'new' starts a photo note; 'replace' changes the open note's photo.
  const photoIntent = useRef('replace')
  const [uploading, setUploading] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState('galaxy')
  const [kindsOpen, setKindsOpen] = useState(false)
  const kindsRef = useRef(null)
  const titleRef = useRef(null)
  const bodyRef = useRef(null)
  // Where the cursor was in the note body, so a link lands there.
  const caretRef = useRef(null)
  const [linkPickerOpen, setLinkPickerOpen] = useState(false)
  const [linkQuery, setLinkQuery] = useState('')
  // Phones get a short toolbar; colour, pin and delete move into a menu.
  const compact = useMediaQuery('(max-width: 860px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    setMenuOpen(false)
    setLinkPickerOpen(false)
    setLinkQuery('')
    caretRef.current = null
  }, [selectedId])

  // Lets the Companion offer "Summarize this note" for the open note.
  useEffect(() => {
    setOpenNote(view === 'notes' && selectedId && selectedId !== 'new' ? selectedId : null)
    return () => setOpenNote(null)
  }, [selectedId, view])

  useEffect(() => {
    if (!menuOpen && !kindsOpen) return undefined
    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
      if (!kindsRef.current?.contains(event.target)) setKindsOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      setKindsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [kindsOpen, menuOpen])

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
    setDraft({
      title: note.title,
      content: note.content,
      pinned: note.pinned,
      color: note.color,
      kind: kindOf(note),
      mark: note.mark ?? null,
      image_path: note.image_path ?? null,
      details: note.details ?? {},
      goal_id: note.goal_id || '',
    })
    setDirty(false)
    setError('')
  }

  function startNewNote(kind = 'sticky') {
    setView('notes')
    setSelectedId('new')
    setDraft({ ...emptyDraft, kind })
    setDirty(false)
    setError('')
    window.setTimeout(() => titleRef.current?.focus(), 0)
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).get('new')) startNewNote()
  }, [location.key])

  // /knowledge?note=<id> opens that note, as the sidebar's Pinned list does.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('note')
    const note = id && notes.find((item) => item.id === id)
    if (!note) return
    openNote(note)
    setView('notes')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, loading])

  // Open the most recent note on desktop so the editor is never empty.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('note')) return
    if (!loading && selectedId === null && sortedNotes[0] && window.matchMedia('(min-width: 900px)').matches) {
      openNote(sortedNotes[0])
    }
  }, [loading, sortedNotes, selectedId])

  async function save(nextDraft = draft) {
    if (!dirty && nextDraft === draft) return
    if (selectedId === 'new' && !nextDraft.title.trim() && !nextDraft.content.trim() && !nextDraft.image_path) return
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

  // Hands the saved note to NEXUS Core, which reads it only if Knowledge is shared.
  async function askAboutNote() {
    if (dirty) await save()
    const title = draft.title.trim() || 'Untitled'
    navigate('/assistant', {
      state: {
        ask: {
          prompt: `Summarize my note “${title}” in a few lines, then suggest next steps or related ideas from my other notes.`,
          focus: 'knowledge',
          noteId: selectedId,
        },
      },
    })
  }

  function insertLink(target) {
    const text = draft.content
    const at = Math.min(caretRef.current ?? text.length, text.length)
    const before = text.slice(0, at)
    const insert = `${before && !/\s$/.test(before) ? ' ' : ''}[[${target.title.trim()}]]`
    edit('content', before + insert + text.slice(at))
    setLinkPickerOpen(false)
    setLinkQuery('')
    const caret = at + insert.length
    caretRef.current = caret
    window.setTimeout(() => {
      bodyRef.current?.focus()
      bodyRef.current?.setSelectionRange(caret, caret)
    }, 0)
  }

  function edit(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setDirty(true)
  }

  function editDetail(key, value) {
    setDraft((current) => ({ ...current, details: { ...current.details, [key]: value } }))
    setDirty(true)
  }

  // Colour, marker and photo apply at once on a saved note.
  async function applyNow(patch) {
    const nextDraft = { ...draft, ...patch }
    setDraft(nextDraft)
    if (selectedId === 'new') {
      setDirty(true)
      return true
    }
    setError('')
    try {
      await updateNote(selectedId, nextDraft)
      setDirty(false)
      return true
    } catch (saveError) {
      setError(saveError.message)
      return false
    }
  }

  function addNew(kind) {
    setKindsOpen(false)
    if (kind === 'photo') {
      photoIntent.current = 'new'
      photoInputRef.current?.click()
      return
    }
    startNewNote(kind)
  }

  async function handlePhotoFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const path = await uploadNoteImage(file, user?.id)
      if (photoIntent.current === 'new') {
        try {
          const created = await createNote({ ...emptyDraft, kind: 'photo', image_path: path })
          openNote(created)
          setView('notes')
          window.setTimeout(() => titleRef.current?.focus(), 0)
        } catch (createError) {
          void removeNoteImage(path)
          throw createError
        }
      } else {
        const previous = draft.image_path
        if (await applyNow({ image_path: path })) {
          if (previous && previous !== path && selectedId !== 'new') void removeNoteImage(previous)
        } else {
          void removeNoteImage(path)
        }
      }
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setUploading(false)
      photoIntent.current = 'replace'
    }
  }

  async function removePhoto() {
    const previous = draft.image_path
    if (await applyNow({ image_path: null }) && selectedId !== 'new') void removeNoteImage(previous)
  }

  async function togglePin() {
    const nextDraft = { ...draft, pinned: !draft.pinned }
    setDraft(nextDraft)
    if (selectedId !== 'new') await save(nextDraft)
  }

  async function pickColor(color) {
    await applyNow({ color })
  }

  async function handleDelete() {
    if (selectedId === 'new') {
      setSelectedId(null)
      return
    }
    if (!window.confirm(`Delete “${draft.title || 'Untitled'}”?`)) return
    try {
      await removeNote(selectedId)
      void removeNoteImage(draft.image_path)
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
  const draftKind = boardKinds[draft.kind] ? draft.kind : 'sticky'
  const KindIcon = boardKinds[draftKind].icon
  const showColors = draftKind === 'sticky' || draftKind === 'person'
  const draftColor = draft.color ?? (selectedId && selectedId !== 'new' ? stickyColor({ id: selectedId }) : 'yellow')
  // Connections follow what is typed, before it is saved.
  const liveNote = selectedId ? { ...(selectedNote ?? { id: 'new' }), ...draft } : null
  const liveNotes = selectedNote ? notes.map((note) => (note.id === selectedId ? liveNote : note)) : [...notes, ...(liveNote ? [liveNote] : [])]
  const connections = connectedNotes(liveNote, liveNotes)
  const linkWords = linkQuery.trim().toLocaleLowerCase()
  const linkCandidates = sortedNotes.filter((note) => note.id !== selectedId && note.title.trim()
    && note.title.toLocaleLowerCase().includes(linkWords))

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
    <ScreenPage className={`knowledge-page${editorOpen && view === 'notes' ? ' is-editing' : ''}`}>
      <input accept="image/*" hidden onChange={handlePhotoFile} ref={photoInputRef} type="file" />
      <ScreenHeader
        actions={(
          <>
            <div className="segmented" role="radiogroup" aria-label="Knowledge view">
              <button aria-checked={view === 'galaxy'} onClick={() => { if (dirty) void save(); setView('galaxy') }} role="radio" type="button">Galaxy</button>
              <button aria-checked={view === 'notes'} onClick={() => setView('notes')} role="radio" type="button">Notes</button>
            </div>
            <div className="new-note-split" ref={kindsRef}>
              <button className="primary-button" onClick={() => startNewNote()} type="button"><Plus size={16} /> New note</button>
              <button
                aria-expanded={kindsOpen}
                aria-haspopup="menu"
                aria-label="Other kinds of note"
                className="primary-button new-note-more"
                onClick={() => setKindsOpen((open) => !open)}
                type="button"
              >
                <ChevronDown size={16} />
              </button>
              {kindsOpen && (
                <div className="new-note-kinds" role="menu">
                  {Object.entries(boardKinds).map(([kind, { label, icon: Icon }]) => (
                    <button className="new-note-kind" key={kind} onClick={() => addNew(kind)} role="menuitem" type="button">
                      <Icon size={16} /> {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        className="knowledge-heading"
        eyebrow="Knowledge"
        icon={<BookOpen size={14} />}
        subtitle="Capture ideas, lecture notes, and things worth remembering."
        title="Your second brain"
      />

      {view === 'galaxy' ? (
        <div className="screen-body galaxy-frame">
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          {uploading && <p className="form-message" role="status">Uploading photo…</p>}
          <GalaxyView goals={goals} habits={habits} notes={notes} onNewNote={() => startNewNote()} tasks={tasks} />
        </div>
      ) : (
      <div className="screen-body knowledge-layout">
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
                  <strong>
                    {note.pinned && <Pin size={12} aria-label="Pinned" />}
                    <KindMark note={note} />
                    {note.title || 'Untitled'}
                  </strong>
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
                          {selectedNote && (
                            <button className="note-menu-item" onClick={() => { setMenuOpen(false); void askAboutNote() }} type="button">
                              <Sparkles size={16} /> Ask NEXUS about this
                            </button>
                          )}
                          <button className="note-menu-item" onClick={() => { setMenuOpen(false); setLinkPickerOpen(true) }} type="button">
                            <Link2 size={16} /> Link a note
                          </button>
                          {showColors && <span className="note-menu-label">Colour</span>}
                          {showColors && swatches}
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
                    {selectedNote && (
                      <button aria-label="Ask NEXUS about this note" className="icon-button" onClick={() => void askAboutNote()} title="Ask NEXUS about this note" type="button">
                        <Sparkles size={16} />
                      </button>
                    )}
                    <button aria-expanded={linkPickerOpen} aria-label="Link a note" className="icon-button" onClick={() => setLinkPickerOpen((open) => !open)} title="Link a note" type="button">
                      <Link2 size={16} />
                    </button>
                    {showColors && swatches}
                    <button className="icon-button" onClick={togglePin} type="button" aria-label={draft.pinned ? 'Unpin note' : 'Pin note'} aria-pressed={draft.pinned}>
                      {draft.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                    </button>
                    <button className="icon-button" onClick={handleDelete} type="button" aria-label="Delete note"><Trash2 size={16} /></button>
                    <button className="secondary-button" disabled={!dirty || saving} onClick={() => save()} type="button">Save</button>
                  </>
                )}
              </div>
              {error && <p className="inline-form-error" role="alert">{error}</p>}
              {linkPickerOpen && (
                <div className="link-picker">
                  <label className="link-picker-search">
                    <Link2 size={15} />
                    <input
                      aria-label="Find a note to link"
                      autoFocus
                      onChange={(event) => setLinkQuery(event.target.value)}
                      placeholder="Link to which note?"
                      value={linkQuery}
                    />
                    <button className="icon-button" onClick={() => setLinkPickerOpen(false)} type="button" aria-label="Close link picker"><X size={16} /></button>
                  </label>
                  <ul>
                    {linkCandidates.slice(0, 40).map((note) => (
                      <li key={note.id}>
                        <button onClick={() => insertLink(note)} type="button">
                          <span className={`link-dot sticky-${stickyColor(note)}`} aria-hidden="true" />
                          {note.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {linkCandidates.length === 0 && <p className="empty-copy">{notes.length > 1 ? 'No note title matches.' : 'Write another note to link to it.'}</p>}
                </div>
              )}
              {draftKind !== 'sticky' && <span className="note-kind-label"><KindIcon size={14} /> {boardKinds[draftKind].label}</span>}
              {(draftKind === 'photo' || draftKind === 'person') && (
                <NoteMedia
                  busy={uploading}
                  kind={draftKind}
                  onPick={() => { photoIntent.current = 'replace'; photoInputRef.current?.click() }}
                  onRemove={removePhoto}
                  path={draft.image_path}
                  title={draft.title}
                />
              )}
              <input
                aria-label={boardKinds[draftKind].titleHint}
                className="note-title-input"
                maxLength={160}
                onBlur={() => save()}
                onChange={(event) => edit('title', event.target.value)}
                placeholder={boardKinds[draftKind].titleHint}
                ref={titleRef}
                value={draft.title}
              />
              <GoalLinkSelect
                className="note-goal-link"
                goals={goals}
                onChange={(value) => edit('goal_id', value)}
                value={draft.goal_id}
              />
              {draftKind === 'person' && (
                <div className="note-details">
                  <label><span>Role</span><input maxLength={80} onBlur={() => save()} onChange={(event) => editDetail('role', event.target.value)} placeholder="Client, lecturer, teammate…" value={draft.details.role ?? ''} /></label>
                  <label><span>Contact</span><input maxLength={120} onBlur={() => save()} onChange={(event) => editDetail('contact', event.target.value)} placeholder="Phone or email" value={draft.details.contact ?? ''} /></label>
                </div>
              )}
              {draftKind === 'clipping' && (
                <div className="note-details">
                  <label className="is-wide"><span>Source</span><input maxLength={120} onBlur={() => save()} onChange={(event) => editDetail('source', event.target.value)} placeholder="Book, article or site" value={draft.details.source ?? ''} /></label>
                </div>
              )}
              <div className="note-marks" role="radiogroup" aria-label="Marker">
                {boardMarks.map((mark) => (
                  <button
                    aria-checked={(draft.mark ?? null) === mark.id}
                    className={`note-mark-option${mark.id ? ` is-${mark.id}` : ''}`}
                    key={mark.label}
                    onClick={() => applyNow({ mark: mark.id })}
                    role="radio"
                    type="button"
                  >
                    {mark.label}
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Note content"
                className="note-body-input"
                maxLength={20000}
                onBlur={(event) => {
                  caretRef.current = event.target.selectionStart
                  save()
                }}
                onChange={(event) => edit('content', event.target.value)}
                placeholder={bodyHints[draftKind]}
                ref={bodyRef}
                value={draft.content}
              />
              {connections.length > 0 && (
                <div className="note-connections">
                  <span className="note-connections-label">Connected notes</span>
                  <div>
                    {connections.map(({ note, kind }) => (
                      <button
                        className={`note-connection is-${kind}`}
                        key={note.id}
                        onClick={() => { if (dirty) void save(); openNote(note) }}
                        type="button"
                      >
                        {kind === 'link' ? <Link2 size={13} /> : <Hash size={13} />} {note.title || 'Untitled'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="note-hint">{compact ? 'Saves when you leave the editor' : 'Saves when you leave the editor · Ctrl+S to save now'}</p>
            </>
          ) : (
            <div className="note-empty">
              <BookOpen size={26} strokeWidth={1.5} />
              <p>Select a note, or start a new one.</p>
              <button className="secondary-button" onClick={() => startNewNote()} type="button"><Plus size={15} /> New note</button>
            </div>
          )}
        </section>
      </div>
      )}
    </ScreenPage>
  )
}
