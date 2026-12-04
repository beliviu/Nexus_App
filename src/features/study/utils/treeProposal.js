// A draft tree from NEXUS Core, before anything is saved. Pure helpers:
// what the user sees while reviewing, and exactly what Save will write.
//
// draft:   { concepts: [{ key, title, description, type, parentKey, noteId }],
//            links: [{ sourceKey, targetKey, type }] }
// choices: { excluded: Set<conceptKey>, titles: { [conceptKey]: newTitle },
//            droppedLinks: Set<linkId> }

import { edgeExists, layoutTree, wouldCreateCycle } from './graphUtils.js'
import { limits } from './studyConstants.js'

export const emptyChoices = () => ({ excluded: new Set(), titles: {}, droppedLinks: new Set() })

export const linkId = (link) => `${link.sourceKey}|${link.type}|${link.targetKey}`

const normalize = (title) => title.trim().replace(/\s+/g, ' ').toLowerCase()

export const titleOf = (concept, choices) => choices.titles[concept.key] ?? concept.title

// The draft as the user's choices leave it. Concepts under a left-out concept
// move up to the nearest one that stays.
export function applyChoices(draft, choices) {
  const byKey = new Map(draft.concepts.map((concept) => [concept.key, concept]))
  const kept = (key) => byKey.has(key) && !choices.excluded.has(key)
  const keptParent = (concept) => {
    const seen = new Set()
    for (let key = concept.parentKey; key && !seen.has(key); key = byKey.get(key)?.parentKey) {
      if (kept(key)) return key
      seen.add(key)
    }
    return null
  }
  const concepts = draft.concepts
    .filter((concept) => kept(concept.key))
    .map((concept) => ({ ...concept, title: titleOf(concept, choices), parentKey: keptParent(concept) }))
  const links = draft.links.filter((link) => (
    kept(link.sourceKey) && kept(link.targetKey) && !choices.droppedLinks.has(linkId(link))
  ))
  return { concepts, links }
}

// Every concept with its depth, parents before children, for an indented list.
// Left-out concepts stay in the list so they can be brought back.
export function outline(draft) {
  const childrenOf = new Map()
  draft.concepts.forEach((concept) => {
    const key = concept.parentKey ?? null
    if (!childrenOf.has(key)) childrenOf.set(key, [])
    childrenOf.get(key).push(concept)
  })
  const rows = []
  const visit = (concept, depth) => {
    rows.push({ concept, depth })
    ;(childrenOf.get(concept.key) ?? []).forEach((child) => visit(child, depth + 1))
  }
  ;(childrenOf.get(null) ?? []).forEach((concept) => visit(concept, 0))
  return rows
}

// A problem that must be fixed before saving, or ''.
export function draftProblem(draft, choices) {
  const { concepts } = applyChoices(draft, choices)
  if (!concepts.length) return 'Keep at least one concept.'
  if (concepts.some((concept) => !concept.title.trim())) return 'Give every kept concept a name.'
  if (concepts.some((concept) => concept.title.trim().length > limits.nodeTitle)) {
    return `Concept names can be ${limits.nodeTitle} characters at most.`
  }
  return ''
}

// Matches the draft against the concepts the course already has.
export function existingTitles(nodes) {
  return new Set(nodes.map((node) => normalize(node.title)))
}

export const isExisting = (title, titles) => titles.has(normalize(title))

// What Save writes. Concepts that already exist (same name) are reused and
// left untouched. Links the database would refuse are skipped.
//
// Returns { create: [{ ref, concept }], idByRef, links: [{ sourceRef, targetRef, type }], skipped }
// where a ref is the concept's normalized name.
export function planSave(draft, choices, nodes, allEdges) {
  const { concepts, links } = applyChoices(draft, choices)
  const idByRef = new Map()
  nodes.forEach((node) => {
    const ref = normalize(node.title)
    if (!idByRef.has(ref)) idByRef.set(ref, node.id)
  })

  const refByKey = new Map()
  const create = []
  const planned = new Set()
  concepts.forEach((concept) => {
    const ref = normalize(concept.title)
    refByKey.set(concept.key, ref)
    if (idByRef.has(ref) || planned.has(ref)) return
    planned.add(ref)
    create.push({ ref, concept })
  })

  // Rule checks run on ids for existing concepts and on stand-ins for new ones.
  const idOf = (ref) => idByRef.get(ref) ?? `new:${ref}`
  const simulated = [...allEdges]
  const accepted = []
  let skipped = 0
  const tryLink = (sourceRef, targetRef, type) => {
    const source = idOf(sourceRef)
    const target = idOf(targetRef)
    if (source === target || edgeExists(simulated, type, source, target)) return
    const hasParent = type === 'parent_of'
      && simulated.some((edge) => edge.relation_type === 'parent_of' && edge.target_node_id === target)
    if (hasParent || wouldCreateCycle(simulated, type, source, target)) {
      skipped += 1
      return
    }
    simulated.push({ source_node_id: source, target_node_id: target, relation_type: type })
    accepted.push({ sourceRef, targetRef, type })
  }

  concepts.forEach((concept) => {
    if (concept.parentKey) tryLink(refByKey.get(concept.parentKey), refByKey.get(concept.key), 'parent_of')
  })
  links.forEach((link) => tryLink(refByKey.get(link.sourceKey), refByKey.get(link.targetKey), link.type))

  return { create, idByRef, links: accepted, skipped }
}

// Positions for the new concepts, placed under whatever is already on the tree.
export function placeNewConcepts(plan, nodes) {
  const fakeNodes = plan.create.map(({ ref }) => ({ id: ref }))
  const fakeEdges = plan.links.map((link) => ({
    relation_type: link.type,
    source_node_id: link.sourceRef,
    target_node_id: link.targetRef,
  }))
  const layout = layoutTree(fakeNodes, fakeEdges)
  const placed = nodes.filter((node) => node.position_y != null)
  const top = placed.length ? Math.max(...placed.map((node) => node.position_y)) + 160 : 0
  return new Map([...layout].map(([ref, { x, y }]) => [ref, { x, y: y + top }]))
}
