import { useCallback, useEffect, useRef, useState } from 'react'
import { requestTreeDraft, saveTreeDraft } from '../services/treeAiService.js'
import { draftProblem, emptyChoices, linkId } from '../utils/treeProposal.js'
import { useStudy } from './StudyContext.jsx'

// One "Generate Knowledge Tree" session for a course, or for one chapter of it
// when `topicId` is given.
//
// phase: 'idle' → 'generating' → 'review' → 'saving' → 'done'
// An error returns to the phase it came from, with `error` set. Nothing is
// written before save() is called.
export default function useTreeDraft(courseId, topicId = '') {
  const { userId, refresh } = useStudy()
  const [phase, setPhase] = useState('idle')
  const [result, setResult] = useState(null)
  const [choices, setChoices] = useState(emptyChoices)
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState('')
  // Bumped on reset, so a late answer for an abandoned request is ignored.
  const session = useRef(0)

  const reset = useCallback(() => {
    session.current += 1
    setPhase('idle')
    setResult(null)
    setChoices(emptyChoices())
    setSaved(null)
    setError('')
  }, [])

  useEffect(() => reset, [courseId, topicId, reset])

  const generate = useCallback(async () => {
    const current = ++session.current
    setPhase('generating')
    setError('')
    try {
      const next = await requestTreeDraft(courseId, topicId)
      if (current !== session.current) return
      setResult(next)
      setChoices(emptyChoices())
      setPhase('review')
    } catch (requestError) {
      if (current !== session.current) return
      setError(requestError.message)
      setPhase('idle')
    }
  }, [courseId, topicId])

  const draft = result?.proposal ?? null

  const toggleConcept = useCallback((key) => {
    setChoices((current) => {
      const excluded = new Set(current.excluded)
      if (excluded.has(key)) excluded.delete(key)
      else excluded.add(key)
      return { ...current, excluded }
    })
  }, [])

  const renameConcept = useCallback((key, title) => {
    setChoices((current) => ({ ...current, titles: { ...current.titles, [key]: title } }))
  }, [])

  const toggleLink = useCallback((link) => {
    setChoices((current) => {
      const droppedLinks = new Set(current.droppedLinks)
      const id = linkId(link)
      if (droppedLinks.has(id)) droppedLinks.delete(id)
      else droppedLinks.add(id)
      return { ...current, droppedLinks }
    })
  }, [])

  // Resolves to true when saved.
  const save = useCallback(async () => {
    if (!draft) return false
    setPhase('saving')
    setError('')
    try {
      const outcome = await saveTreeDraft(userId, courseId, draft, choices)
      await refresh({ quiet: true })
      setSaved(outcome)
      setPhase('done')
      return true
    } catch (saveError) {
      setError(saveError.message)
      setPhase('review')
      return false
    }
  }, [choices, courseId, draft, refresh, userId])

  return {
    phase,
    draft,
    notes: result?.notes ?? null,
    usage: result?.usage ?? null,
    choices,
    saved,
    error,
    problem: draft ? draftProblem(draft, choices) : '',
    generate,
    toggleConcept,
    renameConcept,
    toggleLink,
    save,
    reset,
  }
}
