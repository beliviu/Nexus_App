import { useState } from 'react'
import { Check, ListChecks, Pencil, RotateCcw, Sparkles, Undo2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AiUsageLine from '../../../components/ai/AiUsageLine.jsx'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAiUsage from '../../../hooks/useAiUsage.js'
import { useStudy } from '../hooks/StudyContext.jsx'
import { plural } from './studyFormat.js'

export const minQuizLength = 200
const counts = [5, 8, 12]
const textLimit = 600

// A calm line for "not switched on yet"; anything else is a plain error.
export function QuizMessage({ message, code }) {
  if (!message) return null
  const calm = code === 'not_installed' || code === 'not_deployed'
  return (
    <p className={calm ? 'quiz-calm' : 'form-message form-message-error'} role={calm ? 'status' : 'alert'}>{message}</p>
  )
}

function Draft({ draft, onChange }) {
  const [editing, setEditing] = useState(false)
  const multiple = draft.choices.length === 3
  const empty = !draft.question.trim() || !draft.answer.trim()
  return (
    <li className={`quiz-draft${draft.kept ? '' : ' is-discarded'}`}>
      <div className="quiz-draft-head">
        <span className="quiz-kind">{multiple ? 'Multiple choice' : 'Flashcard'}</span>
        {draft.kept && (
          <button
            aria-label={editing ? 'Done editing' : 'Edit question'}
            className="quiz-draft-tool"
            disabled={editing && empty}
            onClick={() => setEditing((value) => !value)}
            type="button"
          >
            {editing ? <Check size={16} /> : <Pencil size={15} />}
          </button>
        )}
        <button
          aria-pressed={!draft.kept}
          className={`quiz-draft-toggle${draft.kept ? '' : ' is-off'}`}
          onClick={() => { setEditing(false); onChange({ kept: !draft.kept }) }}
          type="button"
        >
          {draft.kept ? <><X size={15} aria-hidden="true" />Discard</> : <><Undo2 size={15} aria-hidden="true" />Keep</>}
        </button>
      </div>
      {editing ? (
        <div className="quiz-draft-edit">
          <label>
            <span>Question</span>
            <textarea maxLength={textLimit} onChange={(event) => onChange({ question: event.target.value })} rows={2} value={draft.question} />
          </label>
          <label>
            <span>Answer</span>
            <textarea maxLength={textLimit} onChange={(event) => onChange({ answer: event.target.value })} rows={2} value={draft.answer} />
          </label>
          {empty && <small className="quiz-draft-warn">A question and an answer are both needed.</small>}
        </div>
      ) : (
        <>
          <p className="quiz-draft-q">{draft.question}</p>
          <p className="quiz-draft-a"><Check size={14} aria-hidden="true" />{draft.answer}</p>
          {multiple && draft.kept && <p className="quiz-draft-wrong">Wrong options: {draft.choices.join(' · ')}</p>}
        </>
      )}
    </li>
  )
}

// "Make questions" for one note. `session` is the useNoteQuiz() result, owned by
// the opener so closing the sheet never loses generated questions.
//
//   note       { id, course_id }
//   length     plain-text length of the note, when known
//   prepare    runs before asking (the editor passes its flush())
//   blocked    a reason saving is not possible right now
//   onPickAnother  shown on the first step when the note was picked from a list
//   onPractise     replaces the default "open the practice page for this note"
export default function QuizMakerSheet({ session, note, title, length, prepare, blocked, onPickAnother, onPractise, onClose }) {
  const ai = useAiUsage()
  const { userId } = useStudy()
  const navigate = useNavigate()
  const [count, setCount] = useState(8)
  const { phase, drafts, error, errorCode } = session
  const tooShort = length !== undefined && length < minQuizLength
  const spent = ai.usage?.remaining === 0
  const kept = drafts.filter((draft) => draft.kept)
  const incomplete = kept.some((draft) => !draft.question.trim() || !draft.answer.trim())

  function close() {
    // Closing while it works cancels; a finished one starts fresh next time.
    if (phase === 'generating' || phase === 'done') session.reset()
    onClose()
  }

  function practise() {
    session.reset()
    onClose()
    if (onPractise) onPractise(note)
    else navigate(`/study/practice?note=${note.id}&start=1`)
  }

  let body
  if (phase === 'generating') {
    body = (
      <div className="note-summary-working" role="status">
        <span aria-hidden="true" className="note-summary-pulse"><i /><i /><i /></span>
        <p><strong>NEXUS Core is writing questions from “{title}”…</strong></p>
        <p>This usually takes a few seconds. Closing this sheet cancels it.</p>
        <button className="secondary-button" onClick={session.reset} type="button">Stop</button>
      </div>
    )
  } else if (phase === 'done') {
    body = (
      <div className="note-summary-done" role="status">
        <Check aria-hidden="true" size={26} />
        <p><strong>{plural(session.saved, 'question')} saved.</strong> They are ready to practise now.</p>
        <div className="note-summary-actions">
          <button className="secondary-button" onClick={close} type="button">Close</button>
          <button className="primary-button" onClick={practise} type="button"><ListChecks aria-hidden="true" size={16} />Practise now</button>
        </div>
      </div>
    )
  } else if (phase === 'review' || phase === 'saving') {
    const saving = phase === 'saving'
    body = (
      <>
        <p className="note-summary-hint">
          Keep the good ones, discard the rest. Tap the pencil to fix wording. Nothing is saved yet.
        </p>
        <ol className="quiz-drafts">
          {drafts.map((draft) => (
            <Draft draft={draft} key={draft.key} onChange={(changes) => session.update(draft.key, changes)} />
          ))}
        </ol>
        {blocked && <p className="note-summary-hint">{blocked}</p>}
        <QuizMessage code={errorCode} message={error} />
        <div className="note-summary-actions is-sticky">
          <button className="secondary-button" disabled={saving} onClick={() => { session.reset(); onClose() }} type="button">Discard all</button>
          <button className="secondary-button" disabled={saving || spent} onClick={() => session.generate(count, prepare)} title="Uses another AI request" type="button">
            <RotateCcw aria-hidden="true" size={15} />Again
          </button>
          {!blocked && (
            <button className="primary-button" disabled={saving || !kept.length || incomplete} onClick={() => session.save(userId, note)} type="button">
              {saving ? 'Saving…' : kept.length ? `Save ${plural(kept.length, 'question')}` : 'Keep at least one'}
            </button>
          )}
        </div>
      </>
    )
  } else {
    body = (
      <>
        <p className="note-summary-intro">
          NEXUS Core writes practice questions from <strong>{title}</strong>, with answers and, where it can,
          three wrong options for multiple choice. When you press Make questions, this note’s text is sent to
          Google Gemini. It uses one AI request, and you choose which questions to keep before anything is saved.
        </p>
        <div className="quiz-count">
          <span id="quiz-count-label">How many</span>
          <div aria-labelledby="quiz-count-label" className="study-chips" role="radiogroup">
            {counts.map((value) => (
              <button aria-checked={count === value} className="study-chip" key={value} onClick={() => setCount(value)} role="radio" type="button">
                {value}
              </button>
            ))}
          </div>
        </div>
        <AiUsageLine ai={ai} />
        <QuizMessage code={errorCode} message={error} />
        {tooShort && <p className="note-summary-hint">This note is too short to make questions from. Write a bit more first (at least {minQuizLength} characters).</p>}
        <div className="note-summary-actions">
          {onPickAnother && <button className="secondary-button" onClick={onPickAnother} type="button">Pick another note</button>}
          <button className="primary-button" disabled={tooShort || spent} onClick={() => session.generate(count, prepare)} type="button">
            <Sparkles aria-hidden="true" size={16} />Make questions
          </button>
        </div>
      </>
    )
  }

  return (
    <BottomSheet icon={<ListChecks size={18} />} onClose={close} title="Make questions">
      <div className="note-summary quiz-maker">{body}</div>
    </BottomSheet>
  )
}
