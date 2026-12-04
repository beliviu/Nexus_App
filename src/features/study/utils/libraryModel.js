// The Mind Library as plain data: one shelf per course, one book per note,
// topics as sections on the shelf. Where things stand in 3D is the scene's
// business; nothing here is stored.

import { orderTopics } from './topicOrder.js'

export const looseSectionId = 'loose'

const byTitle = (a, b) => a.title.localeCompare(b.title)

function buildShelf(course, topics, notes) {
  const ordered = orderTopics(topics)
  const topicIds = new Set(ordered.map((topic) => topic.id))
  const grouped = new Map()
  notes.forEach((note) => {
    const id = note.topic_id && topicIds.has(note.topic_id) ? note.topic_id : looseSectionId
    if (!grouped.has(id)) grouped.set(id, [])
    grouped.get(id).push({
      id: note.id,
      courseId: course.id,
      sectionId: id,
      title: note.title || 'Untitled note',
      preview: note.preview ?? '',
      updatedAt: note.updated_at,
    })
  })

  const definitions = [
    ...ordered.map((topic) => ({ id: topic.id, title: topic.title, depth: topic.depth })),
    { id: looseSectionId, title: 'No chapter', depth: 0 },
  ]
  // A chapter without notes has no books to show.
  const sections = definitions
    .filter((section) => grouped.has(section.id))
    .map((section) => ({ ...section, books: grouped.get(section.id).sort(byTitle) }))
  // The same books in reading order, for placing them along the shelf.
  const books = sections.flatMap((section) => section.books)

  return { id: course.id, title: course.title, color: course.color, sections, books }
}

export function buildLibrary({ courses = [], topics = [], notes = [] }) {
  const shelves = courses
    .filter((course) => !course.archived)
    .map((course) => buildShelf(
      course,
      topics.filter((topic) => topic.course_id === course.id),
      notes.filter((note) => note.course_id === course.id),
    ))
  return { shelves, bookCount: shelves.reduce((sum, shelf) => sum + shelf.books.length, 0) }
}

export function findBook(library, noteId) {
  for (const shelf of library.shelves) {
    const book = shelf.books.find((item) => item.id === noteId)
    if (book) return { shelf, book }
  }
  return null
}

export function searchLibrary(library, query, limit = 12) {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const results = []
  for (const shelf of library.shelves) {
    for (const book of shelf.books) {
      if (book.title.toLowerCase().includes(needle) || book.preview.toLowerCase().includes(needle)) {
        results.push({ shelf, book })
        if (results.length >= limit) return results
      }
    }
  }
  return results
}

// Other books connected to this one through the Knowledge Tree: concepts that
// point at this note, their direct neighbours, and the notes those point at.
// Returns [{ shelf, book }].
export function relatedBooks(library, noteId, nodes, edges, limit = 5) {
  const own = new Set(nodes.filter((node) => node.content_note_id === noteId).map((node) => node.id))
  if (!own.size) return []
  const neighbours = new Set()
  edges.forEach((edge) => {
    if (own.has(edge.source_node_id)) neighbours.add(edge.target_node_id)
    if (own.has(edge.target_node_id)) neighbours.add(edge.source_node_id)
  })
  const noteIds = new Set(
    nodes
      .filter((node) => neighbours.has(node.id) && node.content_note_id && node.content_note_id !== noteId)
      .map((node) => node.content_note_id),
  )
  return [...noteIds].map((id) => findBook(library, id)).filter(Boolean).slice(0, limit)
}

// The concept to open in the Knowledge Tree from a book, if there is one.
export const conceptForNote = (nodes, noteId) => nodes.find((node) => node.content_note_id === noteId) ?? null
