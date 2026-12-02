// Shared vocabulary for NEXUS Study. The values match the check constraints
// in migration 20261202000013_study_foundation.sql.

export const courseColors = ['lavender', 'sage', 'blue', 'rose', 'amber', 'slate']

export const nodeTypes = [
  { id: 'concept', label: 'Concept' },
  { id: 'definition', label: 'Definition' },
  { id: 'formula', label: 'Formula' },
  { id: 'example', label: 'Example' },
  { id: 'process', label: 'Process' },
  { id: 'reference', label: 'Reference' },
]

export const understandingStatuses = [
  { id: 'new', label: 'New' },
  { id: 'learning', label: 'Learning' },
  { id: 'understood', label: 'Understood' },
  { id: 'review', label: 'Needs review' },
]

// `directed` relations read one way (source → target). `hierarchy` is the
// tree; the rest are free relations that never have to form a tree.
export const relationTypes = [
  { id: 'parent_of', label: 'Parent of', inverse: 'Child of', directed: true, hierarchy: true },
  { id: 'related_to', label: 'Related to', inverse: 'Related to', directed: false, hierarchy: false },
  { id: 'prerequisite_of', label: 'Prerequisite of', inverse: 'Needs first', directed: true, hierarchy: false },
  { id: 'example_of', label: 'Example of', inverse: 'Has example', directed: true, hierarchy: false },
  { id: 'contrasts_with', label: 'Contrasts with', inverse: 'Contrasts with', directed: false, hierarchy: false },
]

export const relationById = Object.fromEntries(relationTypes.map((relation) => [relation.id, relation]))
export const nodeTypeById = Object.fromEntries(nodeTypes.map((type) => [type.id, type]))
export const statusById = Object.fromEntries(understandingStatuses.map((status) => [status.id, status]))

export const limits = {
  courseTitle: 120,
  topicTitle: 120,
  noteTitle: 160,
  nodeTitle: 160,
  description: 2000,
  edgeLabel: 80,
  notePlainText: 100000,
  noteBodyBytes: 450000,
}
