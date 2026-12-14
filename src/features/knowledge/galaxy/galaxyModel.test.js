// Run with: node --test src/features/knowledge/galaxy/galaxyModel.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildGalaxy, dustField, neighbours, orbitPoint, searchStars, viewFor } from './galaxyModel.js'

const now = new Date('2026-12-14T12:00:00Z')
const daysAgo = (days) => new Date(now.getTime() - days * 86400000).toISOString()

const note = (id, extra = {}) => ({
  id, title: `Note ${id}`, content: '', kind: 'sticky', mark: null, pinned: false, color: 'yellow',
  goal_id: null, updated_at: daysAgo(1), ...extra,
})
const task = (id, extra = {}) => ({
  id, title: `Task ${id}`, description: '', due_at: null, completed: false, completed_at: null,
  goal_id: null, priority: 'medium', updated_at: daysAgo(1), ...extra,
})
const habit = (id, extra = {}) => ({ id, title: `Habit ${id}`, archived: false, goal_id: null, ...extra })
const goal = (id, extra = {}) => ({ id, title: `Goal ${id}`, status: 'active', progress: 40, target_date: null, ...extra })
const course = (id, extra = {}) => ({ id, title: `Course ${id}`, color: 'blue', archived: false, ...extra })
const concept = (id, courseId, extra = {}) => ({
  id, title: `Concept ${id}`, description: '', course_id: courseId, understanding_status: 'learning',
  updated_at: daysAgo(1), ...extra,
})

const build = (input) => buildGalaxy({ now, ...input })
const starOf = (galaxy, key) => galaxy.stars.find((star) => star.key === key)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const many = (count, make) => Array.from({ length: count }, (_, index) => make(`id${String(index).padStart(3, '0')}`))

const mixed = () => ({
  notes: [note('n1', { content: 'see [[Note n2]] #idea' }), note('n2', { content: '#idea' }), note('n3', { pinned: true })],
  tasks: [task('t1', { goal_id: 'g1', due_at: '2026-12-20T09:00:00Z' }), task('t2')],
  habits: [habit('h1', { goal_id: 'g1' })],
  goals: [goal('g1')],
  courses: [course('c1'), course('c2', { color: 'rose' })],
  concepts: [concept('k1', 'c1'), concept('k2', 'c1'), concept('k3', 'c2')],
  conceptLinks: [{ id: 'l1', source_node_id: 'k1', target_node_id: 'k2', relation_type: 'related' }],
})

test('the same input twice gives the same galaxy', () => {
  assert.deepEqual(build(mixed()), build(mixed()))
})

test('positions do not depend on the order of the input arrays', () => {
  const input = mixed()
  const flipped = Object.fromEntries(Object.entries(input).map(([key, list]) => [key, [...list].reverse()]))
  const a = build(input)
  const b = build(flipped)
  a.stars.forEach((star) => assert.deepEqual(starOf(b, star.key).position, star.position))
  assert.deepEqual(a.clusters, b.clusters)
})

test('empty or missing input gives an empty galaxy', () => {
  const empty = { clusters: [], stars: [], links: [], radius: 0 }
  assert.deepEqual(buildGalaxy({}), empty)
  assert.deepEqual(buildGalaxy(), empty)
  assert.deepEqual(build({ notes: [], tasks: [], courses: [] }), empty)
})

test('empty kinds are omitted and clusters come in the agreed order', () => {
  const galaxy = build({
    notes: [note('n1')],
    goals: [goal('g1')],
    habits: [habit('h1')],
    tasks: [task('t1')],
    courses: [course('cb', { title: 'Biology' }), course('ca', { title: 'Algebra' }), course('cz', { title: 'Zoology' })],
    concepts: [concept('k1', 'cb'), concept('k2', 'ca'), concept('k3', 'missing')],
  })
  assert.deepEqual(galaxy.clusters.map((cluster) => cluster.id),
    ['notes', 'course:ca', 'course:cb', 'study', 'tasks', 'habits', 'goals'])
  assert.deepEqual(galaxy.clusters.map((cluster) => cluster.label),
    ['Notes', 'Algebra', 'Biology', 'Study', 'Tasks', 'Habits', 'Goals'])
  assert.equal(galaxy.clusters.find((cluster) => cluster.id === 'course:ca').kind, 'course')
  assert.equal(build({ notes: [note('n1')] }).clusters.length, 1)
})

