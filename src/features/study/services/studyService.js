// Courses, topics and notes. Every call goes through the signed-in user's
// Supabase session, so row-level security is the access check.

import { readOffline, readThrough, removeOffline, saveOffline } from '../../../services/offline/cache.js'
import { rememberedPaper } from '../canvas/paperPreference.js'
import { emptyBodyFor } from '../utils/noteText.js'
import { raise, requireUser, StudyError, studyDb } from './studyClient.js'
import {
  validateCourse,
  validateNoteContent,
  validateNoteMeta,
  validateTopic,
} from './validation.js'

const noteListColumns = 'id,course_id,topic_id,title,preview,version,created_at,updated_at'

// ---------- Courses ----------

export const listCourses = () => readThrough('study:courses', async () => {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_courses')
    .select('*')
    .order('archived', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(200)
  raise(error, 'Loading courses')
  return data ?? []
})

export async function createCourse(userId, input) {
  requireUser(userId)
  const db = await studyDb()
  const { data, error } = await db
    .from('study_courses')
    .insert({ ...validateCourse(input), user_id: userId })
    .select()
    .single()
  raise(error, 'Creating the course')
  return data
}

export async function updateCourse(id, input) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_courses')
    .update(validateCourse(input))
    .eq('id', id)
    .select()
    .single()
  raise(error, 'Saving the course')
  return data
}

// Deleting a course deletes its topics, notes and concepts too (cascade).
export async function removeCourse(id) {
  const db = await studyDb()
  const { error } = await db.from('study_courses').delete().eq('id', id)
  raise(error, 'Deleting the course')
}

// ---------- Topics ----------

export const listTopics = () => readThrough('study:topics', async () => {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_topics')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(2000)
  raise(error, 'Loading topics')
  return data ?? []
})

export async function createTopic(userId, courseId, input) {
  requireUser(userId)
  const db = await studyDb()
  const { data, error } = await db
    .from('study_topics')
    .insert({ ...validateTopic(input), course_id: courseId, user_id: userId })
    .select()
    .single()
  raise(error, 'Creating the topic')
  return data
}

export async function updateTopic(id, input) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_topics')
    .update(validateTopic(input))
    .eq('id', id)
    .select()
    .single()
  raise(error, 'Saving the topic')
  return data
}

// Notes and concepts in a deleted topic stay; they just lose the topic.
export async function removeTopic(id) {
  const db = await studyDb()
  const { error } = await db.from('study_topics').delete().eq('id', id)
  raise(error, 'Deleting the topic')
}

// ---------- Notes ----------

// Lists never carry the full body: only a short preview.
export const listNotes = (courseId) => readThrough(`study:notes:${courseId}`, async () => {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .select(noteListColumns)
    .eq('course_id', courseId)
    .order('updated_at', { ascending: false })
    .limit(500)
  raise(error, 'Loading notes')
  return data ?? []
})

export const listRecentNotes = (limit = 6) => readThrough(`study:recent:${limit}`, async () => {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .select(noteListColumns)
    .order('updated_at', { ascending: false })
    .limit(limit)
  raise(error, 'Loading recent notes')
  return data ?? []
})

// Which of a course's notes are Free pages, for the icon in the list. The list
// never carries bodies, so this asks the database for the marker alone; if it
// cannot be read the list simply shows no icons.
export async function listCanvasNoteIds(courseId) {
  try {
    const db = await studyDb()
    const { data, error } = await db.from('study_notes').select('id').eq('course_id', courseId).eq('body->>type', 'canvas').limit(500)
    return error ? [] : (data ?? []).map((row) => row.id)
  } catch {
    return []
  }
}

export const getNote = (id) => readThrough(`study:note:${id}`, async () => {
  const db = await studyDb()
  const { data, error } = await db.from('study_notes').select('*').eq('id', id).maybeSingle()
  raise(error, 'Opening the note')
  if (!data) throw new StudyError('That note was not found.', 'not_found')
  return data
})

