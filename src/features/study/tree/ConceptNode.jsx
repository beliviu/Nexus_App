import { memo } from 'react'
import { Handle, Position } from '@xyflow/react'
import { ChevronLeft } from 'lucide-react'
import { nodeTypeById } from '../utils/studyConstants.js'
import { handleIds } from './treeModel.js'
import { typeIcon } from './treeIcons.js'
import { useTreeActions } from './TreeActionsContext.js'

function ConceptNode({ id, data, selected }) {
  const { node, childCount, collapsed, hiddenCount, dimmed, match } = data
  const { toggleBranch } = useTreeActions()
  const TypeIcon = typeIcon(node.node_type)
  const classes = [
    'tree-node',
    `is-${node.understanding_status}`,
    selected && 'is-selected',
    dimmed && 'is-dimmed',
    match && 'is-match',
  ].filter(Boolean).join(' ')

  return (
    <div className={classes}>
      <Handle className="tree-anchor" id={handleIds.childIn} isConnectableStart={false} position={Position.Left} type="target" />
      <Handle className="tree-anchor" id={handleIds.linkIn} isConnectableStart={false} position={Position.Top} type="target" />

      <span className="tree-node-kind">
        <i aria-hidden="true" className="tree-status-dot" />
        <TypeIcon aria-hidden="true" size={12} />
        {nodeTypeById[node.node_type]?.label ?? 'Concept'}
      </span>
      <strong className="tree-node-title">{node.title}</strong>

      {childCount > 0 && (
        <button
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Show ${hiddenCount} hidden concepts under ${node.title}` : `Hide the branch under ${node.title}`}
          className={`tree-node-fold nodrag${collapsed ? ' is-collapsed' : ''}`}
          onClick={(event) => {
            event.stopPropagation()
            toggleBranch(id)
          }}
          type="button"
        >
          {collapsed ? <span>{hiddenCount}</span> : <ChevronLeft aria-hidden="true" size={13} />}
        </button>
      )}

      <Handle className="tree-anchor" id={handleIds.childOut} isConnectable={false} position={Position.Right} type="source" />
      <Handle
        aria-label={`Drag to link ${node.title} to another concept`}
        className="tree-connect"
        id={handleIds.linkOut}
        position={Position.Bottom}
        type="source"
      />
    </div>
  )
}

export default memo(ConceptNode)
