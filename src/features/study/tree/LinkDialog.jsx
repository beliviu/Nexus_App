import { useMemo, useState } from 'react'
import { ArrowLeft, GitBranch, Link2, Search } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { typeIcon } from './treeIcons.js'

const maxResults = 40

// Every way two concepts can be linked, phrased as a sentence about them.
function linkOptions(from, to) {
  return [
    { key: 'related_to', group: 'relation', text: <><b>{from.title}</b> is related to <b>{to.title}</b></>, input: [from, to, 'related_to'] },
    { key: 'prerequisite_of', group: 'relation', text: <>Understand <b>{from.title}</b> before <b>{to.title}</b></>, input: [from, to, 'prerequisite_of'] },
    { key: 'example_of', group: 'relation', text: <><b>{from.title}</b> is an example of <b>{to.title}</b></>, input: [from, to, 'example_of'] },
    { key: 'contrasts_with', group: 'relation', text: <><b>{from.title}</b> contrasts with <b>{to.title}</b></>, input: [from, to, 'contrasts_with'] },
    { key: 'child_of', group: 'hierarchy', text: <>Make <b>{from.title}</b> a child of <b>{to.title}</b></>, input: [to, from, 'parent_of'] },
    { key: 'parent_of', group: 'hierarchy', text: <>Make <b>{to.title}</b> a child of <b>{from.title}</b></>, input: [from, to, 'parent_of'] },
  ].map((option) => {
    const [source, target, relation] = option.input
    return { ...option, input: { source_node_id: source.id, target_node_id: target.id, relation_type: relation } }
  })
}

function TargetPicker({ source, nodes, onPick }) {
  const [query, setQuery] = useState('')
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return nodes
      .filter((node) => node.id !== source.id && (!needle || node.title.toLowerCase().includes(needle)))
      .sort((a, b) => a.title.localeCompare(b.title))
      .slice(0, maxResults)
  }, [nodes, query, source.id])

  return (
    <div className="tree-picker">
      <label className="search-input tree-picker-search">
        <Search aria-hidden="true" size={16} />
        <input
          aria-label="Find a concept"
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a concept…"
          type="search"
          value={query}
        />
      </label>
      <ul className="tree-picker-list">
        {results.map((node) => {
          const Icon = typeIcon(node.node_type)
          return (
            <li key={node.id}>
              <button className="tree-picker-item" onClick={() => onPick(node)} type="button">
                <Icon aria-hidden="true" size={15} />
                <span>{node.title}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!results.length && <p className="empty-copy">No other concept matches “{query}”.</p>}
    </div>
  )
}

export default function LinkDialog({ source, target: initialTarget, nodes, checkEdge, onSubmit, onClose }) {
  const [target, setTarget] = useState(initialTarget ?? null)
  const [picked, setChoice] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const options = useMemo(() => (target ? linkOptions(source, target) : []), [source, target])
  const reasons = useMemo(() => Object.fromEntries(options.map((option) => [option.key, checkEdge(option.input)])), [checkEdge, options])
  const choice = picked ?? options.find((option) => !reasons[option.key])?.key ?? 'related_to'
  const selected = options.find((option) => option.key === choice)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!selected || reasons[selected.key]) return
    setSaving(true)
    setMessage('')
    try {
      await onSubmit(selected.input)
    } catch (error) {
      setMessage(error.message)
      setSaving(false)
    }
  }

  function renderGroup(group, title, Icon) {
    return (
      <fieldset className="tree-link-group">
        <legend><Icon aria-hidden="true" size={14} />{title}</legend>
        {options.filter((option) => option.group === group).map((option) => (
          <label className={`tree-link-option${reasons[option.key] ? ' is-blocked' : ''}`} key={option.key}>
            <input
              aria-describedby={reasons[option.key] ? `tree-why-${option.key}` : undefined}
              checked={choice === option.key}
              disabled={Boolean(reasons[option.key])}
              name="tree-link"
              onChange={() => setChoice(option.key)}
              type="radio"
              value={option.key}
            />
            <span>
              {option.text}
              {reasons[option.key] && <small id={`tree-why-${option.key}`}>{reasons[option.key]}</small>}
            </span>
          </label>
        ))}
      </fieldset>
    )
  }

  return (
    <BottomSheet icon={<Link2 size={18} />} onClose={onClose} title={target ? 'Link concepts' : `Connect ${source.title} to…`}>
      {!target ? (
        <TargetPicker
          nodes={nodes}
          onPick={(node) => {
            setChoice(null)
            setTarget(node)
          }}
          source={source}
        />
      ) : (
        <form className="tree-link-form" onSubmit={handleSubmit}>
          {renderGroup('relation', 'Relation', Link2)}
          {renderGroup('hierarchy', 'Hierarchy', GitBranch)}
          {message && <p className="form-message form-message-error" role="alert">{message}</p>}
          <div className="tree-dialog-actions">
            {!initialTarget && (
              <button className="text-button tree-back" onClick={() => setTarget(null)} type="button">
                <ArrowLeft aria-hidden="true" size={15} />Pick another
              </button>
            )}
            <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
            <button className="primary-button" disabled={saving || !selected || Boolean(reasons[choice])} type="submit">
              {saving ? 'Linking…' : 'Link'}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  )
}
