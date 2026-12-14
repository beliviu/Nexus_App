import { IdCard, ImagePlus, Newspaper, StickyNote } from 'lucide-react'
import { noteColors } from '../../lib/productivityValidation.js'

// The kinds of note. The stored names (sticky, photo…) date from the old
// corkboard and stay as they are; only the labels changed.
export const boardKinds = {
  sticky: { label: 'Note', icon: StickyNote, titleHint: 'Untitled' },
  photo: { label: 'Photo', icon: ImagePlus, titleHint: 'Caption' },
  clipping: { label: 'Clipping', icon: Newspaper, titleHint: 'Headline' },
  person: { label: 'Person', icon: IdCard, titleHint: 'Name' },
}

export const kindOf = (note) => (boardKinds[note?.kind] ? note.kind : 'sticky')

export const boardMarks = [
  { id: null, label: 'No marker' },
  { id: 'circle', label: 'Urgent' },
  { id: 'cross', label: 'Ruled out' },
]

export function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return `${parts[0][0]}${parts.length > 1 ? parts.at(-1)[0] : ''}`.toUpperCase()
}

function hashOf(value) {
  return [...String(value)].reduce((sum, character) => sum + character.charCodeAt(0), 0)
}

// Notes saved before colors existed get a stable color from their id.
export function stickyColor(note) {
  if (noteColors.includes(note.color)) return note.color
  return noteColors[hashOf(note.id) % noteColors.length]
}
