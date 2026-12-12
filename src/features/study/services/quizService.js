// Quiz cards: asking NEXUS Core for them, keeping the approved ones, and
// recording each review.

import { readThrough } from '../../../services/offline/cache.js'
import { scheduleCard } from '../utils/cardSchedule.js'
import { raise, requireUser, StudyError, studyDb } from './studyClient.js'
import { invokeStudyFunction } from './studyFunctions.js'

// The table arrives with migration 17; until then the feature says so.
function check(error, operation) {
  if (error?.code === '42P01' || error?.code === 'PGRST205') {
    throw new StudyError('Quizzes are not switched on for this account yet.', 'not_installed')
  }
  raise(error, operation)
}

// Every card of the user. Personal scale, so filtering happens in the app.
export const listCards = () => readThrough('study:cards', async () => {
  const db = await studyDb()
  const { data, error } = await db.from('study_cards').select('*').order('due_at', { ascending: true }).limit(2000)
  check(error, 'Loading your cards')
  return data ?? []
})

// Returns { cards: [{ question, answer, choices, explanation }], usage }.
export async function requestCards(noteId, count = 8) {
  const data = await invokeStudyFunction('study-quiz', { noteId, count })
  if (!Array.isArray(data?.cards) || !data.cards.every((card) => card?.question && card?.answer && Array.isArray(card.choices))) {
    throw new StudyError('NEXUS Core sent unreadable questions. Try again.', 'invalid_response')
  }
  return data
}

// `note` needs id and course_id. `cards` are the ones the user kept.
export async function saveCards(userId, note, cards) {
  requireUser(userId)
  if (!cards.length) return []
  const db = await studyDb()
  const rows = cards.map((card) => ({
    user_id: userId,
    course_id: note.course_id,
    note_id: note.id,
    question: card.question,
    answer: card.answer,
    choices: card.choices,
    explanation: card.explanation ?? '',
  }))
  const { data, error } = await db.from('study_cards').insert(rows).select()
  check(error, 'Saving the cards')
  return data ?? []
}

// `rating` is one of again, hard, good, easy. Returns the updated card.
export async function reviewCard(card, rating) {
  const db = await studyDb()
  const { data, error } = await db.from('study_cards').update(scheduleCard(card, rating)).eq('id', card.id).select().single()
  check(error, 'Saving your answer')
  return data
}

export async function removeCard(id) {
  const db = await studyDb()
  const { error } = await db.from('study_cards').delete().eq('id', id)
  check(error, 'Deleting the card')
}
