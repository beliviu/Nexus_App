import { useState } from 'react'
import { Bot, ListChecks, Network, Sprout, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import useKnowledge from '../hooks/useKnowledge.js'
import { nodeTypeById } from '../utils/studyConstants.js'
import CreateKnowledgeDialog from './CreateKnowledgeDialog.jsx'
import { readFlag, treePath, writeFlag } from './studyFormat.js'

// Light, optional next steps after writing. Hidden per note once dismissed.
export default function AfterWritingBar({ note, title, onQuiz }) {
  const flagKey = `nexus-study-actions-hidden:${note.id}`
  const [hidden, setHidden] = useState(() => readFlag(flagKey))
  const [creating, setCreating] = useState(false)
  const { nodes, loading, createNode } = useKnowledge(note.course_id)
  const linked = nodes.filter((node) => node.content_note_id === note.id)

  function setVisibility(nextHidden) {
    writeFlag(flagKey, nextHidden)
    setHidden(nextHidden)
  }

  if (hidden) {
    return (
      <div className="study-after is-hidden">
        <button className="study-quiet-link" onClick={() => setVisibility(false)} type="button">
          <Sprout size={15} aria-hidden="true" /> Note actions
        </button>
      </div>
    )
  }

  return (
    <section aria-label="After writing" className="study-after">
      <div className="study-after-head">
        <p>{linked.length ? 'This note is part of your Knowledge Tree.' : 'Finished a key idea? Give it a place in your Knowledge Tree.'}</p>
        <button aria-label="Hide note actions" className="study-after-close" onClick={() => setVisibility(true)} type="button">
          <X size={16} />
        </button>
      </div>

      {linked.length > 0 && (
        <ul className="study-linked-nodes">
          {linked.map((node) => (
            <li key={node.id}>
              <Link to={treePath(note.course_id, node.id)}>
                <Sprout size={15} aria-hidden="true" />
                <strong>{node.title}</strong>
                <small>{nodeTypeById[node.node_type]?.label ?? 'Concept'}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="study-after-actions">
        {!linked.length && (
          <button className="study-after-action is-primary" disabled={loading} onClick={() => setCreating(true)} type="button">
            <Sprout size={16} aria-hidden="true" /> Create Knowledge Node
          </button>
        )}
        <Link className="study-after-action" to={treePath(note.course_id)}>
          <Network size={16} aria-hidden="true" /> Connect to Tree
        </Link>
        {onQuiz && (
          <button className="study-after-action" onClick={onQuiz} type="button">
            <ListChecks size={16} aria-hidden="true" /> Make practice questions
          </button>
        )}
        <button aria-describedby={`study-tutor-soon-${note.id}`} className="study-after-action" disabled type="button">
          <Bot size={16} aria-hidden="true" /> Ask AI Tutor
          <span className="study-soon" id={`study-tutor-soon-${note.id}`}>Coming soon</span>
        </button>
      </div>

      {creating && (
        <CreateKnowledgeDialog
          createNode={createNode}
          defaultTitle={title.trim()}
          note={note}
          onClose={() => setCreating(false)}
        />
      )}
    </section>
  )
}
