import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, CircleCheck, CircleX, RotateCcw, Trash2, X } from 'lucide-react'
import { ScrollArea } from '../../../components/layout/OneScreen.jsx'
import { ratings } from '../utils/cardSchedule.js'
import { nextGap, shuffle } from '../utils/practiceDeck.js'
import { plural, toneClass } from './studyFormat.js'

const ratingLabels = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' }
const letters = ['A', 'B', 'C', 'D']

// Keys belong to the round only while nothing else wants them: no open sheet,
// no text field, and Enter/Space on a focused button press that button.
function keyIsFree(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return false
  if (document.querySelector('dialog[open]')) return false
  const target = event.target
  if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return false
  if ((event.key === 'Enter' || event.key === ' ') && target.closest?.('button, a')) return false
  return true
}

// One card on screen. Keyed by card and position, so each turn starts fresh.
function PracticeItem({ card, course, noteTitle, again, saving, onAnswer, onNext }) {
  const multiple = card.choices?.length === 3
  const [options] = useState(() => (multiple ? shuffle([card.answer, ...card.choices]) : []))
  const [revealed, setRevealed] = useState(false)
  const [picked, setPicked] = useState(null)
  const nextRef = useRef(null)
  const cardRef = useRef(null)

  useEffect(() => { cardRef.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    if (picked !== null || revealed) nextRef.current?.focus({ preventScroll: true })
  }, [picked, revealed])

  async function pick(option) {
    if (picked !== null || saving) return
    setPicked(option)
    const saved = await onAnswer(option === card.answer ? 'good' : 'again', { advance: false })
    if (!saved) setPicked(null)
  }

  useEffect(() => {
    function handleKey(event) {
      if (!keyIsFree(event)) return
      const number = Number(event.key)
      if (multiple) {
        if (picked === null && number >= 1 && number <= 4) { event.preventDefault(); pick(options[number - 1]) }
        else if (picked === null && /^[a-d]$/i.test(event.key)) { event.preventDefault(); pick(options[letters.indexOf(event.key.toUpperCase())]) }
        else if (picked !== null && !saving && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight')) { event.preventDefault(); onNext() }
      } else if (!revealed && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        setRevealed(true)
      } else if (revealed && number >= 1 && number <= 4 && !saving) {
        event.preventDefault()
        onAnswer(ratings[number - 1])
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  const right = picked !== null && picked === card.answer
  const showAnswer = revealed || picked !== null

  return (
    <>
      <article aria-live="polite" className={`practice-card ${toneClass(course?.color)}`} ref={cardRef} tabIndex={-1}>
        <p className="practice-card-meta">
          <span className="study-dot" aria-hidden="true" />
          <span className="practice-card-source">{course?.title ?? 'Course'}{noteTitle ? ` · ${noteTitle}` : ''}</span>
          {again && <span className="practice-again-tag"><RotateCcw size={12} aria-hidden="true" />Back again</span>}
        </p>
        <ScrollArea className="practice-card-body" label="Question">
          <p className="practice-question">{card.question}</p>
          {multiple && picked !== null && (
            <div className={`practice-feedback ${right ? 'is-right' : 'is-wrong'}`}>
              <strong>{right ? <><CircleCheck size={17} aria-hidden="true" />Right</> : <><CircleX size={17} aria-hidden="true" />Not quite. It comes back later.</>}</strong>
              {!right && <p>Answer: {card.answer}</p>}
              {card.explanation && <p className="practice-explain">{card.explanation}</p>}
            </div>
          )}
          {!multiple && showAnswer && (
            <div className="practice-answer">
              <span className="practice-answer-label">Answer</span>
              <p>{card.answer}</p>
              {card.explanation && <p className="practice-explain">{card.explanation}</p>}
            </div>
          )}
        </ScrollArea>
      </article>

      <div className="practice-actions">
        {multiple ? (
          <>
            <div className="practice-options" role="group" aria-label="Choose an answer">
              {options.map((option, index) => {
                const state = picked === null ? '' : option === card.answer ? ' is-right' : option === picked ? ' is-wrong' : ' is-dim'
                return (
                  <button className={`practice-option${state}`} disabled={picked !== null || saving} key={option} onClick={() => pick(option)} type="button">
                    <kbd aria-hidden="true">{letters[index]}</kbd>
                    <span>{option}</span>
                    {picked !== null && option === card.answer && <Check size={16} aria-label="Right answer" />}
                  </button>
                )
              })}
            </div>
            {picked !== null && (
              <button className="primary-button practice-next" disabled={saving} onClick={onNext} ref={nextRef} type="button">
                {saving ? 'Saving…' : <>Next<ArrowRight size={16} aria-hidden="true" /></>}
              </button>
            )}
          </>
        ) : revealed ? (
          <div className="practice-ratings" role="group" aria-label="How well did you know it?">
            {ratings.map((rating, index) => (
              <button
                className={`practice-rating is-${rating}`}
                disabled={saving}
                key={rating}
                onClick={() => onAnswer(rating)}
                ref={rating === 'good' ? nextRef : undefined}
                type="button"
              >
                <strong>{ratingLabels[rating]}</strong>
                <small>{nextGap(card, rating)}</small>
                <kbd aria-hidden="true">{index + 1}</kbd>
              </button>
            ))}
          </div>
        ) : (
          <button className="primary-button practice-reveal" onClick={() => setRevealed(true)} type="button">
            Show answer <kbd aria-hidden="true">Space</kbd>
          </button>
        )}
      </div>
    </>
  )
}

function Summary({ practice, moreDue, onAgain, onClose }) {
  const results = Object.values(practice.results)
  const firstTime = results.filter((result) => result.first !== 'again').length
  const missed = results.filter((result) => result.misses > 0)
  return (
    <section className="practice-summary" aria-labelledby="practice-summary-title">
      <span className="practice-summary-mark" aria-hidden="true"><Check size={24} /></span>
      <h2 id="practice-summary-title">Round done</h2>
      <dl className="practice-summary-numbers">
        <div><dt>Practised</dt><dd>{results.length}</dd></div>
        <div><dt>Right first time</dt><dd>{firstTime}</dd></div>
        <div className={missed.length ? 'is-missed' : ''}><dt>Missed</dt><dd>{missed.length}</dd></div>
      </dl>
      {missed.length > 0 && (
        <ScrollArea className="practice-summary-missed" label="Worth another look">
          <h3>Worth another look</h3>
          <ul>{missed.map((result) => <li key={result.question}>{result.question}</li>)}</ul>
        </ScrollArea>
      )}
      <p className="practice-summary-note">
        {missed.length ? 'Missed cards come back in about ten minutes, then further apart as you get them right.' : 'Every card is scheduled further out now. Nice and steady.'}
      </p>
      <div className="practice-summary-actions">
        <button className="secondary-button" onClick={onClose} type="button">Done</button>
        {moreDue > 0 && (
          <button className="primary-button" onClick={onAgain} type="button">Keep going ({plural(moreDue, 'card')})</button>
        )}
      </div>
    </section>
  )
}

// A practice round: one card at a time, then a short summary.
//
//   practice   the usePractice() result
//   label      what is being practised ("All due cards", a course, a note)
//   courseById / noteTitles  for the line above each question
//   moreDue    cards of the same kind still due after this round
export default function PracticeSession({ practice, label, courseById, noteTitles, moreDue, onAgain, onDelete }) {
  const { current, finished, position, total, left } = practice

  if (finished || (!current && practice.running)) {
    return (
      <div className="practice-page is-session screen-body">
        <Summary moreDue={moreDue} onAgain={onAgain} onClose={practice.stop} practice={practice} />
      </div>
    )
  }

  const progress = total ? Math.round((position / total) * 100) : 0
  return (
    <div className="practice-page is-session screen-body">
      <div className="practice-top">
        <button className="study-back" onClick={practice.stop} type="button"><X size={16} aria-hidden="true" /> End</button>
        <div className="practice-top-copy">
          <span className="practice-top-label">{label}</span>
          <div aria-label="Progress" aria-valuemax={total} aria-valuemin={0} aria-valuenow={position} className="practice-progress" role="progressbar">
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
        <span className="practice-left">{left} left</span>
        <button aria-label="Delete this card" className="practice-icon" onClick={() => onDelete(current)} title="Delete this card" type="button">
          <Trash2 size={16} />
        </button>
      </div>
      {practice.error && (
        <p className="form-message form-message-error practice-error" role="alert">
          <span>{practice.error}</span>
          <button className="text-button" onClick={practice.clearError} type="button">Dismiss</button>
        </p>
      )}
      <PracticeItem
        again={practice.repeat}
        card={current}
        course={courseById.get(current.course_id)}
        key={`${current.id}-${position}`}
        noteTitle={current.note_id ? noteTitles.get(current.note_id) : ''}
        onAnswer={practice.answer}
        onNext={practice.next}
        saving={practice.saving}
      />
    </div>
  )
}