test('archived courses and archived habits are left out', () => {
  const galaxy = build({
    habits: [habit('h1'), habit('h2', { archived: true })],
    courses: [course('c1', { archived: true }), course('c2')],
    concepts: [concept('k1', 'c1'), concept('k2', 'c2')],
  })
  assert.deepEqual(galaxy.stars.map((star) => star.key).sort(), ['concept:k2', 'habit:h1'])
  assert.ok(!galaxy.clusters.some((cluster) => cluster.id === 'course:c1'))
})

test('a concept whose course is unknown goes to the Study cluster', () => {
  const galaxy = build({ concepts: [concept('k1', 'nowhere')] })
  assert.equal(galaxy.clusters.length, 1)
  assert.equal(galaxy.clusters[0].id, 'study')
  assert.equal(galaxy.clusters[0].label, 'Study')
  assert.equal(starOf(galaxy, 'concept:k1').cluster, 'study')
  assert.equal(starOf(galaxy, 'concept:k1').meta.courseTitle, null)
})

test('cluster colours follow the kind and the course colour', () => {
  const galaxy = build({
    notes: [note('n1')], tasks: [task('t1')], habits: [habit('h1')], goals: [goal('g1')],
    courses: [course('c1', { color: 'rose' }), course('c2', { color: 'mystery', title: 'Zed' })],
    concepts: [concept('k1', 'c1'), concept('k2', 'c2'), concept('k3', 'x')],
  })
  const colour = (id) => galaxy.clusters.find((cluster) => cluster.id === id).color
  assert.equal(colour('notes'), '#8fd3ff')
  assert.equal(colour('tasks'), '#7ee0c3')
  assert.equal(colour('habits'), '#a6e3a1')
  assert.equal(colour('goals'), '#c9b8ff')
  assert.equal(colour('study'), '#b4a7f5')
  assert.equal(colour('course:c1'), '#f0a8c0')
  assert.equal(colour('course:c2'), '#b4a7f5')
  assert.equal(starOf(galaxy, 'note:n1').color, '#8fd3ff')
})

test('tasks: old finished ones drop, recent ones stay and dim, open ones stay', () => {
  const galaxy = build({
    tasks: [
      task('open'),
      task('recent', { completed: true, completed_at: daysAgo(3) }),
      task('old', { completed: true, completed_at: daysAgo(45) }),
      task('fallback-new', { completed: true, completed_at: null, updated_at: daysAgo(5) }),
      task('fallback-old', { completed: true, completed_at: null, updated_at: daysAgo(40) }),
    ],
  })
  assert.deepEqual(galaxy.stars.map((star) => star.id).sort(), ['fallback-new', 'open', 'recent'])
  assert.equal(starOf(galaxy, 'task:recent').dim, true)
  assert.equal(starOf(galaxy, 'task:open').dim, false)
})

test('the task cluster holds at most 150 stars, open tasks first', () => {
  const open = many(100, (id) => task(`o-${id}`, { due_at: '2026-12-30T00:00:00Z' }))
  const done = many(100, (id) => task(`d-${id}`, { completed: true, completed_at: daysAgo(2) }))
  const galaxy = build({ tasks: [...done, ...open] })
  assert.equal(galaxy.stars.length, 150)
  assert.equal(galaxy.stars.filter((star) => star.id.startsWith('o-')).length, 100)
  assert.equal(galaxy.clusters[0].count, 150)
})

test('open tasks are kept by due date with undated ones last, then newest finished', () => {
  const late = many(150, (id) => task(`late-${id}`, { due_at: '2027-02-01T00:00:00Z' }))
  const galaxy = build({
    tasks: [
      ...late,
      task('soon', { due_at: '2026-12-15T00:00:00Z' }),
      task('nodate'),
    ],
  })
  const keys = galaxy.stars.map((star) => star.id)
  assert.equal(keys.length, 150)
  assert.ok(keys.includes('soon'))
  assert.ok(!keys.includes('nodate'))

  const finished = build({
    tasks: [
      task('older', { completed: true, completed_at: daysAgo(20) }),
      ...many(150, (id) => task(`newer-${id}`, { completed: true, completed_at: daysAgo(1) })),
    ],
  })
  assert.ok(!finished.stars.some((star) => star.id === 'older'))
})

