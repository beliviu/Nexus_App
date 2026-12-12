import { useEffect, useMemo, useState } from 'react'
import { CloudOff, Flame, ListChecks, Plus, RotateCw, Sparkles } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ScrollArea } from '../../../components/layout/OneScreen.jsx'
import useOnline from '../../../hooks/useOnline.js'
import { useStudy } from '../hooks/StudyContext.jsx'
import useNoteQuiz from '../hooks/useNoteQuiz.js'
import usePractice from '../hooks/usePractice.js'
import useStudyCards from '../hooks/useStudyCards.js'
import { listAllNotes } from '../services/studyService.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import PracticeSession from '../components/PracticeSession.jsx'
import QuizMakerSheet from '../components/QuizMakerSheet.jsx'
import QuizNotePicker from '../components/QuizNotePicker.jsx'
import { editedAgo, noteTitle, plural, toneClass } from '../components/studyFormat.js'
import { isDue } from '../utils/cardSchedule.js'
import { countDue, courseCounts, deckCards, nextDueAt, weakGroups } from '../utils/practiceDeck.js'

const offlineWords = 'You are offline. Your cards are from the saved copy; practising saves each answer, so it needs a connection.'

function deckLabel(deck, courseById, noteTitles) {
  if (deck.note) return `${deck.weak ? 'Weak spots · ' : ''}${noteTitles.get(deck.note) ?? 'One note'}`
  if (deck.course) return `${deck.weak ? 'Weak spots · ' : ''}${courseById.get(deck.course)?.title ?? 'One course'}`
  return deck.weak ? 'Weak spots' : 'All due cards'
}

function Calm({ icon, title, children, action = null }) {
  return (
    <section className="practice-calm">
      <span className="practice-calm-mark" aria-hidden="true">{icon}</span>
      <h1>{title}</h1>
      {children}
      {action}
    </section>
  )
}

