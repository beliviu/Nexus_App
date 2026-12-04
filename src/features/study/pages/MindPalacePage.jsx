import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookPlus } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { notePath, plural } from '../components/studyFormat.js'
import { useStudy } from '../hooks/StudyContext.jsx'
import useLibrary from '../hooks/useLibrary.js'
import { createNote } from '../services/studyService.js'
import { conceptForNote, findBook, looseSectionId, relatedBooks } from '../utils/libraryModel.js'
import useFillHeight from '../tree/useFillHeight.js'
import { arrangeShelves, layoutBooks } from '../library/libraryLayout.js'
import { useDocumentTheme, useReducedMotion } from '../library/libraryTheme.js'
import { EnterBar, LibraryList, LibrarySearch, LibraryTop, ShelfChips, ShelfDock } from '../library/LibraryPanels.jsx'
import {
  CanvasBoundary,
  hasWebGL,
  LibraryFailed,
  LibraryLoading,
  LibraryLost,
  LibraryNoShelves,
} from '../library/LibraryStates.jsx'
import NewNoteSheet from '../library/NewNoteSheet.jsx'
import ReadingPanel from '../library/ReadingPanel.jsx'

const loadCanvas = () => import('../library/LibraryCanvas.jsx')
// The phone sheet leaves this much of the stage showing (see ReadingPanel);
// the side panel on wide screens is this wide, with its margins.
const sheetVisible = 150
const readerWidth = 456

// /study/palace?view=inside&course=<id>&note=<id>
// The courtyard -> the reading hall -> one course's shelf -> one open book.
// The place lives in the URL, so the phone's Back button walks back out one
// step at a time. An older link with only ?course=<id> lands on that shelf.

function searchFor({ view, course, note }) {
  const params = new URLSearchParams()
  if (view === 'inside') params.set('view', 'inside')
  if (view === 'inside' && course) params.set('course', course)
  if (view === 'inside' && course && note) params.set('note', note)
  const text = params.toString()
  return text ? `?${text}` : ''
}

