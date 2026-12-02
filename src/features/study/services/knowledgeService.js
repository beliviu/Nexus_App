// Knowledge Tree data: concepts (nodes) and their relations (edges).

import { raise, requireUser, studyDb } from './studyClient.js'
import { validateEdge, validateNode, validateNodeChanges, validatePosition } from './validation.js'

const edgeLimit = 5000

export async function loadKnowledge(courseId = null) {
  const db = await studyDb()
  let nodeQuery = db.from('study_knowledge_nodes').select('*').order('created_at', { ascending: true }).limit(3000)
  if (courseId) nodeQuery = nodeQuery.eq('course_id', courseId)
  const [nodes, edges] = await Promise.all([
    nodeQuery,
    db.from('study_knowledge_edges').select('*').order('created_at', { ascending: true }).limit(edgeLimit),
  ])
  raise(nodes.error ?? edges.error, 'Loading the Knowledge Tree')
  const loadedNodes = nodes.data ?? []
  // A course view only shows links between its own concepts.
  const ids = new Set(loadedNodes.map((node) => node.id))
  const allEdges = edges.data ?? []
  const loadedEdges = allEdges.filter((edge) => ids.has(edge.source_node_id) && ids.has(edge.target_node_id))
  // allEdges also holds links to concepts of other courses, which the rules
  // (one parent, no loops) still have to respect.
  return { nodes: loadedNodes, edges: loadedEdges, allEdges }
}

export async function createNode(userId, courseId, input, position = null) {
  requireUser(userId)
  if (!courseId) throw new Error('Pick a course for this concept.')
  const db = await studyDb()
  const { data, error } = await db
    .from('study_knowledge_nodes')
    .insert({
      ...validateNode(input),
      ...(position ? validatePosition(position) : {}),
      course_id: courseId,
      user_id: userId,
    })
    .select()
    .single()
  raise(error, 'Creating the concept')
  return data
}

export async function updateNode(id, input) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_knowledge_nodes')
    .update(validateNodeChanges(input))
    .eq('id', id)
    .select()
    .single()
  raise(error, 'Saving the concept')
  return data
}

// The user has just revisited this concept: stamp it and set how well they know it.
export async function markReviewed(id, status = 'understood') {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_knowledge_nodes')
    .update({ understanding_status: status, last_reviewed_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  raise(error, 'Saving your review')
  return data
}

// moves: [{ id, x, y }]. Not an edit, so updated_at is untouched.
export async function moveNodes(moves) {
  const db = await studyDb()
  const batch = moves.map((move) => ({ id: move.id, ...validatePosition(move) }))
  for (let index = 0; index < batch.length; index += 20) {
    const results = await Promise.all(batch.slice(index, index + 20).map(({ id, ...position }) =>
      db.from('study_knowledge_nodes').update(position).eq('id', id)))
    raise(results.find((result) => result.error)?.error, 'Saving the layout')
  }
}

// Links to the concept are removed with it (cascade); the note it pointed at is kept.
export async function removeNode(id) {
  const db = await studyDb()
  const { error } = await db.from('study_knowledge_nodes').delete().eq('id', id)
  raise(error, 'Deleting the concept')
}

export async function createEdge(userId, input) {
  requireUser(userId)
  const db = await studyDb()
  const { data, error } = await db
    .from('study_knowledge_edges')
    .insert({ ...validateEdge(input), user_id: userId })
    .select()
    .single()
  raise(error, 'Linking the concepts')
  return data
}

export async function updateEdge(id, input) {
  const db = await studyDb()
  const { data, error } = await db
    .from('study_knowledge_edges')
    .update(validateEdge(input))
    .eq('id', id)
    .select()
    .single()
  raise(error, 'Saving the link')
  return data
}

export async function removeEdge(id) {
  const db = await studyDb()
  const { error } = await db.from('study_knowledge_edges').delete().eq('id', id)
  raise(error, 'Removing the link')
}