export default function StudyPracticePage() {
  const { courses } = useStudy()
  const online = useOnline()
  const { cards, loading, error, errorCode, reload, review, remove } = useStudyCards()
  const practice = usePractice(review)
  const [params, setParams] = useSearchParams()
  const [deck, setDeck] = useState({})
  const [notes, setNotes] = useState([])
  const [notesLoading, setNotesLoading] = useState(true)
  const [picking, setPicking] = useState(false)
  const [quizNote, setQuizNote] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const quiz = useNoteQuiz(quizNote?.id)

  useEffect(() => {
    let live = true
    listAllNotes()
      .then((list) => { if (live) setNotes(list) })
      .catch(() => {})
      .finally(() => { if (live) setNotesLoading(false) })
    return () => { live = false }
  }, [])

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const noteTitles = useMemo(() => new Map(notes.map((note) => [note.id, noteTitle(note)])), [notes])
  const counts = useMemo(() => courseCounts(cards), [cards])
  const weak = useMemo(() => weakGroups(cards), [cards])
  const due = countDue(cards)
  const weakCount = weak.reduce((sum, group) => sum + group.cards.length, 0)

  function begin(nextDeck, list = cards) {
    const chosen = deckCards(list, nextDeck)
    if (!chosen.length) return
    setDeck(nextDeck)
    practice.start(chosen)
  }

  // A link such as ?note=…&start=1 (from "Practise now") opens a round directly.
  useEffect(() => {
    if (loading || !params.get('start')) return
    const linked = { course: params.get('course') || undefined, note: params.get('note') || undefined, weak: params.get('weak') === '1' }
    setParams({}, { replace: true })
    if (online) begin(linked)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, params])

  // New questions were saved: read the list again.
  useEffect(() => {
    if (quiz.phase === 'done') reload()
  }, [quiz.phase, reload])

  async function practiseSaved(note) {
    setQuizNote(null)
    const fresh = await reload()
    if (fresh) begin({ note: note.id }, fresh)
  }

  async function confirmDelete() {
    await remove(deleting.id)
    practice.drop(deleting.id)
  }

  const sheets = (
    <>
      {picking && (
        <QuizNotePicker
          courseById={courseById}
          loading={notesLoading}
          notes={notes}
          onClose={() => setPicking(false)}
          onPick={(note) => { setPicking(false); setQuizNote(note) }}
        />
      )}
      {quizNote && (
        <QuizMakerSheet
          note={quizNote}
          onClose={() => setQuizNote(null)}
          onPickAnother={() => { setQuizNote(null); setPicking(true) }}
          onPractise={practiseSaved}
          session={quiz}
          title={noteTitle(quizNote)}
        />
      )}
      {deleting && (
        <ConfirmDialog confirmLabel="Delete card" onClose={() => setDeleting(null)} onConfirm={confirmDelete} title="Delete this card?">
          <p className="study-confirm-strong">{deleting.question}</p>
          <p>It leaves your practice for good. The note it came from stays as it is.</p>
        </ConfirmDialog>
      )}
    </>
  )

  if (practice.running) {
    const more = deckCards(cards, { ...deck, weak: false }).filter((card) => isDue(card)).length
    return (
      <>
        <PracticeSession
          courseById={courseById}
          label={deckLabel(deck, courseById, noteTitles)}
          moreDue={online ? more : 0}
          noteTitles={noteTitles}
          onAgain={() => begin({ ...deck, weak: false })}
          onDelete={setDeleting}
          practice={practice}
        />
        {sheets}
      </>
    )
  }

  if (loading) {
    return <div className="practice-page screen-body" aria-busy="true"><p className="empty-copy study-loading" role="status">Gathering your cards…</p></div>
  }

  if (errorCode === 'not_installed') {
    return (
      <div className="practice-page screen-body">
        <Calm icon={<ListChecks size={26} strokeWidth={1.6} />} title="Practice isn’t switched on yet">
          <p>{error} Once they are, you can turn any note into questions here and practise them in short rounds.</p>
        </Calm>
      </div>
    )
  }

  if (error) {
    return (
      <div className="practice-page screen-body">
        <Calm
          action={<button className="secondary-button" onClick={reload} type="button"><RotateCw size={16} aria-hidden="true" /> Try again</button>}
          icon={<CloudOff size={26} strokeWidth={1.6} />}
          title="Could not load your cards"
        >
          <p>{error}</p>
        </Calm>
      </div>
    )
  }

  if (!cards.length) {
    return (
      <div className="practice-page screen-body">
        <Calm
          action={(
            <button className="primary-button practice-calm-action" disabled={!online} onClick={() => setPicking(true)} type="button">
              <Sparkles size={16} aria-hidden="true" /> Make questions from a note
            </button>
          )}
          icon={<ListChecks size={26} strokeWidth={1.6} />}
          title="No practice questions yet"
        >
          <p>Pick a note and NEXUS Core writes questions from it. Keep the good ones, then practise a few each day. Cards you miss come back sooner.</p>
          {!online && <p className="practice-offline-line"><CloudOff size={15} aria-hidden="true" /> Making questions needs a connection.</p>}
        </Calm>
        {sheets}
      </div>
    )
  }

  const nextDue = nextDueAt(cards)
  const courseRows = courses.filter((course) => counts.has(course.id))

  return (
    <div className="practice-page screen-body">
      <header className="practice-head">
        <div>
          <h1>Practice</h1>
          <p>Short rounds of questions from your own notes.</p>
        </div>
        <button className="study-ghost-button" disabled={!online} onClick={() => setPicking(true)} type="button">
          <Plus size={16} aria-hidden="true" /> Make questions
        </button>
      </header>

      {!online && <p className="practice-offline" role="status"><CloudOff size={16} aria-hidden="true" />{offlineWords}</p>}

      <div className="practice-grid">
        <section className={`practice-hero${due ? '' : ' is-clear'}`} aria-labelledby="practice-due-title">
          <span className="study-kicker">Today</span>
          <p className="practice-hero-number" id="practice-due-title">
            <strong>{due}</strong> {due === 1 ? 'card' : 'cards'} to review
          </p>
          <p className="practice-hero-line">
            {due
              ? `About ${Math.max(1, Math.round(Math.min(due, 20) * 0.3))} min · ${plural(cards.length, 'card')} in all`
              : nextDue ? `All caught up. The next card is due ${editedAgo(nextDue)}.` : 'All caught up.'}
          </p>
          <button className="primary-button practice-start" disabled={!due || !online} onClick={() => begin({})} type="button">
            <ListChecks size={17} aria-hidden="true" /> {due > 20 ? 'Start a round of 20' : 'Start review'}
          </button>
        </section>

        <div className="practice-lists">
          <section className="practice-panel" aria-labelledby="practice-courses-title">
            <div className="study-section-head">
              <h2 id="practice-courses-title">By course</h2>
            </div>
            <ScrollArea className="practice-scroll" label="Courses with cards">
              <ul className="practice-rows">
                {courseRows.map((course) => {
                  const count = counts.get(course.id)
                  return (
                    <li className={`practice-row ${toneClass(course.color)}`} key={course.id}>
                      <span className="study-dot" aria-hidden="true" />
                      <span className="practice-row-copy">
                        <strong>{course.title}</strong>
                        <small>
                          {count.due ? <b>{count.due} due</b> : 'Nothing due'} · {plural(count.total, 'card')}
                          {count.weak > 0 && <> · <span className="practice-weak-text">{count.weak} weak</span></>}
                        </small>
                      </span>
                      <button className="practice-row-action" disabled={!online} onClick={() => begin({ course: course.id })} type="button">
                        {count.due ? 'Practise' : 'Extra round'}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          </section>

          <section className="practice-panel is-weak" aria-labelledby="practice-weak-title">
            <div className="study-section-head">
              <h2 id="practice-weak-title"><Flame size={16} aria-hidden="true" /> Weak spots</h2>
              {weakCount > 0 && (
                <button className="study-ghost-button" disabled={!online} onClick={() => begin({ weak: true })} type="button">
                  Practise all {weakCount}
                </button>
              )}
            </div>
            {weak.length ? (
              <ScrollArea className="practice-scroll" label="Notes with weak cards">
                <ul className="practice-rows">
                  {weak.map((group) => {
                    const course = courseById.get(group.courseId)
                    const target = group.noteId ? { note: group.noteId, weak: true } : { course: group.courseId, orphans: true, weak: true }
                    return (
                      <li className={`practice-row ${toneClass(course?.color)}`} key={group.key}>
                        <span className="practice-weak-count" aria-label={`${group.cards.length} weak`}>{group.cards.length}</span>
                        <span className="practice-row-copy">
                          <strong>{group.noteId ? (noteTitles.get(group.noteId) ?? 'A note') : 'From deleted notes'}</strong>
                          <small>{course?.title ?? 'Course'} · missed {plural(group.lapses, 'time')}</small>
                        </span>
                        <button className="practice-row-action" disabled={!online} onClick={() => begin(target)} type="button">Practise</button>
                      </li>
                    )
                  })}
                </ul>
              </ScrollArea>
            ) : (
              <p className="practice-quiet">Nothing weak right now. Cards you miss twice or more show up here until they settle.</p>
            )}
          </section>
        </div>
      </div>
      {sheets}
    </div>
  )
}
