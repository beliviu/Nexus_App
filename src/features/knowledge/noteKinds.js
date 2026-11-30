import { IdCard, ImagePlus, Newspaper, StickyNote } from 'lucide-react'

// What can go on the board. Sizes are in board units (see StickyBoard).
export const boardKinds = {
  sticky: { label: 'Sticky note', icon: StickyNote, width: 210, height: 200, titleHint: 'Untitled' },
  photo: { label: 'Polaroid photo', icon: ImagePlus, width: 190, height: 236, titleHint: 'Caption' },
  clipping: { label: 'Newspaper clipping', icon: Newspaper, width: 210, height: 250, titleHint: 'Headline' },
  person: { label: 'Person card', icon: IdCard, width: 230, height: 132, titleHint: 'Name' },
}

export const kindOf = (note) => (boardKinds[note?.kind] ? note.kind : 'sticky')

export const boardMarks = [
  { id: null, label: 'No marker' },
  { id: 'circle', label: 'Circle · urgent' },
  { id: 'cross', label: 'Cross out · ruled out' },
]

export function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return `${parts[0][0]}${parts.length > 1 ? parts.at(-1)[0] : ''}`.toUpperCase()
}
