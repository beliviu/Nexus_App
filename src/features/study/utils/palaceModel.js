// Turns the Study data (courses, topics, concepts, notes) into a 3D world.
//
//   World   -> every course is a Building
//   Building -> every topic is a Room (plus a "Lobby" for unfiled items)
//   Room    -> every concept, and every note no concept points at, is an Object
//
// The layout is computed, never stored: the same data always gives the same
// world, so there is nothing to keep in sync and nothing for a bad save to
// corrupt. Units are metres. Y is up. Rooms and objects are positioned
// relative to their parent (building / room), so the scene can nest groups.

export const lobbyId = 'lobby'

const objectSpacing = 2.4
const roomPadding = 3
const roomGap = 2.5
const buildingPadding = 3
const buildingGap = 10
const minRoomSize = 9

// Centered grid: n items in `cols` columns, spaced `spacing` apart.
function gridPositions(count, cols, spacing) {
  const rows = Math.ceil(count / cols)
  return Array.from({ length: count }, (_, index) => {
    const column = index % cols
    const row = Math.floor(index / cols)
    const itemsInRow = row === rows - 1 ? count - row * cols : cols
    return [
      (column - (itemsInRow - 1) / 2) * spacing,
      (row - (rows - 1) / 2) * spacing,
    ]
  })
}

const byTitle = (a, b) => a.title.localeCompare(b.title)

// Topics in reading order: a topic is followed by its subtopics.
export function orderTopics(topics) {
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
    ;(children.get(topic.id) ?? [])
      .sort((a, b) => (a.sort_order - b.sort_order) || byTitle(a, b))
      .forEach((child) => visit(child, depth + 1))
  }
  topics
    .filter((topic) => !topic.parent_topic_id || !ids.has(topic.parent_topic_id))
    .sort((a, b) => (a.sort_order - b.sort_order) || byTitle(a, b))
    .forEach((topic) => visit(topic, 0))
  return ordered
}

// Everything that lives in one course, grouped by room (topic id or lobby).
function objectsByRoom(courseNodes, courseNotes, topicIds) {
  const noteById = new Map(courseNotes.map((note) => [note.id, note]))
  const referenced = new Set(courseNodes.map((node) => node.content_note_id).filter(Boolean))
  const roomOf = (topicId) => (topicId && topicIds.has(topicId) ? topicId : lobbyId)
  const rooms = new Map()
  const add = (room, object) => {
    if (!rooms.has(room)) rooms.set(room, [])
    rooms.get(room).push(object)
  }

  courseNodes.forEach((node) => {
    const note = node.content_note_id ? noteById.get(node.content_note_id) : null
    add(roomOf(node.topic_id ?? note?.topic_id), {
      id: `node:${node.id}`,
      kind: 'node',
      nodeId: node.id,
      noteId: note?.id ?? null,
      title: node.title,
      nodeType: node.node_type,
      status: node.understanding_status,
      hasNote: Boolean(note),
    })
  })
  courseNotes.filter((note) => !referenced.has(note.id)).forEach((note) => {
    add(roomOf(note.topic_id), {
      id: `note:${note.id}`,
      kind: 'note',
      nodeId: null,
      noteId: note.id,
      title: note.title || 'Untitled note',
      nodeType: 'note',
      status: null,
      hasNote: true,
    })
  })
  rooms.forEach((list) => list.sort(byTitle))
  return rooms
}