export default function MindPalacePage() {
  const { userId, courses, topics } = useStudy()
  const { library, nodes, edges, loading, error, reload } = useLibrary()
  const location = useLocation()
  const navigate = useNavigate()
  const theme = useDocumentTheme()
  const reducedMotion = useReducedMotion()
  const isPhone = useMediaQuery('(max-width: 860px)')
  const pageRef = useRef(null)
  const stageRef = useRef(null)
  useFillHeight(pageRef)

  const [searchOpen, setSearchOpen] = useState(false)
  const [newNoteFor, setNewNoteFor] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  const webgl = useMemo(hasWebGL, [])
  // A fresh lazy() per attempt, so "Try again" asks again for a chunk that failed to load.
  const LibraryCanvas = useMemo(() => lazy(loadCanvas), [attempt])

  // ---- Where we are ----
  const params = new URLSearchParams(location.search)
  const noteParam = params.get('note')
  const found = noteParam ? findBook(library, noteParam) : null
  const courseParam = params.get('course') ?? found?.shelf.id ?? null
  const view = params.get('view') ?? (courseParam ? 'inside' : 'outside')
  const inside = view === 'inside'
  const shelfIndex = inside ? library.shelves.findIndex((shelf) => shelf.id === courseParam) : -1
  const shelf = shelfIndex >= 0 ? library.shelves[shelfIndex] : null
  const book = shelf && found?.shelf.id === shelf.id ? found.book : null

  const hall = useMemo(() => arrangeShelves(library.shelves.length), [library.shelves.length])
  const layouts = useMemo(() => new Map(library.shelves.map((item) => [item.id, layoutBooks(item)])), [library])
  const related = useMemo(() => (book ? relatedBooks(library, book.id, nodes, edges) : []), [book, edges, library, nodes])
  const concept = book ? conceptForNote(nodes, book.id) : null

  // ---- Moving about ----
  // Deeper places are pushed (Back returns), sideways moves replace, and
  // going out returns through history when that is where we came from.
  const goDeeper = useCallback((place) => {
    navigate({ search: searchFor(place) }, { state: { libraryFrom: location.search } })
  }, [location.search, navigate])

  const goAcross = useCallback((place) => {
    navigate({ search: searchFor(place) }, { replace: true, state: location.state })
  }, [location.state, navigate])

  const goOut = useCallback((place) => {
    const target = searchFor(place)
    if (location.state?.libraryFrom === target) navigate(-1)
    else navigate({ search: target }, { replace: true })
  }, [location.state, navigate])

  // Old links (?course=<id>) and links to a note without its shelf: spell the place out.
  useEffect(() => {
    if (loading || !inside) return
    const canonical = searchFor({ view: 'inside', course: shelf?.id, note: book?.id })
    if (canonical !== location.search) navigate({ search: canonical }, { replace: true, state: location.state })
  }, [book?.id, inside, loading, location.search, location.state, navigate, shelf?.id])

  const enter = useCallback(() => goDeeper({ view: 'inside' }), [goDeeper])

  const openShelf = useCallback((target) => {
    if (shelf?.id === target.id && !book) return
    if (shelf) goAcross({ view: 'inside', course: target.id })
    else goDeeper({ view: 'inside', course: target.id })
  }, [book, goAcross, goDeeper, shelf])

  const openBook = useCallback((targetShelf, targetBook) => {
    const place = { view: 'inside', course: targetShelf.id, note: targetBook.id }
    if (book?.id === targetBook.id) return
    if (book) goAcross(place)
    else goDeeper(place)
  }, [book, goAcross, goDeeper])

  // From a link inside a note or the related list: one more step in, so Back returns.
  const followNote = useCallback((noteId) => {
    if (noteId === book?.id) return
    const target = findBook(library, noteId)
    if (!target) {
      navigate(notePath(noteId))
      return
    }
    goDeeper({ view: 'inside', course: target.shelf.id, note: noteId })
  }, [book?.id, goDeeper, library, navigate])

  const step = useCallback((direction) => {
    const count = library.shelves.length
    if (!shelf || count < 2) return
    const next = library.shelves[(shelfIndex + direction + count) % count]
    goAcross({ view: 'inside', course: next.id })
  }, [goAcross, library.shelves, shelf, shelfIndex])

  const walkOut = useCallback(() => {
    if (book) goOut({ view: 'inside', course: shelf.id })
    else if (shelf) goOut({ view: 'inside' })
    else if (inside) goOut({ view: 'outside' })
  }, [book, goOut, inside, shelf])

  // Esc closes search, then walks one step out.
  useEffect(() => {
    function handleKey(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('dialog[open]')) return
      if (searchOpen) setSearchOpen(false)
      else walkOut()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [searchOpen, walkOut])

  async function handleCreate(input) {
    const note = await createNote(userId, input)
    navigate(notePath(note.id))
  }

  const handleLost = useCallback(() => setContextLost(true), [])
  const handleRestored = useCallback(() => setContextLost(false), [])
  const handleBook = useCallback((targetShelf, targetBook) => openBook(targetShelf, targetBook), [openBook])
  const bookById = (id) => {
    const target = shelf?.books.find((item) => item.id === id)
    if (target) openBook(shelf, target)
  }

  // ---- What to show ----
  const activeCourses = courses.filter((course) => !course.archived)
  const ready = !loading || library.shelves.length > 0
  const back = book ? null : shelf ? 'Hall' : inside ? 'Courtyard' : null
  const sheet = isPhone

  // How much of the stage the 2D panels cover, so the camera frames the rest.
  const [covered, setCovered] = useState({ stage: 0, dock: 0 })
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined
    const measure = () => {
      const dock = stage.querySelector('.library-dock')
      setCovered({ stage: stage.clientHeight, dock: dock ? dock.offsetHeight + 12 : 0 })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    const bottom = stage.querySelector('.library-bottom')
    if (bottom) observer.observe(bottom)
    return () => observer.disconnect()
  }, [book?.id, inside, ready, shelf?.id])
  const insetBottom = book && sheet ? Math.max(0, covered.stage - sheetVisible) : shelf ? covered.dock : 0
  const insetRight = book && !sheet ? readerWidth : 0
  const insets = useMemo(() => ({ bottom: insetBottom, right: insetRight }), [insetBottom, insetRight])

  const list = (notice, onRetry) => (
    <LibraryList
      library={library}
      notice={notice}
      onBack={() => goOut({ view: 'inside' })}
      onBook={bookById}
      onNewNote={(courseId) => setNewNoteFor(courseId)}
      onRetry={onRetry}
      onShelf={(target) => goDeeper({ view: 'inside', course: target.id })}
      selectedId={book?.id}
      shelf={shelf}
    />
  )

  let stage
  if (!ready) stage = <LibraryLoading />
  else if (error && !library.shelves.length) stage = <LibraryFailed message={error} onRetry={reload} />
  else if (!webgl) stage = list('3D isn’t available on this device, so here is your library as a list.')
  else {
    stage = (
      <>
        <div className="library-canvas">
          <CanvasBoundary
            fallback={({ retry }) => list('The 3D view could not start, so here is your library as a list.', retry)}
            onRetry={() => setAttempt((value) => value + 1)}
          >
            <Suspense fallback={<LibraryLoading />}>
              <LibraryCanvas
                hall={hall}
                insets={insets}
                key={attempt}
                layouts={layouts}
                library={library}
                mode={inside ? 'inside' : 'outside'}
                onBook={handleBook}
                onContextLost={handleLost}
                onContextRestored={handleRestored}
                onEnter={enter}
                onShelf={openShelf}
                reducedMotion={reducedMotion}
                selectedNoteId={book?.id ?? null}
                shelfIndex={shelfIndex}
                theme={theme}
              />
            </Suspense>
          </CanvasBoundary>
        </div>
        <LibraryTop
          back={back}
          onBack={walkOut}
          onSearch={() => setSearchOpen((open) => !open)}
          searchOpen={searchOpen}
          title={inside && !shelf ? 'Reading hall' : null}
        />
        <div className="library-bottom">
          {!inside && <EnterBar library={library} onEnter={enter} />}
          {inside && !shelf && (library.shelves.length
            ? <ShelfChips layouts={layouts} library={library} onShelf={openShelf} />
            : <LibraryNoShelves />)}
          {shelf && !(sheet && book) && (
            <ShelfDock
              count={library.shelves.length}
              hidden={layouts.get(shelf.id)?.hidden ?? 0}
              index={shelfIndex}
              onBook={bookById}
              onNewNote={(courseId) => setNewNoteFor(courseId)}
              onStep={step}
              selectedId={book?.id}
              shelf={shelf}
            />
          )}
        </div>
        {contextLost && (
          <LibraryLost
            onReload={() => {
              setContextLost(false)
              setAttempt((value) => value + 1)
            }}
          />
        )}
      </>
    )
  }

  return (
    <section className="module-page library-page" ref={pageRef}>
      <header className="library-header">
        <div className="library-title">
          <h1>Mind Palace</h1>
          <p>
            Grand Library
            {ready && library.shelves.length > 0 && (
              <> · {plural(library.shelves.length, 'shelf', 'shelves')} · {plural(library.bookCount, 'book')}</>
            )}
          </p>
        </div>
        {activeCourses.length > 0 && (
          <button aria-label="New note" className="primary-button library-new" onClick={() => setNewNoteFor(shelf?.id ?? activeCourses[0].id)} type="button">
            <BookPlus aria-hidden="true" size={17} /><span>New note</span>
          </button>
        )}
      </header>
      <div
        className={`library-stage card ${inside ? 'is-inside' : 'is-outside'}${book && !sheet ? ' has-reader' : ''}`}
        ref={stageRef}
      >
        {stage}
        {searchOpen && ready && (
          <LibrarySearch
            library={library}
            onClose={() => setSearchOpen(false)}
            onPick={(result) => {
              setSearchOpen(false)
              goDeeper({ view: 'inside', course: result.shelf.id, note: result.book.id })
            }}
          />
        )}
        {book && (
          <ReadingPanel
            book={book}
            concept={concept}
            key={book.id}
            onClose={() => goOut({ view: 'inside', course: shelf.id })}
            onNoteChanged={reload}
            onOpenBook={followNote}
            related={related}
            sectionTitle={shelf.sections.length > 1 || book.sectionId !== looseSectionId
              ? shelf.sections.find((section) => section.id === book.sectionId)?.title
              : null}
            sheet={sheet}
            shelf={shelf}
            stageRef={stageRef}
          />
        )}
      </div>
      {newNoteFor && (
        <NewNoteSheet
          courses={activeCourses}
          defaultCourseId={newNoteFor}
          onClose={() => setNewNoteFor(null)}
          onCreate={handleCreate}
          topics={topics}
        />
      )}
    </section>
  )
}