test('cluster centres do not overlap, even with 8 clusters of 150 stars', () => {
  const galaxy = build({
    notes: many(150, (id) => note(id)),
    tasks: many(150, (id) => task(id)),
    habits: many(150, (id) => habit(id)),
    goals: many(150, (id) => goal(id)),
    courses: [course('c1'), course('c2'), course('c3')],
    concepts: [
      ...many(150, (id) => concept(`a${id}`, 'c1')),
      ...many(150, (id) => concept(`b${id}`, 'c2')),
      ...many(150, (id) => concept(`c${id}`, 'c3')),
      ...many(150, (id) => concept(`d${id}`, 'none')),
    ],
  })
  assert.equal(galaxy.clusters.length, 8)
  const { clusters } = galaxy
  clusters.forEach((cluster, index) => {
    const next = clusters[(index + 1) % clusters.length]
    assert.ok(dist(cluster.center, next.center) >= cluster.radius + next.radius + 3)
  })
})

test('neighbouring clusters keep clear of each other for any number of clusters', () => {
  const pieces = [
    { notes: many(60, (id) => note(id)) },
    { tasks: many(60, (id) => task(id)) },
    { habits: many(60, (id) => habit(id)) },
    { goals: many(60, (id) => goal(id)) },
    { courses: [course('c1')], concepts: many(60, (id) => concept(id, 'c1')) },
    { courses: [course('c2')], concepts: many(60, (id) => concept(`z${id}`, 'c2')) },
  ]
  for (let count = 2; count <= pieces.length; count += 1) {
    const galaxy = build(pieces.slice(0, count).reduce((all, piece) => ({
      ...all,
      ...piece,
      courses: [...(all.courses ?? []), ...(piece.courses ?? [])],
      concepts: [...(all.concepts ?? []), ...(piece.concepts ?? [])],
    }), {}))
    const { clusters } = galaxy
    assert.equal(clusters.length, count)
    clusters.forEach((cluster, index) => {
      const next = clusters[(index + 1) % count]
      assert.ok(dist(cluster.center, next.center) >= cluster.radius + next.radius + 3, `${count} clusters`)
    })
  }
})

test('cluster radius grows with size and is clamped', () => {
  const galaxy = build({
    notes: [note('n1')],
    tasks: many(20, (id) => task(id)),
    goals: many(150, (id) => goal(id)),
  })
  const radius = (id) => galaxy.clusters.find((cluster) => cluster.id === id).radius
  assert.ok(Math.abs(radius('notes') - 3.7) < 1e-9)
  assert.ok(Math.abs(radius('tasks') - (2.6 + 1.1 * Math.sqrt(20))) < 1e-9)
  assert.equal(radius('goals'), 10)
})

test('a single cluster sits on the ring, not on the core', () => {
  const galaxy = build({ notes: [note('n1')] })
  const [x, , z] = galaxy.clusters[0].center
  assert.ok(Math.hypot(x, z) >= 22 - 1e-9)
})

test('cluster centres are on a ring with a small height offset', () => {
  const galaxy = build(mixed())
  galaxy.clusters.forEach((cluster) => {
    assert.ok(cluster.center[1] >= -2.5 && cluster.center[1] <= 2.5)
    assert.ok(Math.hypot(cluster.center[0], cluster.center[2]) >= 22 - 1e-6)
  })
  const rings = galaxy.clusters.map((cluster) => Math.round(Math.hypot(cluster.center[0], cluster.center[2]) * 1000))
  assert.ok(rings.every((ring) => Math.abs(ring - rings[0]) <= 2))
})

test('the galaxy radius reaches the outer edge of the farthest cluster', () => {
  const galaxy = build(mixed())
  const expected = Math.max(...galaxy.clusters.map((cluster) => Math.hypot(...cluster.center) + cluster.radius))
  assert.ok(Math.abs(galaxy.radius - expected) < 0.001)
})

test('every star lies inside its cluster', () => {
  const galaxy = build({
    notes: many(120, (id) => note(id)),
    tasks: many(40, (id) => task(id)),
    goals: [goal('g1')],
  })
  const byId = new Map(galaxy.clusters.map((cluster) => [cluster.id, cluster]))
  galaxy.stars.forEach((star) => {
    const cluster = byId.get(star.cluster)
    assert.ok(cluster, 'star has a cluster')
    assert.ok(dist(star.position, cluster.center) <= cluster.radius + 0.01)
  })
})

