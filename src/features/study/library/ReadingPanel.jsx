import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { BookOpen, Network, Pencil, RotateCcw, Sparkles, X } from 'lucide-react'
import NoteSummarySheet from '../components/NoteSummarySheet.jsx'
import { editedAgo, notePath, treePath } from '../components/studyFormat.js'
import { useBookNote } from '../hooks/useLibrary.js'
import useNoteSummary from '../hooks/useNoteSummary.js'
import { bodyHasSummary } from '../utils/noteSummary.js'
import { bodyToPlainText } from '../utils/noteText.js'
import NoteReader from './NoteReader.jsx'

const longDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

// How far down the screen the phone sheet starts: just under the strip of
// library that stays visible above it (with the book in it).
function useSheetTop(sheet, stageRef) {
  const [top, setTop] = useState(null)
  useLayoutEffect(() => {
    if (!sheet) return undefined
    const update = () => {
      const stage = stageRef.current?.getBoundingClientRect()
      const minimum = window.innerHeight * 0.3
      setTop(Math.round(Math.max(minimum, (stage?.top ?? 0) + 150)))
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [sheet, stageRef])
  return top
}

// The open book: a plain 2D reading panel over the library. A side panel on
// wide screens, a sheet from the bottom on phones. Read-only; Edit opens the
// Studio.
export default function ReadingPanel({ shelf, book, sectionTitle, related, concept, sheet, stageRef, onClose, onOpenBook, onNoteChanged }) {
  const { note, loading, error, retry } = useBookNote(book.id)
  // Lives here (the panel is keyed by book), so closing the sheet keeps it.
  const summary = useNoteSummary(book.id)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const plainLength = useMemo(() => (note ? bodyToPlainText(note.body).trim().length : 0), [note])

  // Without a live editor the service writes the note; then show the new copy.
  async function saveSummary() {
    if (await summary.save()) {
      retry()
      onNoteChanged?.()
    }
  }
  const headingRef = useRef(null)
  const top = useSheetTop(sheet, stageRef)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [book.id])

  const updated = note?.updated_at ?? book.updatedAt
  const panel = (
    <aside
      aria-labelledby="library-reader-title"
      className={`library-reader${sheet ? ' is-sheet' : ''}`}
      role="region"
      style={sheet && top != null ? { top } : undefined}
    >
      <header className="library-reader-head">
        <div className="library-reader-heading">
          <span className={`library-reader-kicker study-tone-${shelf.color}`}>
            <i className="library-dot" />
            <span>{shelf.title}</span>
            {sectionTitle && <span className="library-reader-chapter">· {sectionTitle}</span>}
          </span>
          <h2 id="library-reader-title" ref={headingRef} tabIndex={-1}>{note?.title?.trim() || book.title}</h2>
          {updated && (
            <p className="library-reader-meta">
              <time dateTime={updated}>{longDate.format(new Date(updated))}</time>
              <span> · edited {editedAgo(updated)}</span>
            </p>
          )}
        </div>
        <button aria-label="Close the book" className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      </header>

      <div className="library-reader-body">
        {loading && (
          <div aria-busy="true" className="library-reader-loading" role="status">
            <span className="library-sr-only">Opening the note…</span>
            <i /><i /><i /><i />
          </div>
        )}
        {error && (
          <div className="library-reader-error" role="alert">
            <p>{error}</p>
            <button className="secondary-button" onClick={retry} type="button">
              <RotateCcw aria-hidden="true" size={15} />Try again
            </button>
          </div>
        )}
        {note && <NoteReader body={note.body} key={note.id} label={`${book.title}, read-only`} onNoteLink={onOpenBook} />}

        {related.length > 0 && (
          <section aria-label="Related notes" className="library-related">
            <h3>Related notes</h3>
            <ul>
              {related.map(({ shelf: relatedShelf, book: relatedBook }) => (
                <li key={relatedBook.id}>
                  <button className="library-related-item" onClick={() => onOpenBook(relatedBook.id)} type="button">
                    <BookOpen aria-hidden="true" size={15} />
                    <span>{relatedBook.title}</span>
                    {relatedShelf.id !== shelf.id && <small>{relatedShelf.title}</small>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <footer className="library-reader-actions">
        <Link className="primary-button" to={notePath(book.id)}>
          <Pencil aria-hidden="true" size={15} />Edit
        </Link>
        <Link className="secondary-button" to={treePath(shelf.id, concept?.id)}>
          <Network aria-hidden="true" size={15} />Knowledge Tree
        </Link>
        <button className="secondary-button" disabled={!note} onClick={() => setSummaryOpen(true)} type="button">
          <Sparkles aria-hidden="true" size={15} />{summary.phase === 'review' ? 'Summary ready' : 'Summarise'}
        </button>
      </footer>
      {summaryOpen && note && (
        <NoteSummarySheet
          length={plainLength}
          onClose={() => setSummaryOpen(false)}
          onGenerate={() => summary.generate()}
          onSave={saveSummary}
          replacing={bodyHasSummary(note.body)}
          session={summary}
          title={note.title?.trim() || book.title}
        />
      )}
    </aside>
  )

  return sheet ? createPortal(panel, document.body) : panel
}
