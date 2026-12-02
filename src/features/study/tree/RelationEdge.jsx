import { memo, useState } from 'react'
import { BaseEdge, EdgeLabelRenderer, getBezierPath, Position, useInternalNode } from '@xyflow/react'
import { X } from 'lucide-react'
import { relationById } from '../utils/studyConstants.js'
import { useTreeActions } from './TreeActionsContext.js'

// Arrowheads are defined once in <TreeMarkers /> and shared by every edge.
export const markers = {
  parent_of: 'url(#tree-mark-child)',
  prerequisite_of: 'url(#tree-mark-prerequisite)',
  example_of: 'url(#tree-mark-example)',
}

function EdgeBody({ id, edge, selected, path, labelX, labelY }) {
  const [hovered, setHovered] = useState(false)
  const { removeLink } = useTreeActions()
  const relation = relationById[edge.relation_type]
  const showLabel = selected || hovered

  return (
    <>
      <g
        className={`tree-edge is-${edge.relation_type}${selected ? ' is-selected' : ''}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <BaseEdge interactionWidth={22} markerEnd={markers[edge.relation_type]} path={path} />
      </g>
      {showLabel && (
        <EdgeLabelRenderer>
          <div
            className={`tree-edge-label is-${edge.relation_type} nodrag nopan`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {edge.label || relation?.label}
            {selected && (
              <button aria-label={`Remove this ${relation?.label.toLowerCase() ?? ''} link`} onClick={() => removeLink(id)} type="button">
                <X aria-hidden="true" size={13} />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

// Parent (right side) to child (left side), as the tree is laid out.
function HierarchyEdge({ id, data, selected, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, curvature: 0.35,
  })
  return <EdgeBody edge={data.edge} id={id} labelX={labelX} labelY={labelY} path={path} selected={selected} />
}

function box(node) {
  const { x, y } = node.internals.positionAbsolute
  const width = node.measured?.width ?? 0
  const height = node.measured?.height ?? 0
  return { x, y, width, height, cx: x + width / 2, cy: y + height / 2 }
}

// Free relations leave from whichever side faces the other concept, so a
// link to a card above does not run back through its own card.
function floatingEnds(source, target) {
  const a = box(source)
  const b = box(target)
  const dx = b.cx - a.cx
  const dy = b.cy - a.cy
  if (Math.abs(dy) < (a.height + b.height) / 2 && Math.abs(dx) > (a.width + b.width) / 2) {
    return dx > 0
      ? [a.x + a.width, a.cy, Position.Right, b.x, b.cy, Position.Left]
      : [a.x, a.cy, Position.Left, b.x + b.width, b.cy, Position.Right]
  }
  return dy > 0
    ? [a.cx, a.y + a.height, Position.Bottom, b.cx, b.y, Position.Top]
    : [a.cx, a.y, Position.Top, b.cx, b.y + b.height, Position.Bottom]
}

function FreeEdge({ id, data, selected, source, target }) {
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)
  if (!sourceNode || !targetNode) return null
  const [sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition] = floatingEnds(sourceNode, targetNode)
  const [path, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, curvature: 0.45,
  })
  return <EdgeBody edge={data.edge} id={id} labelX={labelX} labelY={labelY} path={path} selected={selected} />
}

export const edgeTypes = { hierarchy: memo(HierarchyEdge), relation: memo(FreeEdge) }

export function TreeMarkers() {
  return (
    <svg aria-hidden="true" className="tree-markers" focusable="false">
      <defs>
        <marker markerUnits="userSpaceOnUse" id="tree-mark-child" markerHeight="8" markerWidth="8" refX="4" refY="4" viewBox="0 0 8 8">
          <circle cx="4" cy="4" r="2.6" />
        </marker>
        <marker markerUnits="userSpaceOnUse" id="tree-mark-prerequisite" markerHeight="10" markerWidth="10" orient="auto-start-reverse" refX="8" refY="5" viewBox="0 0 10 10">
          <path d="M1 1.5 8.5 5 1 8.5z" />
        </marker>
        <marker markerUnits="userSpaceOnUse" id="tree-mark-example" markerHeight="10" markerWidth="10" orient="auto-start-reverse" refX="8" refY="5" viewBox="0 0 10 10">
          <path d="M1.5 1.5 8.5 5 1.5 8.5" fill="none" />
        </marker>
      </defs>
    </svg>
  )
}
