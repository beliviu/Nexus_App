// Topics in reading order: a topic is followed by its subtopics.
export function orderTopics(topics) {
  const byOrder = (a, b) => (a.sort_order - b.sort_order) || a.title.localeCompare(b.title)
  const children = new Map()
  topics.forEach((topic) => {
    const key = topic.parent_topic_id ?? null
    if (!children.has(key)) children.set(key, [])
    children.get(key).push(topic)
  })
  const ids = new Set(topics.map((topic) => topic.id))
  const ordered = []
  const visit = (topic, depth) => {
    ordered.push({ ...topic, depth })
    ;(children.get(topic.id) ?? []).sort(byOrder).forEach((child) => visit(child, depth + 1))
  }
  topics
    .filter((topic) => !topic.parent_topic_id || !ids.has(topic.parent_topic_id))
    .sort(byOrder)
    .forEach((topic) => visit(topic, 0))
  return ordered
}
