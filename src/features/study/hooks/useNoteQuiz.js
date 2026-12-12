import { useCallback, useEffect, useRef, useState } from 'react'
import { requestCards, saveCards } from '../services/quizService.js'

// One "Make questions" session for a note, shaped like useNoteSummary.
//
// phase: 'idle' → 'generating' → 'review' → 'saving' → 'done'
// An error returns to the phase it came from, with `error` (and `errorCode`)
// set. Nothing is written before save() is called, and only the drafts the
// user kept are saved.
//
//   drafts   [{ key, question, answer, choices, explanation, kept }]
//   generate(count, prepare?)  `prepare` runs first (the editor's flush()).
//   update(key, changes)       edit or keep/discard one draft.
//   save(userId, note)         note needs id and course_id.
export default function useNoteQuiz(noteId) {
  const [phase, setPhase] = useState('idle')
  const [drafts, setDrafts] = useState([])
  const [saved, setSaved] = useState(0)
  const [error, setError] = useState(null)
  // Bumped on reset, so a late answer for an abandoned request is ignored.
  const session = useRef(0)

  const reset = useCallback(() => {
    session.current += 1
    setPhase('idle')
    setDrafts([])
    setSaved(0)
    setError(null)
  }, [])

  useEffect(() => reset, [noteId, reset])

  const generate = useCallback(async (count, prepare) => {
    const current = ++session.current
    const hadDrafts = drafts.length > 0
    setPhase('generating')
    setError(null)
    try {
      await prepare?.()
      const { cards } = await requestCards(noteId, count)
      if (current !== session.current) return
      setDrafts(cards.map((card, index) => ({ ...card, key: `${current}-${index}`, kept: true })))
      setPhase('review')
    } catch (requestError) {
      if (current !== session.current) return
      setError({ message: requestError.message, code: requestError.code })
      // A failed "again" keeps the questions that were on screen.
      setPhase(hadDrafts ? 'review' : 'idle')
    }
  }, [drafts.length, noteId])

  const update = useCallback((key, changes) => {
    setDrafts((list) => list.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)))
  }, [])

  const save = useCallback(async (userId, note) => {
    const kept = drafts
      .filter((draft) => draft.kept)
      .map((draft) => ({ ...draft, question: draft.question.trim(), answer: draft.answer.trim() }))
    if (!kept.length || kept.some((draft) => !draft.question || !draft.answer)) return false
    const current = session.current
    setPhase('saving')
    setError(null)
    try {
      const rows = await saveCards(userId, note, kept.map(({ question, answer, choices, explanation }) => ({ question, answer, choices, explanation })))
      if (current === session.current) {
        setSaved(rows.length || kept.length)
        setPhase('done')
      }
      return true
    } catch (saveError) {
      if (current === session.current) {
        setError({ message: saveError.message, code: saveError.code })
        setPhase('review')
      }
      return false
    }
  }, [drafts])

  return {
    phase,
    drafts,
    saved,
    error: error?.message ?? '',
    errorCode: error?.code ?? '',
    generate,
    update,
    save,
    reset,
  }
}