test('stars in one cluster are spread out, not stacked', () => {
  const galaxy = build({ notes: many(60, (id) => note(id)) })
  const close = galaxy.stars.filter((a, index) =>
    galaxy.stars.slice(index + 1).some((b) => dist(a.position, b.position) < 0.5))
  assert.ok(close.length <= 3)
})

test('star shape: key, title, mark, dim, colour', () => {
  const galaxy = build({
    notes: [
      note('a', { title: '  Hello  ', mark: 'circle' }),
      note('b', { title: '   ', mark: 'cross' }),
    ],
    goals: [goal('g1', { status: 'completed' }), goal('g2', { status: 'archived' }), goal('g3')],
  })
  const a = starOf(galaxy, 'note:a')
  assert.equal(a.type, 'note')
  assert.equal(a.id, 'a')
  assert.equal(a.title, 'Hello')
  assert.equal(a.mark, 'urgent')
  assert.equal(a.dim, false)
  const b = starOf(galaxy, 'note:b')
  assert.equal(b.title, 'Untitled')
  assert.equal(b.mark, 'ruled-out')
  assert.equal(b.dim, true)
  assert.equal(starOf(galaxy, 'goal:g1').dim, true)
  assert.equal(starOf(galaxy, 'goal:g2').dim, true)
  assert.equal(starOf(galaxy, 'goal:g3').dim, false)
  assert.equal(starOf(galaxy, 'goal:g3').mark, null)
})

test('urls open the item where it lives', () => {
  const due = new Date(2026, 11, 20, 9, 5)
  const galaxy = build({
    notes: [note('n1')],
    tasks: [task('t1', { due_at: due.toISOString() }), task('t2')],
    habits: [habit('h1')],
    goals: [goal('g1')],
    courses: [course('c1')],
    concepts: [concept('k1', 'c1')],
  })
  assert.equal(starOf(galaxy, 'note:n1').url, '/knowledge?note=n1')
  assert.equal(starOf(galaxy, 'concept:k1').url, '/study/tree?course=c1&node=k1')
  assert.equal(starOf(galaxy, 'task:t1').url, '/planner?date=2026-12-20')
  assert.equal(starOf(galaxy, 'task:t2').url, '/planner')
  assert.equal(starOf(galaxy, 'habit:h1').url, '/growth')
  assert.equal(starOf(galaxy, 'goal:g1').url, '/growth')
})

test('searchText is lower case title plus a capped body', () => {
  const galaxy = build({
    notes: [note('n1', { title: 'Big IDEA', content: 'About [[Other]] things' }), note('n2', { content: 'x'.repeat(900) })],
    tasks: [task('t1', { title: 'Pay Rent', description: 'Before FRIDAY' })],
  })
  assert.equal(starOf(galaxy, 'note:n1').searchText, 'big idea about other things')
  assert.equal(starOf(galaxy, 'task:t1').searchText, 'pay rent before friday')
  assert.equal(starOf(galaxy, 'note:n2').searchText.length, 'note n2 '.length + 600)
})

test('meta carries the raw details for the info card', () => {
  const galaxy = build({
    notes: [note('n1', { kind: 'photo', pinned: true, content: '\n## [[Plan]] for **today**\nsecond line', updated_at: '2026-12-01T00:00:00Z' })],
    tasks: [task('t1', { due_at: '2026-12-20T09:00:00Z', priority: 'high' })],
    habits: [habit('h1')],
    goals: [goal('g1', { progress: 70, status: 'active', target_date: '2027-01-01' })],
    courses: [course('c1', { title: 'Physics' })],
    concepts: [concept('k1', 'c1', { description: 'd'.repeat(300), understanding_status: 'mastered' })],
  })
  assert.deepEqual(starOf(galaxy, 'note:n1').meta, {
    kind: 'photo', pinned: true, preview: 'Plan for **today**', updatedAt: '2026-12-01T00:00:00Z',
  })
  assert.deepEqual(starOf(galaxy, 'task:t1').meta, { dueAt: '2026-12-20T09:00:00Z', completed: false, priority: 'high' })
  assert.deepEqual(starOf(galaxy, 'habit:h1').meta, {})
  assert.deepEqual(starOf(galaxy, 'goal:g1').meta, { progress: 70, status: 'active', targetDate: '2027-01-01' })
  const meta = starOf(galaxy, 'concept:k1').meta
  assert.equal(meta.courseTitle, 'Physics')
  assert.equal(meta.status, 'mastered')
  assert.equal(meta.preview.length, 160)
})

