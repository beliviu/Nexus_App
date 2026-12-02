import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, GitBranchPlus, Link2, LocateFixed, Pencil, Trash2, Unlink, X } from 'lucide-react'
import { connectionsOf } from '../utils/graphUtils.js'
import { limits, nodeTypeById, nodeTypes, relationById, relationTypes, understandingStatuses } from '../utils/studyConstants.js'
import { reviewedLabel } from './treeModel.js'
import { typeIcon } from './treeIcons.js'

// Connections grouped by how they read from this concept: "Child of",
// "Parent of", "Needs first", … in the order relationTypes lists them,
// with what comes before this concept first.
function groupConnections(node, nodes, edges) {
  const groups = new Map()
  relationTypes.forEach((relation) => {
    if (relation.directed) groups.set(`${relation.id}:in`, { label: relation.inverse, hierarchy: relation.hierarchy, items: [] })
    groups.set(`${relation.id}:out`, { label: relation.label, hierarchy: relation.hierarchy, items: [] })
  })
  connectionsOf(node.id, nodes, edges).forEach((connection) => {
    const relation = relationById[connection.edge.relation_type]
    if (!relation) return
    const key = `${relation.id}:${connection.outgoing || !relation.directed ? 'out' : 'in'}`
    groups.get(key).items.push(connection)
  })
  return [...groups.entries()].filter(([, group]) => group.items.length)
}

function ConnectionRow({ connection, onFocus, onRemove }) {
  const [confirming, setConfirming] = useState(false)
  const { node, edge } = connection
  return (
    <li className="tree-connection">
      <button className="tree-connection-name" onClick={() => onFocus(node.id)} type="button">{node.title}</button>
      {confirming ? (
        <span className="tree-connection-confirm">
          <button className="text-button tree-danger-text" onClick={() => onRemove(edge.id)} type="button">Remove</button>
          <button aria-label="Keep this link" className="icon-button" onClick={() => setConfirming(false)} type="button">
            <X aria-hidden="true" size={15} />
          </button>
        </span>
      ) : (
        <button aria-label={`Remove the link to ${node.title}`} className="icon-button" onClick={() => setConfirming(true)} type="button">
          <Unlink aria-hidden="true" size={15} />
        </button>
      )}
    </li>
  )
}