function buildBuilding(course, data) {
  const topics = orderTopics(data.topics.filter((topic) => topic.course_id === course.id))
  const topicIds = new Set(topics.map((topic) => topic.id))
  const grouped = objectsByRoom(
    data.nodes.filter((node) => node.course_id === course.id),
    data.notes.filter((note) => note.course_id === course.id),
    topicIds,
  )

  const roomDefs = topics.map((topic) => ({ id: topic.id, topicId: topic.id, title: topic.title, depth: topic.depth }))
  if (grouped.has(lobbyId) || roomDefs.length === 0) {
    roomDefs.unshift({ id: lobbyId, topicId: null, title: 'Lobby', depth: 0 })
  }

  // Every room in a building is the same size, so the corridor grid stays tidy.
  const biggest = Math.max(1, ...roomDefs.map((room) => (grouped.get(room.id) ?? []).length))
  const objectCols = Math.max(1, Math.ceil(Math.sqrt(biggest)))
  const roomSize = Math.max(minRoomSize, objectCols * objectSpacing + roomPadding * 2)

  const roomCols = Math.max(1, Math.ceil(Math.sqrt(roomDefs.length)))
  const roomStep = roomSize + roomGap
  const roomSpots = gridPositions(roomDefs.length, roomCols, roomStep)
  const roomRows = Math.ceil(roomDefs.length / roomCols)
  const width = roomCols * roomStep - roomGap + buildingPadding * 2
  const depth = roomRows * roomStep - roomGap + buildingPadding * 2

  const rooms = roomDefs.map((room, index) => {
    const objects = grouped.get(room.id) ?? []
    const cols = Math.max(1, Math.ceil(Math.sqrt(objects.length)))
    const spots = gridPositions(objects.length, cols, objectSpacing)
    return {
      ...room,
      courseId: course.id,
      size: roomSize,
      position: [roomSpots[index][0], 0, roomSpots[index][1]],
      objects: objects.map((object, objectIndex) => ({
        ...object,
        courseId: course.id,
        roomId: room.id,
        position: [spots[objectIndex][0], 0, spots[objectIndex][1]],
      })),
    }
  })

  const objectCount = rooms.reduce((sum, room) => sum + room.objects.length, 0)
  return {
    id: course.id,
    title: course.title,
    color: course.color,
    width,
    depth,
    // Taller buildings hold more: a quiet visual cue for how much is inside.
    height: Math.min(14, 5 + Math.sqrt(objectCount) * 1.2),
    rooms,
    objectCount,
    needsReview: rooms.reduce((sum, room) => sum + room.objects.filter((object) => object.status === 'review').length, 0),
  }
}

// data: { courses, topics, nodes, notes } as the Study services return them.
export function buildPalace({ courses = [], topics = [], nodes = [], notes = [] }) {
  const activeCourses = courses.filter((course) => !course.archived)
  const buildings = activeCourses.map((course) => buildBuilding(course, { topics, nodes, notes }))

  // Buildings sit on a grid of equal cells, centred on the origin.
  const cell = Math.max(0, ...buildings.map((building) => Math.max(building.width, building.depth))) + buildingGap
  const cols = Math.max(1, Math.ceil(Math.sqrt(buildings.length)))
  const spots = gridPositions(buildings.length, cols, cell)
  buildings.forEach((building, index) => {
    building.position = [spots[index][0], 0, spots[index][1]]
  })

  const extent = buildings.length
    ? Math.max(...buildings.map((building) => Math.max(
      Math.abs(building.position[0]) + building.width / 2,
      Math.abs(building.position[2]) + building.depth / 2,
    )))
    : 10
  return { buildings, extent, cell }
}

// Where the camera should look to frame a part of the world, in world units.
// Returns { target: [x,y,z], distance } for overview, a building or a room.
export function focusFor(palace, buildingId = null, roomId = null) {
  if (!buildingId) {
    return { target: [0, 0, 0], distance: Math.max(24, palace.extent * 2.4) }
  }
  const building = palace.buildings.find((item) => item.id === buildingId)
  if (!building) return focusFor(palace)
  if (!roomId) {
    return {
      target: [building.position[0], building.height / 3, building.position[2]],
      distance: Math.max(18, Math.max(building.width, building.depth) * 1.7),
    }
  }
  const room = building.rooms.find((item) => item.id === roomId)
  if (!room) return focusFor(palace, buildingId)
  return {
    target: [building.position[0] + room.position[0], 0.8, building.position[2] + room.position[2]],
    distance: Math.max(9, room.size * 1.25),
  }
}

// Finds objects by title for the search button. Case-insensitive, no fuzziness:
// with a few hundred objects a plain filter is instant and predictable.
export function searchPalace(palace, query, limit = 12) {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const results = []
  for (const building of palace.buildings) {
    for (const room of building.rooms) {
      for (const object of room.objects) {
        if (object.title.toLowerCase().includes(needle)) {
          results.push({ object, room, building })
          if (results.length >= limit) return results
        }
      }
    }
  }
  return results
}
