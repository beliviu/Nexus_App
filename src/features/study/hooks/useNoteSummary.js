import { useCallback, useEffect, useRef, useState } from 'react'
import { requestSummary, saveSummaryToNote } from '../services/summaryService.js'

// One "Summarise" session for a note.
//
// phase: 'idle' → 'generating' → 'review' → 'saving' → 'done'
// An error returns to the phase it came from, with `error` set. Nothing is
// written before save() is called.
//
//   generate(prepare?)  `prepare` runs first: the editor passes its flush() so
//                       the newest text is what gets summarised.
//   save(apply?)        `apply(summary)` adds it to a live editor; without it
//                       the stored note is updated. Resolves to true when done.
export default function useNoteSummary(noteId) {
  const [phase, setPhase] = useState('idle')
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')
  // Bumped on reset, so a late answer for an abandoned request is ignored.
  const session = useRef(0)

  const reset = useCallback(() => {
    session.current += 1
    setPhase('idle')
    setSummary(null)
    setError('')
  }, [])

  useEffect(() => reset, [noteId, reset])

  const generate = useCallback(async (prepare) => {
    const current = ++session.current
    setPhase('generating')
    setError('')
    try {
      await prepare?.()
      const next = await requestSummary(noteId)
      if (current !== session.current) return
      setSummary(next.summary)
      setPhase('review')
    } catch (requestError) {
      if (current !== session.current) return
      setError(requestError.message)
      // A failed "again" keeps the summary that was on screen.
      setPhase(summary ? 'review' : 'idle')
    }
  }, [noteId, summary])

  const save = useCallback(async (apply) => {
    if (!summary) return false
    const current = session.current
    setPhase('saving')
    setError('')
    try {
      if (apply) await apply(summary)
      else await saveSummaryToNote(noteId, summary)
      if (current === session.current) setPhase('done')
      return true
    } catch (saveError) {
      if (current === session.current) {
        setError(saveError.message)
        setPhase('review')
      }
      return false
    }
  }, [noteId, summary])

  return { phase, summary, error, generate, save, reset }
}