export async function createNote(userId, { course_id: courseId, topic_id: topicId = null, title = '', kind = 'doc' }) {
  requireUser(userId)
  if (!courseId) throw new Error('Pick a course for this note.')
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .insert({
      ...validateNoteMeta({ title, topic_id: topicId }),
      body: emptyBodyFor(kind, kind === 'canvas' ? rememberedPaper() : undefined),
      plain_text: '',
      course_id: courseId,
      user_id: userId,
    })
    .select(noteListColumns)
    .single()
  raise(error, 'Creating the note')
  return data
}

// Saves with "where version = the one I loaded". If another device saved in
// between, nothing is written and a StudyError with code 'conflict' is thrown.
export async function saveNoteContent(id, content, expectedVersion) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .update(validateNoteContent(content))
    .eq('id', id)
    .eq('version', expectedVersion)
    .select('id,version,updated_at')
    .maybeSingle()
  raise(error, 'Saving the note')
  if (!data) throw new StudyError('This note was changed somewhere else.', 'conflict')
  // Keep the saved copy in step, or offline would show the text from before.
  const saved = await readOffline(`study:note:${id}`)
  if (saved) saveOffline(`study:note:${id}`, { ...saved, ...content, ...data })
  return data
}

// Rename or move to another topic from a list, without opening the editor.
export async function updateNoteMeta(id, input) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .update(validateNoteMeta(input))
    .eq('id', id)
    .select(noteListColumns)
    .single()
  raise(error, 'Saving the note')
  return data
}

// Concepts that point at this note keep existing; they just lose the link.
export async function removeNote(id) {
  const db = await studyDb()
  const { error } = await db.from('study_notes').delete().eq('id', id)
  raise(error, 'Deleting the note')
  removeOffline(`study:note:${id}`)
}

function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
}

// Title or text contains the words. Fine at personal scale; the full-text
// index on study_notes is there for when this needs to be smarter.
export async function searchNotes(query, limit = 20) {
  const text = query.trim()
  if (!text) return []
  const db = await studyDb()
  const pattern = likePattern(text)
  const [byTitle, byText] = await Promise.all([
    db.from('study_notes').select(noteListColumns).ilike('title', pattern).limit(limit),
    db.from('study_notes').select(noteListColumns).ilike('plain_text', pattern).limit(limit),
  ])
  raise(byTitle.error ?? byText.error, 'Searching notes')
  const merged = new Map()
  ;[...(byTitle.data ?? []), ...(byText.data ?? [])].forEach((note) => merged.set(note.id, note))
  return [...merged.values()].slice(0, limit)
}

// ---------- Course overview ----------

// One light query per table, summed here. Enough for course cards.
export const loadCourseStats = () => readThrough('study:stats', async () => {
  const db = await studyDb()
  const [notes, nodes] = await Promise.all([
    db.from('study_notes').select('course_id').limit(5000),
    db.from('study_knowledge_nodes').select('course_id,understanding_status').limit(5000),
  ])
  raise(notes.error ?? nodes.error, 'Loading course progress')
  const stats = {}
  const entry = (courseId) => (stats[courseId] ??= { notes: 0, nodes: 0, understood: 0, needsReview: 0 })
  ;(notes.data ?? []).forEach((row) => { entry(row.course_id).notes += 1 })
  ;(nodes.data ?? []).forEach((row) => {
    const item = entry(row.course_id)
    item.nodes += 1
    if (row.understanding_status === 'understood') item.understood += 1
    if (row.understanding_status === 'review') item.needsReview += 1
  })
  return stats
})

// Every note of the user, without bodies, for the books in the Mind Library.
export const listAllNotes = () => readThrough('study:all-notes', async () => {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_notes')
    .select('id,course_id,topic_id,title,preview,updated_at')
    .order('updated_at', { ascending: false })
    .limit(2000)
  raise(error, 'Loading the Mind Palace')
  return data ?? []
})
