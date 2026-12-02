import { connectionsOf } from '../utils/graphUtils.js'
import ArrangeDialog from './ArrangeDialog.jsx'
import ConceptDialog from './ConceptDialog.jsx'
import DeleteDialog from './DeleteDialog.jsx'
import LinkDialog from './LinkDialog.jsx'

// The one dialog open at a time: { kind: 'concept' | 'link' | 'delete' | 'arrange', … }.
export default function TreeDialogs({ dialog, tree, courses, topics, courseId, defaultCourseId, handlers, onClose }) {
  if (!dialog) return null
  const { nodes, edges, hierarchy, nodeById, checkEdge } = tree

  if (dialog.kind === 'concept') {
    return (
      <ConceptDialog
        courses={courses}
        defaultCourseId={defaultCourseId}
        lockedCourse={Boolean(courseId)}
        onClose={onClose}
        onSubmit={handlers.createConcept}
        parent={dialog.parentId ? nodeById.get(dialog.parentId) : null}
        topics={topics}
      />
    )
  }

  if (dialog.kind === 'link' && nodeById.has(dialog.sourceId)) {
    return (
      <LinkDialog
        checkEdge={checkEdge}
        nodes={nodes}
        onClose={onClose}
        onSubmit={handlers.createLink}
        source={nodeById.get(dialog.sourceId)}
        target={dialog.targetId ? nodeById.get(dialog.targetId) : null}
      />
    )
  }

  if (dialog.kind === 'delete' && nodeById.has(dialog.nodeId)) {
    return (
      <DeleteDialog
        childCount={hierarchy.childrenOf.get(dialog.nodeId)?.length ?? 0}
        hasParent={hierarchy.parentOf.has(dialog.nodeId)}
        linkCount={connectionsOf(dialog.nodeId, nodes, edges).length}
        node={nodeById.get(dialog.nodeId)}
        onClose={onClose}
        onConfirm={handlers.deleteConcept}
      />
    )
  }

  if (dialog.kind === 'arrange') {
    return <ArrangeDialog count={nodes.length} onClose={onClose} onConfirm={handlers.arrange} />
  }

  return null
}
