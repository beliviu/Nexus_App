// Asking NEXUS Core for a draft tree, and saving the part the user approved.

import { placeNewConcepts, planSave } from '../utils/treeProposal.js'
import { loadKnowledge } from './knowledgeService.js'
import { raise, requireUser, StudyError, studyDb } from './studyClient.js'
import { invokeStudyFunction } from './studyFunctions.js'
import { validateEdge, validateNode, validatePosition } from './validation.js'

// Returns { proposal, notes: { used, total, shortened }, usage }. With a
// topicId only that chapter (and the chapters under it) is read.
export async function requestTreeDraft(courseId, topicId = '') {
  const data = await invokeStudyFunction('study-tree', { courseId, ...(topicId ? { topicId } : {}) })
  if (!Array.isArray(data?.proposal?.concepts) || !Array.isArray(data.proposal.links)) {
    throw new StudyError('NEXUS Core sent an unreadable draft. Try again.', 'invalid_response')
  }
  return data
}

// Writes the approved part of a draft. Returns { concepts, links, skipped }.
// New concepts go in as one insert; if their links then fail, they are removed
// again, so a failed save leaves the tree as it was.
export async function saveTreeDraft(userId, courseId, draft, choices) {
  requireUser(userId)
  const db = await studyDb()
  // Read again right before writing: the tree may have changed during review.
  const [{ nodes, allEdges }, notes] = await Promise.all([
    loadKnowledge(courseId),
    db.from('study_notes').select('id,topic_id').eq('course_id', courseId).limit(500),
  ])
  raise(notes.error, 'Saving the tree')
  const topicOfNote = new Map((notes.data ?? []).map((note) => [note.id, note.topic_id]))
  const plan = planSave(draft, choices, nodes, allEdges)
  const positions = placeNewConcepts(plan, nodes)

  const idByRef = new Map(plan.idByRef)
  let createdIds = []
  if (plan.create.length) {
    const rows = plan.create.map(({ ref, concept }) => {
      // The note may have been deleted while the draft was on screen.
      const noteId = topicOfNote.has(concept.noteId) ? concept.noteId : null
      return {
        ...validateNode({
          title: concept.title,
          description: concept.description,
          node_type: concept.type,
          content_note_id: noteId,
          topic_id: noteId ? topicOfNote.get(noteId) : null,
        }),
        ...validatePosition(positions.get(ref)),
        course_id: courseId,
        user_id: userId,
      }
    })
    const { data, error } = await db.from('study_knowledge_nodes').insert(rows).select('id,title')
    raise(error, 'Saving the concepts')
    createdIds = data.map((row) => row.id)
    // Names are unique within a plan, so they identify the new rows.
    const refByTitle = new Map(rows.map((row, index) => [row.title, plan.create[index].ref]))
    data.forEach((row) => idByRef.set(refByTitle.get(row.title), row.id))
  }

  if (plan.links.length) {
    try {
      const rows = plan.links.map((link) => ({
        ...validateEdge({
          source_node_id: idByRef.get(link.sourceRef),
          target_node_id: idByRef.get(link.targetRef),
          relation_type: link.type,
        }),
        user_id: userId,
      }))
      const { error } = await db.from('study_knowledge_edges').insert(rows)
      raise(error, 'Linking the concepts')
    } catch (linkError) {
      if (createdIds.length) await db.from('study_knowledge_nodes').delete().in('id', createdIds)
      throw linkError
    }
  }

  return { concepts: createdIds.length, links: plan.links.length, skipped: plan.skipped }
}
