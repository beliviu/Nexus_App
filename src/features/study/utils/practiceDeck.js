// Which cards a practice round uses, and the numbers the practice page shows.
import { isDue, isWeak, scheduleCard } from './cardSchedule.js'

export const roundSize = 20

const byDue = (a, b) => new Date(a.due_at) - new Date(b.due_at)
const byLapses = (a, b) => (b.lapses ?? 0) - (a.lapses ?? 0) || byDue(a, b)

// `deck` is { course?, note?, orphans?, weak? } (orphans: cards whose note was
// deleted). Due cards first; a course or note with
// nothing due offers all its cards as extra practice. Weak cards are
// practised whether they are due or not.
export function deckCards(cards, deck = {}, now = new Date()) {
  let pool = cards
  if (deck.course) pool = pool.filter((card) => card.course_id === deck.course)
  if (deck.note) pool = pool.filter((card) => card.note_id === deck.note)
  if (deck.orphans) pool = pool.filter((card) => !card.note_id)
  if (deck.weak) return pool.filter(isWeak).sort(byLapses).slice(0, roundSize)
  const due = pool.filter((card) => isDue(card, now)).sort(byDue)
  if (due.length || !(deck.course || deck.note)) return due.slice(0, roundSize)
  return [...pool].sort(byDue).slice(0, roundSize)
}

export function countDue(cards, now = new Date()) {
  return cards.filter((card) => isDue(card, now)).length
}

// The next time something becomes due, when nothing is due now.
export function nextDueAt(cards, now = new Date()) {
  const later = cards.filter((card) => !isDue(card, now)).sort(byDue)
  return later[0]?.due_at ?? null
}

// Per course: how many cards, how many due, how many weak.
export function courseCounts(cards, now = new Date()) {
  const counts = new Map()
  for (const card of cards) {
    const entry = counts.get(card.course_id) ?? { total: 0, due: 0, weak: 0 }
    entry.total += 1
    if (isDue(card, now)) entry.due += 1
    if (isWeak(card)) entry.weak += 1
    counts.set(card.course_id, entry)
  }
  return counts
}

// Weak cards grouped by the note they came from (null when the note is gone),
// most-missed first.
export function weakGroups(cards) {
  const groups = new Map()
  for (const card of cards.filter(isWeak)) {
    const key = `${card.course_id}:${card.note_id ?? ''}`
    const group = groups.get(key) ?? { key, courseId: card.course_id, noteId: card.note_id ?? null, cards: [], lapses: 0 }
    group.cards.push(card)
    group.lapses += card.lapses ?? 0
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.lapses - a.lapses)
}

// "10 min", "1 day", "3 days": when a card would come back after `rating`.
export function nextGap(card, rating) {
  if (rating === 'again') return '10 min'
  const days = scheduleCard(card, rating).interval_days
  return days === 1 ? '1 day' : `${days} days`
}

export function shuffle(list) {
  const copy = [...list]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy
}
