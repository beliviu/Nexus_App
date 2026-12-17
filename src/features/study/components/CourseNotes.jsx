import { FolderInput, FolderPlus, PanelsTopLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import ActionMenu from './ActionMenu.jsx'
import { editedAgo, notePath, noteTitle, plural } from './studyFormat.js'

// Topics as shown: top-level topics, each with its subtopics one level in.
// Deeper levels (possible in the data) are listed at that same first level.
export function topicTree(topics) {
  const ids = new Set(topics.map((topic) => topic.id))
  const childrenOf = new Map()
  topics.forEach((topic) => {
    if (topic.parent_topic_id && ids.has(topic.parent_topic_id)) {
      childrenOf.set(topic.parent_topic_id, [...(childrenOf.get(topic.parent_topic_id) ?? []), topic])
    }
  })
  const descendants = (id, seen = new Set()) => (childrenOf.get(id) ?? []).flatMap((child) => {
    if (seen.has(child.id)) return []
    seen.add(child.id)
    return [child, ...descendants(child.id, seen)]
  })
  return topics
    .filter((topic) => !topic.parent_topic_id || !ids.has(topic.parent_topic_id))
    .map((topic) => ({ topic, children: descendants(topic.id) }))
}

export function NoteRow({ note, isCanvas = false, onRename, onMove, onDelete }) {
  const title = noteTitle(note)
  return (
    <li className="study-note-row">
      <Link className="study-note-link" to={notePath(note.id)}>
        <strong>{isCanvas && <PanelsTopLeft aria-label="Free page" className="study-note-kind" size={14} />}{title}</strong>
        <span className="study-note-preview">{note.preview || 'Empty note'}</span>
        <small>Edited {editedAgo(note.updated_at)}</small>
      </Link>
      <ActionMenu
        items={[
          { label: 'Rename', icon: Pencil, onSelect: () => onRename(note) },
          { label: 'Move to topic', icon: FolderInput, onSelect: () => onMove(note) },
          { label: 'Delete note', icon: Trash2, onSelect: () => onDelete(note), danger: true },
        ]}
        label={`Options for ${title}`}
      />
    </li>
  )
}

export function TopicSection({ topic, notes, level = 0, actions, children }) {
  const menu = [
    { label: 'Rename topic', icon: Pencil, onSelect: () => actions.renameTopic(topic) },
    ...(level === 0 ? [{ label: 'Add subtopic', icon: FolderPlus, onSelect: () => actions.addSubtopic(topic) }] : []),
    { label: 'Delete topic', icon: Trash2, onSelect: () => actions.deleteTopic(topic), danger: true },
  ]
  const headingId = `study-topic-${topic.id}`
  return (
    <section aria-labelledby={headingId} className={`study-topic${level ? ' is-sub' : ''}`}>
      <div className="study-topic-head">
        <h3 id={headingId}>{topic.title}</h3>
        <span className="study-topic-count">{plural(notes.length, 'note')}</span>
        <button
          aria-label={`New note in ${topic.title}`}
          className="study-topic-add"
          disabled={actions.busy}
          onClick={() => actions.newNote(topic.id)}
          title="New note in this topic"
          type="button"
        >
          <Plus size={16} />
        </button>
        <button
          aria-label={`New free page in ${topic.title}`}
          className="study-topic-add"
          disabled={actions.busy}
          onClick={() => actions.newNote(topic.id, 'canvas')}
          title="New free page in this topic"
          type="button"
        >
          <PanelsTopLeft size={16} />
        </button>
        <ActionMenu items={menu} label={`Options for topic ${topic.title}`} />
      </div>
      {notes.length > 0 && (
        <ul className="study-note-list">
          {notes.map((note) => <NoteRow isCanvas={actions.canvasIds?.has(note.id)} key={note.id} note={note} {...actions.noteActions} />)}
        </ul>
      )}
      {!notes.length && !children && <p className="study-topic-empty">No notes in this topic yet.</p>}
      {children}
    </section>
  )
}