function EditForm({ node, onSave, onCancel }) {
  const [title, setTitle] = useState(node.title)
  const [type, setType] = useState(node.node_type)
  const [description, setDescription] = useState(node.description ?? '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setMessage('Give the concept a name.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      await onSave({ ...node, title: title.trim(), node_type: type, description: description.trim() })
      onCancel()
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  return (
    <form className="productivity-form tree-form tree-edit" noValidate onSubmit={handleSubmit}>
      <label className="field-wide">
        <span>Name</span>
        <input autoFocus maxLength={limits.nodeTitle} onChange={(event) => setTitle(event.target.value)} value={title} />
      </label>
      <label className="field-wide">
        <span>Type</span>
        <select onChange={(event) => setType(event.target.value)} value={type}>
          {nodeTypes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="field-wide">
        <span>Description</span>
        <textarea maxLength={limits.description} onChange={(event) => setDescription(event.target.value)} rows={4} value={description} />
      </label>
      {message && <p className="form-message form-message-error field-wide" role="alert">{message}</p>}
      <div className="tree-dialog-actions field-wide">
        <button className="secondary-button" onClick={onCancel} type="button">Cancel</button>
        <button className="primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

export function InspectorHeading({ node, courseTitle, headingRef, onEdit, onClose }) {
  const TypeIcon = typeIcon(node.node_type)
  return (
    <div className="tree-inspector-head">
      <div>
        <span className="eyebrow">
          <TypeIcon aria-hidden="true" size={14} />
          {nodeTypeById[node.node_type]?.label ?? 'Concept'}
          {courseTitle && <> · {courseTitle}</>}
        </span>
        <h2 ref={headingRef} tabIndex={-1}>{node.title}</h2>
      </div>
      <div className="tree-inspector-head-actions">
        {onEdit && (
          <button aria-label={`Edit ${node.title}`} className="icon-button" onClick={onEdit} type="button">
            <Pencil aria-hidden="true" size={16} />
          </button>
        )}
        <button aria-label="Close details" className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={17} />
        </button>
      </div>
    </div>
  )
}

// The sheet on phones already shows the title and a close button.
export function InspectorMeta({ node, courseTitle, onEdit }) {
  const TypeIcon = typeIcon(node.node_type)
  return (
    <div className="tree-inspector-meta">
      <span className="eyebrow">
        <TypeIcon aria-hidden="true" size={14} />
        {nodeTypeById[node.node_type]?.label ?? 'Concept'}
        {courseTitle && <> · {courseTitle}</>}
      </span>
      {onEdit && (
        <button className="text-button" onClick={onEdit} type="button">
          <Pencil aria-hidden="true" size={14} />Edit
        </button>
      )}
    </div>
  )
}

export default function TreeInspector({
  node,
  nodes,
  edges,
  editing,
  onEditDone,
  onStatus,
  onSave,
  onFocus,
  onRemoveLink,
  onAddChild,
  onConnect,
  onLocate,
  onDelete,
}) {
  const [statusMessage, setStatusMessage] = useState('')
  const groups = useMemo(() => groupConnections(node, nodes, edges), [edges, node, nodes])

  async function handleStatus(status) {
    setStatusMessage('')
    try {
      await onStatus(status)
    } catch (error) {
      setStatusMessage(error.message)
    }
  }

  if (editing) return <EditForm key={node.id} node={node} onCancel={onEditDone} onSave={onSave} />

  return (
    <div className="tree-inspector-body">
      <div aria-label="How well do you understand it?" className="tree-status" role="group">
        {understandingStatuses.map((status) => (
          <button
            aria-pressed={node.understanding_status === status.id}
            className={`is-${status.id}`}
            key={status.id}
            onClick={() => handleStatus(status.id)}
            type="button"
          >
            <i aria-hidden="true" className="tree-status-dot" />
            {status.label}
          </button>
        ))}
      </div>
      <p className="tree-reviewed">Last reviewed: <strong>{reviewedLabel(node.last_reviewed_at)}</strong></p>
      {statusMessage && <p className="inline-form-error" role="alert">{statusMessage}</p>}

      {node.description
        ? <p className="tree-description">{node.description}</p>
        : <p className="empty-copy">No description yet.</p>}

      {node.content_note_id && (
        <Link className="secondary-button tree-note-link" to={`/study/note/${node.content_note_id}`}>
          <FileText aria-hidden="true" size={16} />Open note
        </Link>
      )}

      <div className="tree-inspector-actions">
        <button className="secondary-button" onClick={onAddChild} type="button">
          <GitBranchPlus aria-hidden="true" size={16} />Add child
        </button>
        <button className="secondary-button" onClick={onConnect} type="button">
          <Link2 aria-hidden="true" size={16} />Connect to…
        </button>
        <button aria-label="Show it on the canvas" className="secondary-button tree-square" onClick={onLocate} type="button">
          <LocateFixed aria-hidden="true" size={16} />
        </button>
      </div>

      <section aria-label="Connected concepts" className="tree-connections">
        <h3>Connections</h3>
        {!groups.length && <p className="empty-copy">Not linked yet. Use “Connect to…” or drag from the dot under a card.</p>}
        {groups.map(([key, group]) => (
          <div className={`tree-connection-group${group.hierarchy ? ' is-hierarchy' : ''}`} key={key}>
            <h4>{group.label}</h4>
            <ul>
              {group.items.map((connection) => (
                <ConnectionRow connection={connection} key={connection.edge.id} onFocus={onFocus} onRemove={onRemoveLink} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <button className="text-button tree-delete" onClick={onDelete} type="button">
        <Trash2 aria-hidden="true" size={15} />Delete concept
      </button>
    </div>
  )
}
