// What the galaxy knows about itself: the moons of a note, what is new since
// the last visit, what was opened lately, and the figures behind the core's
// dashboard. Pure, so it can be tested with plain Node.

const DAY = 86400000
const FIRST_VISIT_HOURS = 48
const MOONS = 6
const RECENT = 5

// A note's headings orbit its star.
export function headingsOf(content) {
  const found = []
  let fenced = false
  String(content ?? '').split('\n').forEach((line) => {
    if (line.trim().startsWith('```')) fenced = !fenced
    if (fenced) return
    const title = /^#{1,6}\s+(.+)$/.exec(line.trim())?.[1].replace(/\s+#+$/, '').trim()
    if (title && !found.includes(title)) found.push(title)
  })
  return found.slice(0, MOONS)
}

export function sinceOf(stored, now = new Date()) {
  const value = Number(stored)
  return Number.isFinite(value) && value > 0 ? value : now.getTime() - FIRST_VISIT_HOURS * 3600000
}

export function freshKeys(stars, since) {
  return new Set(stars.filter((star) => star.changedAt > since).map((star) => star.key))
}

export function pushRecent(keys, key) {
  return [key, ...(keys ?? []).filter((item) => item !== key)].slice(0, RECENT)
}

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

export function galaxyStats(galaxy, now = new Date()) {
  // Calendar days, not 24-hour blocks, so a clock change cannot shift a bar.
  const activity = Array.from({ length: 30 }, (_, index) => ({
    date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29 + index),
    count: 0,
  }))
  const slot = new Map(activity.map((day, index) => [day.date.getTime(), index]))
  let week = 0
  galaxy.stars.forEach((star) => {
    if (!star.changedAt) return
    if (star.changedAt > now.getTime() - 7 * DAY) week += 1
    const index = slot.get(startOfDay(new Date(star.changedAt)).getTime())
    if (index !== undefined) activity[index].count += 1
  })

  const degree = new Map()
  galaxy.links.forEach(({ from, to }) => {
    degree.set(from, (degree.get(from) ?? 0) + 1)
    degree.set(to, (degree.get(to) ?? 0) + 1)
  })
  const connected = galaxy.stars
    .filter((star) => degree.has(star.key))
    .map((star) => ({ key: star.key, title: star.title, color: star.color, links: degree.get(star.key) }))
    .sort((a, b) => b.links - a.links || a.title.localeCompare(b.title))
    .slice(0, 5)

  return { total: galaxy.stars.length, links: galaxy.links.length, week, activity, connected }
}

// The busiest day of the thirty, for the chart's spoken summary.
export function activityPeak(activity) {
  let total = 0
  let peak = null
  activity.forEach((day) => {
    total += day.count
    if (day.count > 0 && (!peak || day.count >= peak.count)) peak = day
  })
  return { total, peak }
}

// ---------- Motion in the sky ----------
// The shaders in galaxyArt.js repeat this arithmetic on the GPU; the copies
// here place the names of the chosen star's moons on the same spots.

function fraction(text) {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return (hash >>> 0) / 4294967296
}

// Each heading gets its own ring, further out and slower than the one before,
// tilted a little so the moons of one star never move as a flat disk.
export function moonOrbit(star, index) {
  const seed = fraction(`${star.key}#${index}`)
  return {
    radius: star.size * 0.9 + 0.7 + index * 0.42,
    speed: (0.42 / (1 + index * 0.35)) * (seed > 0.5 ? 1 : -1),
    phase: fraction(`${star.key}@${index}`) * Math.PI * 2,
    tilt: (seed - 0.5) * 1.1,
  }
}

export function moonPoint(center, orbit, time, out = [0, 0, 0]) {
  const angle = orbit.phase + time * orbit.speed
  const x = Math.cos(angle) * orbit.radius
  const z = Math.sin(angle) * orbit.radius
  out[0] = center[0] + x
  out[1] = center[1] + z * Math.sin(orbit.tilt)
  out[2] = center[2] + z * Math.cos(orbit.tilt)
  return out
}

// A few comets on wide, slow ellipses well outside the groups.
export function cometOrbits(count, radius) {
  return Array.from({ length: count }, (_, index) => {
    const seed = fraction(`comet${index}`)
    const reach = radius * (1.3 + index * 0.16)
    return {
      major: reach,
      minor: reach * (0.85 + seed * 0.12),
      tilt: (seed - 0.5) * 0.7,
      spin: index * 2.1 + seed,
      speed: 0.018 + seed * 0.014,
      phase: fraction(`tail${index}`) * Math.PI * 2,
    }
  })
}
