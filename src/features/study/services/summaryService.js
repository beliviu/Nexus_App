// Asking NEXUS Core to summarise a note, and adding an approved summary to it.

import { documentToPlainText } from '../utils/noteText.js'
import { withSummary } from '../utils/noteSummary.js'
import { StudyError } from './studyClient.js'
import { invokeStudyFunction } from './studyFunctions.js'
import { getNote, saveNoteContent } from './studyService.js'

// Returns { summary: { overview, points, terms }, usage }.
export async function requestSummary(noteId) {
  const data = await invokeStudyFunction('study-summary', { noteId })
  if (!Array.isArray(data?.summary?.points) || !Array.isArray(data.summary.terms)) {
    throw new StudyError('NEXUS Core sent an unreadable summary. Try again.', 'invalid_response')
  }
  return data
}

// For places without a live editor. Reads the latest copy and saves with its
// version, so an edit made in between is never overwritten.
export async function saveSummaryToNote(noteId, summary) {
  const note = await getNote(noteId)
  const body = withSummary(note.body, summary)
  return saveNoteContent(noteId, { title: note.title, body, plain_text: documentToPlainText(body) }, note.version)
}
