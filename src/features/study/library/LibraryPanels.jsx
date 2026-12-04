import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, DoorOpen, LibraryBig, Plus, Search, Sparkles, X } from 'lucide-react'
import { plural } from '../components/studyFormat.js'
import { searchLibrary } from '../utils/libraryModel.js'

// The 2D half of the Mind Palace: everything the 3D scene shows is also here
// as ordinary buttons, so a phone (where books are small), a keyboard or a
// screen reader can reach every shelf and book.

export function LibraryTop({ back, title, onBack, onSearch, searchOpen }) {
  return (
    <div className="library-top">
      {back ? (
        <button className="library-glass library-back" onClick={onBack} type="button">
          <ArrowLeft aria-hidden="true" size={17} />
          <span>{back}</span>
        </button>
      ) : <span />}
      {title && <p className="library-glass library-place">{title}</p>}
      <button
        aria-expanded={searchOpen}
        aria-label="Search notes"
        className="library-glass library-tool"
        onClick={onSearch}
        type="button"
      >
        <Search aria-hidden="true" size={18} />
      </button>
    </div>
  )
}

export function EnterBar({ library, onEnter }) {
  return (
    <div className="library-enter">
      <button className="primary-button library-enter-button" onClick={onEnter} type="button">
        <DoorOpen aria-hidden="true" size={18} />Enter library
      </button>
      <p>{plural(library.shelves.length, 'shelf', 'shelves')} · {plural(library.bookCount, 'book')}</p>
    </div>
  )
}

export function ShelfChips({ library, layouts, onShelf }) {
  if (!library.shelves.length) return null
  return (
    <nav aria-label="Shelves" className="library-glass library-strip">
      <ul>
        {library.shelves.map((shelf) => (
          <li key={shelf.id}>
            <button className={`library-chip study-tone-${shelf.color}`} onClick={() => onShelf(shelf)} type="button">
              <i className="library-dot" />
              <span>{shelf.title}</span>
              <small>{shelf.books.length}{layouts?.get(shelf.id)?.hidden ? '+' : ''}</small>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// The shelf in view: step to its neighbours, and every book on it as a list.
export function ShelfDock({ shelf, index, count, hidden, selectedId, compact, onStep, onBook, onNewNote }) {
  const listRef = useRef(null)
  useEffect(() => {
    const current = listRef.current?.querySelector('[aria-current="true"]')
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, shelf.id])

  return (
    <section aria-label={`${shelf.title} shelf`} className={`library-glass library-dock study-tone-${shelf.color}${compact ? ' is-compact' : ''}`}>
      <div className="library-dock-head">
        <button aria-label="Previous shelf" className="library-tool is-small" disabled={count < 2} onClick={() => onStep(-1)} type="button">
          <ChevronLeft aria-hidden="true" size={18} />
        </button>
        <div className="library-dock-title">
          <strong><i className="library-dot" />{shelf.title}</strong>
          <small>
            {shelf.books.length ? plural(shelf.books.length, 'note') : 'No notes yet'}
            {hidden > 0 && ` · ${hidden} only in the list`}
            {count > 1 && <span className="library-wide-only"> · shelf {index + 1} of {count}</span>}
          </small>
        </div>
        <button aria-label="Next shelf" className="library-tool is-small" disabled={count < 2} onClick={() => onStep(1)} type="button">
          <ChevronRight aria-hidden="true" size={18} />
        </button>
      </div>
      {!compact && (
        <>
          {shelf.books.length > 0 ? (
            <ol aria-label={`Notes on ${shelf.title}`} className="library-books" ref={listRef}>
              {shelf.sections.map((section) => (
                <li className="library-section" key={section.id}>
                  <span className="library-section-name">{section.title}</span>
                  <ul>
                    {section.books.map((book) => (
                      <li key={book.id}>
                        <button
                          aria-current={book.id === selectedId ? 'true' : undefined}
                          className="library-book"
                          onClick={() => onBook(book.id)}
                          type="button"
                        >
                          <span>{book.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          ) : (
            <p className="library-dock-empty">This shelf is waiting for its first note.</p>
          )}
          <div className="library-dock-actions">
            <button className="secondary-button" onClick={() => onNewNote(shelf.id)} type="button">
              <Plus aria-hidden="true" size={15} />New note
            </button>
            <Link className="secondary-button" to={`/study/tree?course=${encodeURIComponent(shelf.id)}&generate=1`}>
              <Sparkles aria-hidden="true" size={15} /><span>Generate <span className="library-wide-only">Knowledge </span>Tree</span>
            </Link>
          </div>
        </>
      )}
    </section>
  )
}

export function LibrarySearch({ library, onPick, onClose }) {
  const [query, setQuery] = useState('')
  const results = useMemo(() => searchLibrary(library, query), [library, query])
  return (
    <div className="library-glass library-panel library-search" role="search">
      <div className="library-search-field">
        <Search aria-hidden="true" size={16} />
        <input
          aria-label="Search notes by title or text"
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              onClose()
            }
            if (event.key === 'Enter' && results[0]) onPick(results[0])
          }}
          placeholder="Search notes"
          type="search"
          value={query}
        />
        <button aria-label="Close search" className="library-tool is-small" onClick={onClose} type="button">
          <X aria-hidden="true" size={16} />
        </button>
      </div>
      {query.trim() && (
        results.length ? (
          <ul className="library-results">
            {results.map((result) => (
              <li key={result.book.id}>
                <button className="library-result" onClick={() => onPick(result)} type="button">
                  <BookOpen aria-hidden="true" size={16} />
                  <span>
                    <strong>{result.book.title}</strong>
                    <small>{result.shelf.title}{result.book.preview ? ` · ${result.book.preview}` : ''}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="library-results-empty">No notes match “{query.trim()}”.</p>
      )}
    </div>
  )
}

// Without 3D (no WebGL, or the scene failed): the same library as lists.
export function LibraryList({ library, shelf, notice, onShelf, onBack, onBook, onNewNote, onRetry, selectedId }) {
  return (
    <div className="library-list">
      {notice && (
        <p className="library-list-notice" role="status">
          <LibraryBig aria-hidden="true" size={16} />
          <span>{notice}</span>
          {onRetry && <button className="text-button" onClick={onRetry} type="button">Try 3D again</button>}
        </p>
      )}
      {shelf ? (
        <>
          <button className="text-button library-list-back" onClick={onBack} type="button">
            <ArrowLeft aria-hidden="true" size={15} />All shelves
          </button>
          <ShelfDock
            count={1}
            hidden={0}
            index={0}
            onBook={onBook}
            onNewNote={onNewNote}
            onStep={() => {}}
            selectedId={selectedId}
            shelf={shelf}
          />
        </>
      ) : library.shelves.length ? (
        <ul className="library-list-shelves">
          {library.shelves.map((item) => (
            <li key={item.id}>
              <button className={`library-list-shelf study-tone-${item.color}`} onClick={() => onShelf(item)} type="button">
                <i className="library-dot" />
                <span>{item.title}</span>
                <small>{item.books.length ? plural(item.books.length, 'note') : 'Empty'}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="library-dock-empty">No shelves yet. <Link to="/study">Create a course</Link> to fill the first one.</p>
      )}
    </div>
  )
}
