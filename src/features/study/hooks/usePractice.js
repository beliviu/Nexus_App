import { useCallback, useRef, useState } from 'react'
import { isNetworkError, isOffline } from '../../../services/offline/cache.js'

// One practice round over a fixed set of cards.
//
// A missed card ('again') goes back into the queue a few cards later, so it
// returns in the same round (up to `maxTries` times). Each answer is saved
// through `review(card, rating)` before the round moves on.
//
//   start(cards)        begins a round
//   answer(rating)      saves the rating for the current card; resolves to
//                       the updated card, or null when saving failed
//   next()              moves to the next card (after a multiple-choice reply)
//   drop(id)            takes a deleted card out of the round
//   stop()              ends the round early
const returnGap = 3
const maxTries = 4

export default function usePractice(review) {
  const [queue, setQueue] = useState([])
  const [position, setPosition] = useState(0)
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const tries = useRef({})

  const start = useCallback((cards) => {
    tries.current = {}
    setQueue(cards)
    setPosition(0)
    setResults({})
    setError('')
    setRunning(true)
  }, [])

  const current = running ? queue[position] ?? null : null
  const finished = running && position >= queue.length

  const answer = useCallback(async (rating, { advance = true } = {}) => {
    const card = queue[position]
    if (!card || saving) return null
    setSaving(true)
    setError('')
    try {
      const updated = await review(card, rating)
      const count = (tries.current[card.id] ?? 0) + 1
      tries.current[card.id] = count
      setResults((all) => ({
        ...all,
        [card.id]: { question: card.question, first: all[card.id]?.first ?? rating, last: rating, misses: (all[card.id]?.misses ?? 0) + (rating === 'again' ? 1 : 0) },
      }))
      setQueue((list) => {
        const next = list.map((item) => (item.id === card.id ? updated : item))
        if (rating === 'again' && count < maxTries) {
          next.splice(Math.min(position + 1 + returnGap, next.length), 0, updated)
        }
        return next
      })
      if (advance) setPosition((value) => value + 1)
      return updated
    } catch (saveError) {
      setError(isOffline()
        ? 'You are offline, so this answer was not saved. Reconnect, then answer again.'
        : isNetworkError(saveError) ? 'NEXUS could not be reached, so this answer was not saved. Answer again in a moment.' : saveError.message)
      return null
    } finally {
      setSaving(false)
    }
  }, [position, queue, review, saving])

  const next = useCallback(() => {
    setError('')
    setPosition((value) => value + 1)
  }, [])

  const drop = useCallback((id) => {
    setPosition(queue.slice(0, position).filter((item) => item.id !== id).length)
    setQueue(queue.filter((item) => item.id !== id))
    setResults((all) => {
      const others = { ...all }
      delete others[id]
      return others
    })
  }, [position, queue])

  const stop = useCallback(() => {
    setRunning(false)
    setQueue([])
    setPosition(0)
    setError('')
  }, [])

  // Cards counted once each, however often they came back.
  const unique = new Set(queue.map((card) => card.id)).size
  const left = Math.max(queue.length - position, 0)
  // The current card already came up earlier in this round.
  const repeat = Boolean(current) && queue.slice(0, position).some((card) => card.id === current.id)

  return {
    running,
    current,
    repeat,
    finished,
    position,
    total: queue.length,
    unique,
    left,
    results,
    saving,
    error,
    start,
    answer,
    next,
    drop,
    stop,
    clearError: () => setError(''),
  }
}
