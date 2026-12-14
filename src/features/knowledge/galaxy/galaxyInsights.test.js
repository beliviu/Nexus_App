import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildGalaxy } from './galaxyModel.js'
import { activityPeak, cometOrbits, freshKeys, galaxyStats, headingsOf, moonOrbit, moonPoint, pushRecent, sinceOf } from './galaxyInsights.js'

const now = new Date(2026, 11, 14, 12)
const daysAgo = (days) => new Date(2026, 11, 14 - days, 12).toISOString()

const galaxy = buildGalaxy({
  now,
  notes: [
    { id: 'a', title: 'Trip plan', content: '## Flights\ntext\n## Hotel\n[[Call mom]] [[Books]]', updated_at: daysAgo(0) },
    { id: 'b', title: 'Call mom', content: '', updated_at: daysAgo(3) },
    { id: 'c', title: 'Books', content: '', updated_at: daysAgo(40) },
  ],
  habits: [{ id: 'h', title: 'Read', created_at: daysAgo(20) }],
})

test('headings become moons: trimmed, unique, at most six', () => {
  assert.deepEqual(headingsOf('# One\n##  Two ##\nplain\n#tag\n### One'), ['One', 'Two'])
  assert.equal(headingsOf(Array.from({ length: 9 }, (_, i) => `## H${i}`).join('\n')).length, 6)
  assert.deepEqual(headingsOf(null), [])
})

test('headings inside a code block are not moons', () => {
  assert.deepEqual(headingsOf('```\n# comment\n```\n## Real'), ['Real'])
})

test('stars carry their moons and when they last changed', () => {
  const trip = galaxy.stars.find((star) => star.key === 'note:a')
  assert.deepEqual(trip.moons, ['Flights', 'Hotel'])
  assert.equal(trip.changedAt, Date.parse(daysAgo(0)))
  assert.equal(galaxy.stars.find((star) => star.key === 'habit:h').changedAt, Date.parse(daysAgo(20)))
})

test('new stars are those changed after the last visit', () => {
  assert.deepEqual([...freshKeys(galaxy.stars, Date.parse(daysAgo(1)))], ['note:a'])
})

test('a first visit counts the last 48 hours as new', () => {
  assert.equal(sinceOf(null, now), now.getTime() - 48 * 3600000)
  assert.equal(sinceOf('junk', now), now.getTime() - 48 * 3600000)
  assert.equal(sinceOf('12345', now), 12345)
})

test('the dashboard counts stars, links, the week and thirty days', () => {
  const stats = galaxyStats(galaxy, now)
  assert.equal(stats.total, 4)
  assert.equal(stats.links, 2)
  assert.equal(stats.week, 2)
  assert.equal(stats.activity.length, 30)
  assert.equal(stats.activity[29].count, 1)
  assert.equal(stats.activity[26].count, 1)
  assert.equal(stats.activity.reduce((sum, d) => sum + d.count, 0), 3)
  assert.equal(stats.connected[0].key, 'note:a')
  assert.equal(stats.connected[0].links, 2)
})

test('recently opened keeps the newest first without repeats', () => {
  assert.deepEqual(pushRecent(['b', 'a'], 'a'), ['a', 'b'])
  assert.equal(pushRecent(['1', '2', '3', '4', '5'], '6').length, 5)
})

test('the activity summary finds the total and the busiest day', () => {
  const stats = galaxyStats(galaxy, now)
  const { total, peak } = activityPeak(stats.activity)
  assert.equal(total, 3)
  assert.equal(peak.count, 1)
  assert.deepEqual(activityPeak([{ date: now, count: 0 }]), { total: 0, peak: null })
})

test('moons keep their own rings around their star', () => {
  const star = { key: 'note:a', size: 1 }
  const first = moonOrbit(star, 0)
  const second = moonOrbit(star, 1)
  assert.deepEqual(moonOrbit(star, 0), first)
  assert.ok(second.radius > first.radius)
  assert.ok(Math.abs(second.speed) < Math.abs(first.speed))
  // Every point of the orbit is exactly one radius from the star.
  ;[0, 1.3, 7].forEach((time) => {
    const [x, y, z] = moonPoint([10, 2, -4], first, time)
    assert.ok(Math.abs(Math.hypot(x - 10, y - 2, z + 4) - first.radius) < 1e-9)
  })
})

test('comets fly outside the groups', () => {
  const comets = cometOrbits(3, 40)
  assert.equal(comets.length, 3)
  comets.forEach((comet) => {
    assert.ok(comet.minor > 40 * 1.1 && comet.major > comet.minor)
    assert.ok(comet.speed > 0)
  })
})