test('a note link gives a note-link, a shared tag gives a tag', () => {
  const galaxy = build({
    notes: [
      note('a', { content: 'see [[Note b]]' }),
      note('b'),
      note('c', { content: '#shared' }),
      note('d', { content: 'and #shared' }),
    ],
  })
  assert.deepEqual(galaxy.links, [
    { from: 'note:a', to: 'note:b', kind: 'note-link' },
    { from: 'note:c', to: 'note:d', kind: 'tag' },
  ])
})

test('a concept edge gives a concept link, and missing ends are dropped', () => {
  const galaxy = build({
    courses: [course('c1')],
    concepts: [concept('k1', 'c1'), concept('k2', 'c1')],
    conceptLinks: [
      { id: 'l1', source_node_id: 'k1', target_node_id: 'k2', relation_type: 'related' },
      { id: 'l2', source_node_id: 'k1', target_node_id: 'ghost', relation_type: 'related' },
      { id: 'l3', source_node_id: 'k1', target_node_id: 'k1', relation_type: 'related' },
    ],
  })
  assert.deepEqual(galaxy.links, [{ from: 'concept:k1', to: 'concept:k2', kind: 'concept' }])
})

test('goal_id on tasks, habits and notes links them to the goal', () => {
  const galaxy = build({
    notes: [note('n1', { goal_id: 'g1' })],
    tasks: [task('t1', { goal_id: 'g1' }), task('t2', { goal_id: 'ghost' })],
    habits: [habit('h1', { goal_id: 'g1' })],
    goals: [goal('g1')],
  })
  const kinds = galaxy.links.map((link) => `${link.from}>${link.to}:${link.kind}`).sort()
  assert.deepEqual(kinds, [
    'habit:h1>goal:g1:goal',
    'note:n1>goal:g1:goal',
    'task:t1>goal:g1:goal',
  ])
})

test('each pair is linked once and the strongest kind wins', () => {
  const galaxy = build({
    notes: [
      note('a', { title: 'Alpha', content: 'to [[Beta]] #t1' }),
      note('b', { title: 'Beta', content: 'back [[Alpha]] #t1', goal_id: 'g1' }),
    ],
    goals: [goal('g1')],
  })
  const between = galaxy.links.filter((link) => (link.from === 'note:a' || link.to === 'note:a')
    && (link.from === 'note:b' || link.to === 'note:b'))
  assert.equal(between.length, 1)
  assert.equal(between[0].kind, 'note-link')
  assert.ok(galaxy.links.every((link) => link.from !== link.to))
})

test('links to items left out of the galaxy are dropped', () => {
  const galaxy = build({
    tasks: [task('old', { completed: true, completed_at: daysAgo(90), goal_id: 'g1' })],
    goals: [goal('g1')],
  })
  assert.deepEqual(galaxy.links, [])
})

test('links make a star bigger, up to a limit', () => {
  const galaxy = build({
    notes: [note('lonely'), note('hub', { pinned: true }), note('pinned-lonely', { pinned: true })],
    tasks: many(10, (id) => task(id, { goal_id: 'g1' })),
    goals: [goal('g1')],
  })
  assert.equal(starOf(galaxy, 'note:lonely').size, 1.15)
  assert.equal(starOf(galaxy, 'note:pinned-lonely').size, 1.45)
  assert.equal(starOf(galaxy, 'task:id000').size, 1.04)
  assert.equal(starOf(galaxy, 'goal:g1').size, 2.4)

  const linked = build({
    notes: [note('a', { content: '[[Note b]]' }), note('b')],
  })
  assert.equal(starOf(linked, 'note:a').size, 1.29)
  assert.equal(starOf(linked, 'note:b').size, 1.29)
})

test('searchStars matches every word and ranks the title first', () => {
  const stars = [
    { key: 'a', title: 'Notes about space', searchText: 'notes about space', size: 1 },
    { key: 'b', title: 'Space travel', searchText: 'space travel rockets', size: 1 },
    { key: 'c', title: 'Cooking', searchText: 'cooking with space age gadgets', size: 3 },
    { key: 'd', title: 'Garden', searchText: 'garden plants', size: 1 },
  ]
  assert.deepEqual(searchStars(stars, 'space').map((star) => star.key), ['b', 'a', 'c'])
  assert.deepEqual(searchStars(stars, 'SPACE rockets').map((star) => star.key), ['b'])
  assert.deepEqual(searchStars(stars, 'space plants'), [])
  assert.deepEqual(searchStars(stars, 'travel space').map((star) => star.key), ['b'])
})

