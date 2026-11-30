// Connections between notes, read from their text so nothing extra is
// stored: [[Note title]] is a direct link (a red string on the board), and
// notes sharing a #tag are tied together by a thinner thread.

const linkPattern = /\[\[([^\]\n]{1,160})\]\]/g
const tagPattern = /(^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu

const key = (title) => title.trim().toLocaleLowerCase()

export function linkedTitles(content) {
  return [...content.matchAll(linkPattern)].map((match) => match[1].trim()).filter(Boolean)
}

export function noteTags(content) {
  return [...new Set([...content.matchAll(tagPattern)].map((match) => match[2].toLocaleLowerCase()))]
}

// Tags as written (#ProyekA stays #ProyekA), once each, for display.
export function tagLabels(content) {
  const seen = new Set()
  return [...content.matchAll(tagPattern)].map((match) => match[2]).filter((tag) => {
    const key = tag.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// For previews: [[Title]] reads as plain Title.
export function plainText(content) {
  return content.replace(linkPattern, '$1')
}

// Every connection once, as { from, to, kind: 'link' | 'tag', tag? }.
export function noteConnections(notes) {
  const byTitle = new Map()
  notes.forEach((note) => {
    if (note.title.trim() && !byTitle.has(key(note.title))) byTitle.set(key(note.title), note.id)
  })

  const edges = new Map()
  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`)

  notes.forEach((note) => {
    linkedTitles(note.content).forEach((title) => {
      const target = byTitle.get(key(title))
      if (target && target !== note.id) edges.set(pairKey(note.id, target), { from: note.id, to: target, kind: 'link' })
    })
  })

  // Tag threads run note to note in board order rather than all-to-all,
  // so a popular tag reads as one line instead of a tangle.
  const byTag = new Map()
  notes.forEach((note) => {
    noteTags(note.content).forEach((tag) => byTag.set(tag, [...(byTag.get(tag) ?? []), note.id]))
  })
  byTag.forEach((ids, tag) => {
    ids.slice(1).forEach((id, index) => {
      const pair = pairKey(ids[index], id)
      if (!edges.has(pair)) edges.set(pair, { from: ids[index], to: id, kind: 'tag', tag })
    })
  })

  return [...edges.values()]
}

// Notes this one links to, notes linking to it, and notes sharing a tag.
export function connectedNotes(note, notes) {
  if (!note) return []
  const ids = new Set()
  noteConnections(notes).forEach((edge) => {
    if (edge.kind !== 'link') return
    if (edge.from === note.id) ids.add(edge.to)
    if (edge.to === note.id) ids.add(edge.from)
  })
  const tags = noteTags(note.content)
  const shared = notes.filter((other) => other.id !== note.id && !ids.has(other.id)
    && noteTags(other.content).some((tag) => tags.includes(tag)))
  return [
    ...notes.filter((other) => ids.has(other.id)).map((other) => ({ note: other, kind: 'link' })),
    ...shared.map((other) => ({ note: other, kind: 'tag' })),
  ]
}
