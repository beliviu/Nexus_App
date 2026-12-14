// The data behind the galaxy view: every note, task, habit, goal and study
// concept becomes a star, grouped into clusters on a ring around the core.
// Pure and deterministic, so the same input always draws the same sky.
import { headingsOf } from './galaxyInsights.js'
import { noteConnections, plainText } from '../links.js'

const DAY = 86400000
const TASK_CAP = 150
const RECENT_DAYS = 30
const PREVIEW_MAX = 160
const BODY_MAX = 600

const KIND_COLORS = {
  notes: '#8fd3ff', tasks: '#7ee0c3', habits: '#a6e3a1', goals: '#c9b8ff', study: '#b4a7f5',
}
const COURSE_COLORS = {
  lavender: '#b4a7f5', sage: '#8fd1a8', blue: '#8cc4f2', rose: '#f0a8c0', amber: '#f2cf86', slate: '#b8c2d4',
}
const KIND_LABELS = { notes: 'Notes', tasks: 'Tasks', habits: 'Habits', goals: 'Goals', study: 'Study' }
const BASE_SIZE = { goal: 1.7, note: 1.15, concept: 1.0, habit: 1.05, task: 0.9 }
const LINK_ORDER = ['note-link', 'concept', 'goal', 'tag']

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const round3 = (value) => Math.round(value * 1000) / 1000
const roundAll = (point) => point.map(round3)
const text = (value) => (typeof value === 'string' ? value : '')

// A fixed string hash feeding a small seeded generator: no Math.random.
function hashString(value) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Sorting by id first means the input order never changes the result.
const byId = (list) => [...(list ?? [])].sort((a, b) => {
  const left = String(a.id)
  const right = String(b.id)
  return left < right ? -1 : left > right ? 1 : 0
})

const timeOf = (value) => {
  if (!value) return null
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? null : time
}

function localDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function firstLine(content) {
  const lines = plainText(content).split('\n').map((line) => line.replace(/^[\s\-#*>]+/, '').trim())
  return (lines.find(Boolean) ?? '').slice(0, PREVIEW_MAX)
}

function taskUrl(task) {
  const date = task.due_at ? localDate(task.due_at) : null
  return date ? `/planner?date=${date}` : '/planner'
}

// Open tasks by due date (undated last), then the most recently finished.
function pickTasks(tasks, now) {
  const since = now.getTime() - RECENT_DAYS * DAY
  const finishedAt = (task) => timeOf(task.completed_at) ?? timeOf(task.updated_at)
  const open = tasks.filter((task) => !task.completed)
  const dueOf = (task) => (task.due_at ? timeOf(task.due_at) : null) ?? Infinity
  open.sort((a, b) => (dueOf(a) === dueOf(b) ? 0 : dueOf(a) < dueOf(b) ? -1 : 1))
  const done = tasks
    .filter((task) => task.completed && finishedAt(task) !== null && finishedAt(task) >= since)
    .sort((a, b) => finishedAt(b) - finishedAt(a))
  return [...open, ...done].slice(0, TASK_CAP)
}

function makeStar(type, item, details) {
  const title = text(item.title).trim() || 'Untitled'
  const body = text(details.body).slice(0, BODY_MAX)
  return {
    key: `${type}:${item.id}`,
    id: item.id,
    type,
    cluster: details.cluster,
    title,
    position: [0, 0, 0],
    size: BASE_SIZE[type],
    color: '',
    dim: details.dim,
    mark: details.mark ?? null,
    url: details.url,
    moons: details.moons ?? [],
    changedAt: timeOf(item.updated_at) ?? timeOf(item.completed_at) ?? timeOf(item.created_at),
    searchText: `${title} ${body}`.toLowerCase(),
    meta: details.meta,
  }
}

function collectItems(input, now) {
  const notes = byId(input.notes).map((note) => ({ ...note, title: text(note.title), content: text(note.content) }))
  const courses = byId(input.courses)
  const liveCourses = new Map(courses.filter((c) => !c.archived).map((c) => [c.id, c]))
  const archivedIds = new Set(courses.filter((c) => c.archived).map((c) => c.id))

  const groups = new Map()
  const add = (cluster, star) => groups.set(cluster, [...(groups.get(cluster) ?? []), star])

  notes.forEach((note) => add('notes', makeStar('note', note, {
    cluster: 'notes',
    dim: note.mark === 'cross',
    mark: note.mark === 'circle' ? 'urgent' : note.mark === 'cross' ? 'ruled-out' : null,
    url: `/knowledge?note=${note.id}`,
    body: plainText(note.content),
    moons: headingsOf(note.content),
    meta: { kind: note.kind, pinned: Boolean(note.pinned), preview: firstLine(note.content), updatedAt: note.updated_at ?? null },
  })))

  byId(input.concepts).forEach((concept) => {
    if (archivedIds.has(concept.course_id)) return
    const course = liveCourses.get(concept.course_id)
    const cluster = course ? `course:${course.id}` : 'study'
    add(cluster, makeStar('concept', concept, {
      cluster,
      dim: false,
      url: `/study/tree?course=${concept.course_id}&node=${concept.id}`,
      body: text(concept.description),
      meta: {
        courseTitle: course ? course.title : null,
        status: concept.understanding_status ?? null,
        preview: text(concept.description).slice(0, PREVIEW_MAX),
      },
    }))
  })

  pickTasks(byId(input.tasks), now).forEach((task) => add('tasks', makeStar('task', task, {
    cluster: 'tasks',
    dim: Boolean(task.completed),
    url: taskUrl(task),
    body: text(task.description),
    meta: { dueAt: task.due_at ?? null, completed: Boolean(task.completed), priority: task.priority ?? null },
  })))

  byId(input.habits).filter((habit) => !habit.archived).forEach((habit) => add('habits', makeStar('habit', habit, {
    cluster: 'habits', dim: false, url: '/growth', body: '', meta: {},
  })))

  byId(input.goals).forEach((goal) => add('goals', makeStar('goal', goal, {
    cluster: 'goals',
    dim: goal.status === 'completed' || goal.status === 'archived',
    url: '/growth',
    body: '',
    meta: { progress: goal.progress ?? null, status: goal.status ?? null, targetDate: goal.target_date ?? null },
  })))

  return { groups, notes, liveCourses }
}

function clusterColor(id, course) {
  if (course) return COURSE_COLORS[course.color] ?? COURSE_COLORS.lavender
  return KIND_COLORS[id]
}

function orderedClusters(groups, liveCourses) {
  const courseIds = [...liveCourses.values()]
    .filter((course) => groups.has(`course:${course.id}`))
    .sort((a, b) => text(a.title).localeCompare(text(b.title)) || String(a.id).localeCompare(String(b.id)))
    .map((course) => `course:${course.id}`)
  const ids = ['notes', ...courseIds, 'study', 'tasks', 'habits', 'goals']
  return ids.filter((id) => groups.has(id)).map((id) => {
    const course = id.startsWith('course:') ? liveCourses.get(id.slice(7)) ?? [...liveCourses.values()].find((c) => `course:${c.id}` === id) : null
    const count = groups.get(id).length
    return {
      id,
      kind: course ? 'course' : id,
      label: course ? text(course.title).trim() || 'Untitled' : KIND_LABELS[id],
      count,
      color: clusterColor(id, course),
      center: [0, 0, 0],
      radius: clamp(2.6 + 1.1 * Math.sqrt(count), 3, 10),
    }
  })
}

// Evenly spaced round a ring, wide enough that neighbours never touch.
function placeClusters(clusters) {
  const count = clusters.length
  let ring = Math.max(22, 7 * count)
  if (count > 1) {
    clusters.forEach((cluster, index) => {
      const next = clusters[(index + 1) % count]
      ring = Math.max(ring, (cluster.radius + next.radius + 3) / (2 * Math.sin(Math.PI / count)))
    })
  }
  clusters.forEach((cluster, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / count
    const lift = (hashString(cluster.id) / 4294967296) * 5 - 2.5
    cluster.center = roundAll([ring * Math.cos(angle), lift, ring * Math.sin(angle)])
  })
}

// Each group is a small solar system: a planet in the middle and its stars
// on a few rings around it, all in one gently tilted plane. The rings are kept
// well apart, so stars on different rings never touch.
function shapeSystem(cluster) {
  const seed = hashString(`${cluster.id}#tilt`) / 4294967296
  const planet = round3(clamp(cluster.radius * 0.3, 1.1, 2.6))
  const inner = planet * 1.5 + 0.7
  const outer = cluster.radius - 0.2
  let rings = clamp(Math.round(Math.sqrt(cluster.count) * 0.7), 1, 6)
  while (rings > 1 && (outer - inner) / (rings - 1) < 1.1) rings -= 1
  cluster.planet = planet
  cluster.orbits = rings === 1
    ? [round3((inner + outer) / 2)]
    : Array.from({ length: rings }, (_, index) => round3(inner + ((outer - inner) * index) / (rings - 1)))
  cluster.tilt = [round3((seed - 0.5) * 0.44), round3((((seed * 7.31) % 1) - 0.5) * 0.44)]
}

// A point on one of a system's rings, relative to its planet.
export function orbitPoint(tilt, radius, angle) {
  const x = Math.cos(angle) * radius
  const z = Math.sin(angle) * radius
  // Turned about x, then about z, by the system's tilt.
  const y1 = -z * Math.sin(tilt[0])
  const z1 = z * Math.cos(tilt[0])
  return [x * Math.cos(tilt[1]) - y1 * Math.sin(tilt[1]), x * Math.sin(tilt[1]) + y1 * Math.cos(tilt[1]), z1]
}

// A star keeps its ring and angle from its id, so adding one moves no other
// unless they would touch; a crowded spot is retried, and if every try is
// crowded the roomiest one is kept.
function placeStars(stars, cluster) {
  const placed = []
  const total = cluster.orbits.reduce((sum, radius) => sum + radius, 0)
  stars.sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0))
  stars.forEach((star) => {
    const random = seededRandom(hashString(String(star.id)))
    // Longer rings hold more stars.
    const pick = () => {
      let weight = random() * total
      let ring = 0
      while (ring < cluster.orbits.length - 1 && weight > cluster.orbits[ring]) {
        weight -= cluster.orbits[ring]
        ring += 1
      }
      return orbitPoint(cluster.tilt, cluster.orbits[ring], random() * 2 * Math.PI)
    }
    const room = (point) => placed.reduce((least, other) => Math.min(least, Math.hypot(
      other[0] - point[0], other[1] - point[1], other[2] - point[2])), Infinity)
    let best = pick()
    let bestRoom = room(best)
    for (let tries = 1; tries < 24 && bestRoom < 0.9; tries += 1) {
      const point = pick()
      const space = room(point)
      if (space > bestRoom) {
        best = point
        bestRoom = space
      }
    }
    placed.push(best)
    star.position = roundAll(best.map((value, axis) => value + cluster.center[axis]))
    star.color = cluster.color
  })
}

function buildLinks(input, notes, stars) {
  const keys = new Set(stars.map((star) => star.key))
  const found = []
  const push = (from, to, kind) => found.push({ from, to, kind })

  noteConnections(notes).forEach((edge) => push(`note:${edge.from}`, `note:${edge.to}`, edge.kind === 'link' ? 'note-link' : 'tag'))
  byId(input.conceptLinks).forEach((edge) => push(`concept:${edge.source_node_id}`, `concept:${edge.target_node_id}`, 'concept'))
  const toGoal = (type, list) => byId(list).forEach((item) => {
    if (item.goal_id) push(`${type}:${item.id}`, `goal:${item.goal_id}`, 'goal')
  })
  toGoal('task', input.tasks)
  toGoal('habit', input.habits)
  toGoal('note', input.notes)

  // Strongest kind first, so a pair joined twice keeps the stronger thread.
  const ranked = LINK_ORDER.flatMap((kind) => found.filter((link) => link.kind === kind))
  const seen = new Set()
  return ranked.filter((link) => {
    if (link.from === link.to || !keys.has(link.from) || !keys.has(link.to)) return false
    const pair = link.from < link.to ? `${link.from}|${link.to}` : `${link.to}|${link.from}`
    if (seen.has(pair)) return false
    seen.add(pair)
    return true
  })
}

function sizeStars(stars, links, notes) {
  const degree = new Map()
  links.forEach((link) => {
    degree.set(link.from, (degree.get(link.from) ?? 0) + 1)
    degree.set(link.to, (degree.get(link.to) ?? 0) + 1)
  })
  const pinned = new Set(notes.filter((note) => note.pinned).map((note) => `note:${note.id}`))
  stars.forEach((star) => {
    const grown = star.size + 0.14 * Math.min(degree.get(star.key) ?? 0, 6) + (pinned.has(star.key) ? 0.3 : 0)
    star.size = round3(clamp(grown, 0.6, 2.4))
  })
}

export function buildGalaxy(input = {}) {
  const now = input.now instanceof Date ? input.now : new Date()
  const { groups, notes, liveCourses } = collectItems(input, now)
  const clusters = orderedClusters(groups, liveCourses)
  placeClusters(clusters)

  const stars = clusters.flatMap((cluster) => {
    const members = groups.get(cluster.id)
    shapeSystem(cluster)
    placeStars(members, cluster)
    return members
  })
  const links = buildLinks(input, notes, stars)
  sizeStars(stars, links, notes)

  const radius = clusters.length
    ? round3(Math.max(...clusters.map((cluster) => Math.hypot(...cluster.center) + cluster.radius)))
    : 0
  return { clusters, stars, links, radius }
}

const words = (query) => text(query).toLowerCase().split(/\s+/).filter(Boolean)

export function searchStars(stars, query, limit = 8) {
  const parts = words(query)
  if (!parts.length) return []
  const whole = parts.join(' ')
  const rank = (star) => {
    const title = star.title.toLowerCase()
    return title.startsWith(whole) ? 0 : title.includes(whole) ? 1 : 2
  }
  return (stars ?? [])
    .filter((star) => parts.every((word) => star.searchText.includes(word)))
    .sort((a, b) => rank(a) - rank(b) || b.size - a.size || a.title.localeCompare(b.title))
    .slice(0, limit)
}

export function neighbours(links, key) {
  const found = new Set()
  ;(links ?? []).forEach((link) => {
    if (link.from === key) found.add(link.to)
    if (link.to === key) found.add(link.from)
  })
  return [...found]
}

// Cameras look from outside the ring, raised, so the whole scene faces them.
const outward = (point, lift) => {
  const length = Math.hypot(point[0], point[2])
  const flat = length > 1e-6 ? [point[0] / length, point[2] / length] : [0, 1]
  const angle = (lift * Math.PI) / 180
  return [flat[0] * Math.cos(angle), Math.sin(angle), flat[1] * Math.cos(angle)]
}

const lookFrom = (target, direction, distance) => ({
  position: roundAll(target.map((value, axis) => value + direction[axis] * distance)),
  target: roundAll(target),
})

export function viewFor(target, aspect = 1) {
  const room = aspect < 1 ? clamp(1 / aspect, 1, 1.8) : 1
  if (target.type === 'cluster') {
    return lookFrom(target.center, outward(target.center, 35), target.radius * 2.8 * room)
  }
  if (target.type === 'star') {
    return lookFrom(target.position, outward(target.position, 35), 7 * room)
  }
  const distance = Math.max(target.radius ?? 0, 20) * 1.9 * room
  // A tall screen looks down more steeply: the ring then shows rounder and
  // fills the height instead of leaving a band of empty sky above and below.
  const steep = aspect < 1 ? clamp((1 - aspect) / 0.5, 0, 1) * 20 : 0
  const angle = ((50 + steep) * Math.PI) / 180
  return lookFrom([0, 0, 0], [0, Math.sin(angle), Math.cos(angle)], distance)
}

// Roughly bell shaped, from three flat draws.
const soft = (random) => (random() + random() + random()) / 1.5 - 1

export function dustField(count, seed = 1, radius = 40) {
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const tints = new Float32Array(count)
  const random = seededRandom(hashString(`dust:${seed}`))
  const limit = radius * 1.149
  for (let i = 0; i < count; i += 1) {
    const reach = Math.pow(random(), 1.7)
    const arm = Math.floor(random() * 3)
    const flatRadius = reach * radius
    // A logarithmic spiral: the further out, the more each arm has wound.
    const angle = (arm * 2 * Math.PI) / 3 + 2.4 * Math.log(1 + reach * 6) + soft(random) * (0.5 - 0.3 * reach)
    const x = Math.cos(angle) * flatRadius + soft(random) * radius * 0.04
    const z = Math.sin(angle) * flatRadius + soft(random) * radius * 0.04
    const y = soft(random) * radius * (0.02 + 0.1 * (1 - reach) * (1 - reach))
    const length = Math.hypot(x, y, z)
    const squeeze = length > limit ? limit / length : 1
    positions[i * 3] = x * squeeze
    positions[i * 3 + 1] = y * squeeze
    positions[i * 3 + 2] = z * squeeze
    sizes[i] = 0.3 + 1.3 * Math.pow(random(), 3)
    tints[i] = clamp(1 - reach * 0.9 + (random() - 0.5) * 0.4, 0, 1)
  }
  return { positions, sizes, tints }
}
