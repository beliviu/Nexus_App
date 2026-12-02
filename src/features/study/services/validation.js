import { requiredText, optionalText } from '../../../lib/productivityValidation.js'
import {
  courseColors,
  limits,
  nodeTypes,
  relationById,
  understandingStatuses,
} from '../utils/studyConstants.js'

const oneOf = (value, allowed, label) => {
  if (!allowed.includes(value)) throw new Error(`Choose a valid ${label}.`)
  return value
}

export function validateCourse(input) {
  return {
    title: requiredText(input.title, 'Course name', limits.courseTitle),
    description: optionalText(input.description),
    color: oneOf(input.color ?? 'lavender', courseColors, 'course color'),
    archived: Boolean(input.archived),
  }
}

export function validateTopic(input) {
  return {
    title: requiredText(input.title, 'Topic name', limits.topicTitle),
    parent_topic_id: input.parent_topic_id || null,
    sort_order: Number.isInteger(input.sort_order) ? input.sort_order : 0,
  }
}

// Only the fields that are given are returned, so renaming a note never
// moves it out of its topic and moving it never clears its title.
export function validateNoteMeta(input) {
  const meta = {}
  if ('title' in input) {
    const title = String(input.title ?? '')
    if (title.length > limits.noteTitle) throw new Error(`Note title must be ${limits.noteTitle} characters or fewer.`)
    meta.title = title
  }
  if ('topic_id' in input) meta.topic_id = input.topic_id || null
  return meta
}

export function validateNoteContent({ title, body, plain_text: plainText }) {
  const cleanTitle = String(title ?? '')
  if (cleanTitle.length > limits.noteTitle) throw new Error(`Note title must be ${limits.noteTitle} characters or fewer.`)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('The note content is not valid.')
  const text = String(plainText ?? '')
  if (text.length > limits.notePlainText) {
    throw new Error('This note is too long to save. Split it into two notes.')
  }
  if (new TextEncoder().encode(JSON.stringify(body)).length > limits.noteBodyBytes) {
    throw new Error('This note is too large to save. Split it into two notes.')
  }
  return { title: cleanTitle, body, plain_text: text }
}

export function validateNode(input) {
  return {
    title: requiredText(input.title, 'Concept name', limits.nodeTitle),
    description: optionalText(input.description),
    topic_id: input.topic_id || null,
    content_note_id: input.content_note_id || null,
    node_type: oneOf(input.node_type ?? 'concept', nodeTypes.map((type) => type.id), 'concept type'),
    understanding_status: oneOf(
      input.understanding_status ?? 'new',
      understandingStatuses.map((status) => status.id),
      'understanding level',
    ),
  }
}

// For edits: only the fields that are given are checked and returned, so a
// caller that sends just { title } cannot reset status, topic or linked note.
export function validateNodeChanges(input) {
  const full = validateNode({ title: 'x', ...input })
  const changes = {}
  Object.keys(full).forEach((key) => {
    if (key in input) changes[key] = full[key]
  })
  if ('title' in input) changes.title = full.title
  return changes
}

export function validateEdge(input) {
  const relation = relationById[input.relation_type]
  if (!relation) throw new Error('Choose a valid relation.')
  if (!input.source_node_id || !input.target_node_id) throw new Error('Pick two concepts to connect.')
  if (input.source_node_id === input.target_node_id) throw new Error('A concept cannot be linked to itself.')
  const label = String(input.label ?? '').trim()
  if (label.length > limits.edgeLabel) throw new Error(`A relation label must be ${limits.edgeLabel} characters or fewer.`)
  return {
    source_node_id: input.source_node_id,
    target_node_id: input.target_node_id,
    relation_type: relation.id,
    label: label || null,
  }
}

export function validatePosition(position) {
  const { x, y } = position ?? {}
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 100000 || Math.abs(y) > 100000) {
    throw new Error('That position is out of range.')
  }
  return { position_x: Math.round(x), position_y: Math.round(y) }
}
