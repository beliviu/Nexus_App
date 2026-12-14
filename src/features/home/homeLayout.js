// Pure rules for the customisable Home screen: clock designs, where each item
// sits per device shape, magnetic snapping and the day-progress line.
export const clockIds = ['thin', 'hud', 'dual', 'stacked', 'glass']
export const reminderIds = ['card', 'pill', 'countdown']
export const widgetIds = ['none', 'plant', 'battery', 'countdown']
export const homeItems = ['clock', 'cards', 'widget']
export const layoutKeys = ['phone', 'phone-wide', 'tablet', 'tablet-tall', 'desktop']
export const minScale = 0.6
export const maxScale = 1.8

const dayMs = 24 * 60 * 60 * 1000
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const round3 = (value) => Math.round(value * 1000) / 1000
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

// Positions are saved per device shape, so a phone and a tablet can differ.
export function layoutKey(width, height) {
  const shortest = Math.min(width, height)
  const longest = Math.max(width, height)
  if (shortest < 560) return height >= width ? 'phone' : 'phone-wide'
  if (longest <= 1280) return width >= height ? 'tablet' : 'tablet-tall'
  return 'desktop'
}

function cleanItem(item) {
  if (!isObject(item)) return null
  if (typeof item.x !== 'number' || typeof item.y !== 'number') return null
  if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) return null
  const scale = typeof item.scale === 'number' && Number.isFinite(item.scale) ? item.scale : 1
  return {
    x: round3(clamp(item.x, 0, 1)),
    y: round3(clamp(item.y, 0, 1)),
    scale: round3(clamp(scale, minScale, maxScale)),
  }
}

// Anything saved, old or broken, comes out as a look the screen can use.
export function cleanLook(saved) {
  const source = isObject(saved) ? saved : {}
  const layouts = {}
  if (isObject(source.layouts)) {
    for (const key of layoutKeys) {
      const layout = source.layouts[key]
      if (!isObject(layout)) continue
      const items = {}
      for (const name of homeItems) {
        const item = cleanItem(layout[name])
        if (item) items[name] = item
      }
      if (Object.keys(items).length) layouts[key] = items
    }
  }
  return {
    clock: clockIds.includes(source.clock) ? source.clock : 'thin',
    reminder: reminderIds.includes(source.reminder) ? source.reminder : 'card',
    widget: widgetIds.includes(source.widget) ? source.widget : 'none',
    layouts,
  }
}

export function withClock(look, id) {
  const clean = cleanLook(look)
  return clockIds.includes(id) ? { ...clean, clock: id } : clean
}

export function withReminder(look, id) {
  const clean = cleanLook(look)
  return reminderIds.includes(id) ? { ...clean, reminder: id } : clean
}

export function withWidget(look, id) {
  const clean = cleanLook(look)
  return widgetIds.includes(id) ? { ...clean, widget: id } : clean
}

export function withItem(look, key, item, patch) {
  const clean = cleanLook(look)
  if (!layoutKeys.includes(key) || !homeItems.includes(item)) return clean
  const existing = clean.layouts[key]?.[item] ?? { x: 0.5, y: 0.5, scale: 1 }
  const layouts = { ...clean.layouts, [key]: { ...clean.layouts[key], [item]: { ...existing, ...patch } } }
  return cleanLook({ ...clean, layouts })
}

export function resetLayout(look, key) {
  const clean = cleanLook(look)
  const layouts = { ...clean.layouts }
  delete layouts[key]
  return { ...clean, layouts }
}

export function layoutFor(look, key) {
  return look?.layouts?.[key] ?? null
}

// The nearest guide within reach, as the move needed to land on it.
function nearest(options, threshold) {
  let best = null
  for (const option of options) {
    if (Math.abs(option.delta) > threshold) continue
    if (!best || Math.abs(option.delta) < Math.abs(best.delta)) best = option
  }
  return best
}

// Keeps a box inside a span; a box too big for it is centred instead.
function fit(start, size, span) {
  return size >= span ? (span - size) / 2 : clamp(start, 0, span - size)
}

export function snapBox(box, area, { threshold = 12, margin = 16 } = {}) {
  const xHit = nearest([
    { name: 'center-x', delta: area.width / 2 - (box.left + box.width / 2) },
    { name: 'left', delta: margin - box.left },
    { name: 'right', delta: area.width - margin - (box.left + box.width) },
  ], threshold)
  const yHit = nearest([
    { name: 'center-y', delta: area.height / 2 - (box.top + box.height / 2) },
    { name: 'top', delta: margin - box.top },
    { name: 'bottom', delta: area.height - margin - (box.top + box.height) },
  ], threshold)
  return {
    left: fit(box.left + (xHit?.delta ?? 0), box.width, area.width),
    top: fit(box.top + (yHit?.delta ?? 0), box.height, area.height),
    guides: [xHit?.name, yHit?.name].filter(Boolean),
  }
}

export function toFraction(box, area) {
  return {
    x: round3(clamp((box.left + box.width / 2) / area.width, 0, 1)),
    y: round3(clamp((box.top + box.height / 2) / area.height, 0, 1)),
  }
}

export function fromFraction(point, size, area, margin = 8) {
  const place = (centre, extent, span) => {
    const low = margin
    const high = span - extent - margin
    return high < low ? (span - extent) / 2 : clamp(centre * span - extent / 2, low, high)
  }
  return {
    left: place(point.x, size.width, area.width),
    top: place(point.y, size.height, area.height),
  }
}

// A local-time Date for 'HH:MM' on the day `offset` days from `base`.
function clockOn(base, time, offset = 0) {
  const [hours, minutes] = String(time).split(':').map(Number)
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, hours || 0, minutes || 0)
}

function wakingWindow(base, day, offset) {
  const start = clockOn(base, day.wake, offset)
  let end = clockOn(base, day.sleep, offset)
  // A sleep time at or before the wake time means the next night.
  if (end <= start) end = clockOn(base, day.sleep, offset + 1)
  return { start, end }
}

// The waking window that is running at `now`, or today's if none is.
export function wakingWindowAt(now, day) {
  const today = wakingWindow(now, day, 0)
  // Just after midnight the previous day's window may still be running.
  if (now < today.start) {
    const yesterday = wakingWindow(now, day, -1)
    if (now <= yesterday.end) return yesterday
  }
  return today
}

export function dayProgress(now, day, blocks = []) {
  const { start, end } = wakingWindowAt(now, day)
  const length = end - start
  const percent = clamp(Math.round(((now - start) / length) * 100), 0, 100)
  const marks = blocks
    .map((block) => new Date(block.starts_at).getTime())
    .filter((time) => time >= start.getTime() && time <= end.getTime())
    .map((time) => round3((time - start.getTime()) / length))
    .sort((a, b) => a - b)
  return { percent, marks }
}

// ISO-8601: weeks start on Monday and week 1 holds the year's first Thursday.
export function isoWeek(date) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  day.setUTCDate(day.getUTCDate() + 3 - ((day.getUTCDay() + 6) % 7)) // that week's Thursday
  const firstThursday = new Date(Date.UTC(day.getUTCFullYear(), 0, 4))
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7))
  return 1 + Math.round((day - firstThursday) / (7 * dayMs))
}