test('searchStars breaks ties by size then title, and respects the limit', () => {
  const stars = [
    { key: 'a', title: 'Beta idea', searchText: 'beta idea', size: 1 },
    { key: 'b', title: 'Alpha idea', searchText: 'alpha idea', size: 1 },
    { key: 'c', title: 'Zed idea', searchText: 'zed idea', size: 2 },
  ]
  assert.deepEqual(searchStars(stars, 'idea').map((star) => star.key), ['c', 'b', 'a'])
  assert.equal(searchStars(stars, 'idea', 2).length, 2)
  const crowd = many(20, (id) => ({ key: id, title: id, searchText: id, size: 1 }))
  assert.equal(searchStars(crowd, 'id').length, 8)
})

test('searchStars returns nothing for an empty query', () => {
  const stars = [{ key: 'a', title: 'A', searchText: 'a', size: 1 }]
  assert.deepEqual(searchStars(stars, ''), [])
  assert.deepEqual(searchStars(stars, '   '), [])
  assert.deepEqual(searchStars(stars, undefined), [])
})

test('neighbours lists linked keys once, in link order', () => {
  const links = [
    { from: 'a', to: 'b', kind: 'tag' },
    { from: 'c', to: 'a', kind: 'goal' },
    { from: 'b', to: 'c', kind: 'tag' },
    { from: 'a', to: 'b', kind: 'concept' },
  ]
  assert.deepEqual(neighbours(links, 'a'), ['b', 'c'])
  assert.deepEqual(neighbours(links, 'c'), ['a', 'b'])
  assert.deepEqual(neighbours(links, 'zzz'), [])
  assert.deepEqual(neighbours(undefined, 'a'), [])
})

test('viewFor overview looks at the origin from above, from the +Z side', () => {
  const view = viewFor({ type: 'overview', radius: 50 })
  assert.deepEqual(view.target, [0, 0, 0])
  const [x, y, z] = view.position
  assert.equal(x, 0)
  assert.ok(y > 0 && z > 0)
  assert.ok(Math.abs(Math.hypot(x, y, z) - 95) < 0.01)
  assert.ok(Math.abs(Math.atan2(y, z) * 180 / Math.PI - 50) < 0.5)
  const small = viewFor({ type: 'overview', radius: 3 })
  assert.ok(Math.abs(Math.hypot(...small.position) - 38) < 0.01)
})

test('viewFor a cluster sits outside the ring, raised', () => {
  const center = [20, 1, 10]
  const view = viewFor({ type: 'cluster', center, radius: 6 })
  assert.deepEqual(view.target, center)
  assert.ok(Math.abs(dist(view.position, center) - 16.8) < 0.01)
  assert.ok(Math.hypot(view.position[0], view.position[2]) > Math.hypot(center[0], center[2]))
  assert.ok(view.position[1] > center[1])
  const origin = viewFor({ type: 'cluster', center: [0, 0, 0], radius: 5 })
  assert.ok(origin.position[2] > 0)
})

test('viewFor a star looks from 7 units out and slightly up', () => {
  const position = [-10, 0.5, 5]
  const view = viewFor({ type: 'star', position })
  assert.deepEqual(view.target, position)
  assert.ok(Math.abs(dist(view.position, position) - 7) < 0.01)
  assert.ok(Math.hypot(view.position[0], view.position[2]) > Math.hypot(position[0], position[2]))
  assert.ok(view.position[1] > position[1])
})

test('viewFor gives portrait screens more room', () => {
  const wide = viewFor({ type: 'overview', radius: 50 }, 1.6)
  const square = viewFor({ type: 'overview', radius: 50 }, 1)
  const tall = viewFor({ type: 'overview', radius: 50 }, 0.5)
  const taller = viewFor({ type: 'overview', radius: 50 }, 0.2)
  assert.deepEqual(wide, square)
  assert.ok(Math.abs(Math.hypot(...tall.position) - 95 * 1.8) < 0.05)
  assert.ok(Math.abs(Math.hypot(...taller.position) - 95 * 1.8) < 0.05)
  const mild = viewFor({ type: 'star', position: [0, 0, 10] }, 0.8)
  assert.ok(Math.abs(dist(mild.position, [0, 0, 10]) - 7 / 0.8) < 0.01)
})

