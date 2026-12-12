import { useCallback, useEffect, useRef, useState } from 'react'
import { listCards, removeCard, reviewCard } from '../services/quizService.js'

// Every quiz card of the user, kept in step with reviews and deletions.
//
// `errorCode` is 'not_installed' before migration 17 is applied, so pages can
// explain it calmly instead of showing a failure.
export default function useStudyCards() {
  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const requestId = useRef(0)

  // Resolves to the fresh list, or null when it could not be read.
  const reload = useCallback(async () => {
    const current = ++requestId.current
    try {
      const next = await listCards()
      if (current !== requestId.current) return next
      setCards(next)
      setError(null)
      return next
    } catch (loadError) {
      if (current === requestId.current) setError({ message: loadError.message, code: loadError.code })
      return null
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => { reload() }, [reload])

  // Saves one answer and returns the card with its new schedule.
  const review = useCallback(async (card, rating) => {
    const updated = await reviewCard(card, rating)
    const next = { ...card, ...updated }
    setCards((list) => list.map((item) => (item.id === card.id ? next : item)))
    return next
  }, [])

  const remove = useCallback(async (id) => {
    await removeCard(id)
    setCards((list) => list.filter((item) => item.id !== id))
  }, [])

  return {
    cards,
    loading,
    error: error?.message ?? '',
    errorCode: error?.code ?? '',
    reload,
    review,
    remove,
  }
}