test('dustField has the right lengths and stays within bounds', () => {
  const dust = dustField(500, 3, 40)
  assert.ok(dust.positions instanceof Float32Array)
  assert.ok(dust.sizes instanceof Float32Array)
  assert.ok(dust.tints instanceof Float32Array)
  assert.equal(dust.positions.length, 1500)
  assert.equal(dust.sizes.length, 500)
  assert.equal(dust.tints.length, 500)
  for (let i = 0; i < 500; i += 1) {
    const reach = Math.hypot(dust.positions[i * 3], dust.positions[i * 3 + 1], dust.positions[i * 3 + 2])
    assert.ok(reach <= 40 * 1.15, `point ${i} reaches ${reach}`)
    assert.ok(dust.sizes[i] >= 0.3 && dust.sizes[i] <= 1.6)
    assert.ok(dust.tints[i] >= 0 && dust.tints[i] <= 1)
    assert.ok(Math.abs(dust.positions[i * 3 + 1]) < 40 * 0.5)
  }
})

test('dustField is deterministic and the seed changes it', () => {
  assert.deepEqual(dustField(100, 7, 30), dustField(100, 7, 30))
  assert.notDeepEqual(dustField(100, 7, 30).positions, dustField(100, 8, 30).positions)
  assert.equal(dustField(0).positions.length, 0)
  assert.equal(dustField(10).positions.length, 30)
})

test('dustField is denser and redder towards the centre', () => {
  const dust = dustField(2000, 1, 40)
  let inner = 0
  let innerTint = 0
  let outerTint = 0
  let outer = 0
  for (let i = 0; i < 2000; i += 1) {
    const flat = Math.hypot(dust.positions[i * 3], dust.positions[i * 3 + 2])
    if (flat < 14) { inner += 1; innerTint += dust.tints[i] } else { outer += 1; outerTint += dust.tints[i] }
  }
  // The inner disc is far smaller than the rest, yet holds a big share.
  assert.ok(inner / (Math.PI * 14 * 14) > outer / (Math.PI * (46 * 46 - 14 * 14)))
  assert.ok(innerTint / inner > outerTint / outer)
})

test('each group is a solar system: stars sit on its rings, clear of its planet', () => {
  const galaxy = build({ notes: many(60, (id) => note(id)), tasks: many(150, (id) => task(id)), goals: [goal('g1')] })
  const byId = new Map(galaxy.clusters.map((cluster) => [cluster.id, cluster]))
  galaxy.clusters.forEach((cluster) => {
    assert.ok(cluster.planet >= 1.1 && cluster.planet <= 2.6)
    assert.ok(cluster.orbits.length >= 1 && cluster.orbits.length <= 6)
    assert.ok(cluster.orbits[0] > cluster.planet + 1)
    cluster.orbits.slice(1).forEach((radius, index) => assert.ok(radius - cluster.orbits[index] >= 1.1 - 1e-9))
  })
  galaxy.stars.forEach((star) => {
    const cluster = byId.get(star.cluster)
    const reach = dist(star.position, cluster.center)
    assert.ok(cluster.orbits.some((radius) => Math.abs(radius - reach) < 0.01), `${star.key} is on a ring`)
  })
  // Even a full group keeps its stars from stacking.
  const tasks = galaxy.stars.filter((star) => star.cluster === 'tasks')
  const stacked = tasks.filter((a, index) => tasks.slice(index + 1).some((b) => dist(a.position, b.position) < 0.5))
  assert.ok(stacked.length <= 3)
})

test('a ring point keeps its radius whatever the tilt', () => {
  ;[[0, 0], [0.2, -0.2], [-0.22, 0.1]].forEach((tilt) => {
    ;[0, 1, 4].forEach((angle) => assert.ok(Math.abs(Math.hypot(...orbitPoint(tilt, 3, angle)) - 3) < 1e-9))
  })
})

test('viewFor looks down more steeply on a tall screen', () => {
  const angle = (aspect) => {
    const [, y, z] = viewFor({ type: 'overview', radius: 50 }, aspect).position
    return Math.atan2(y, z) * 180 / Math.PI
  }
  assert.ok(Math.abs(angle(1.6) - 50) < 0.5)
  assert.ok(Math.abs(angle(0.5) - 70) < 0.5)
  assert.ok(Math.abs(angle(0.2) - 70) < 0.5)
})
