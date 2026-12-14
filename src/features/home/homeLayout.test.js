// Run with: node --test src/features/home/homeLayout.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cleanLook,
  clockIds,
  dayProgress,
  fromFraction,
  homeItems,
  isoWeek,
  layoutFor,
  layoutKey,
  layoutKeys,
  maxScale,
  minScale,
  resetLayout,
  snapBox,
  toFraction,
  reminderIds,
  wakingWindowAt,
  widgetIds,
  withClock,
  withItem,
  withReminder,
  withWidget,
} from './homeLayout.js'

const at = (hour, minute = 0, day = 14) => new Date(2026, 11, day, hour, minute)

test('constants list the clocks, items, layouts and scale limits', () => {
  assert.deepEqual(clockIds, ['thin', 'hud', 'dual', 'stacked', 'glass'])
  assert.deepEqual(homeItems, ['clock', 'cards', 'widget'])
  assert.deepEqual(reminderIds, ['card', 'pill', 'countdown'])
  assert.deepEqual(widgetIds, ['none', 'plant', 'battery', 'countdown'])
  assert.deepEqual(layoutKeys, ['phone', 'phone-wide', 'tablet', 'tablet-tall', 'desktop'])
  assert.equal(minScale, 0.6)
  assert.equal(maxScale, 1.8)
})

test('layoutKey tells the device shape from the window size', () => {
  assert.equal(layoutKey(390, 844), 'phone')
  assert.equal(layoutKey(844, 390), 'phone-wide')
  assert.equal(layoutKey(500, 500), 'phone')
  assert.equal(layoutKey(559, 2000), 'phone')
  assert.equal(layoutKey(1280, 800), 'tablet')
  assert.equal(layoutKey(800, 1280), 'tablet-tall')
  assert.equal(layoutKey(560, 700), 'tablet-tall')
  assert.equal(layoutKey(1000, 1000), 'tablet')
  assert.equal(layoutKey(1281, 800), 'desktop')
  assert.equal(layoutKey(1920, 1080), 'desktop')
  assert.equal(layoutKey(800, 1500), 'desktop')
})

test('cleanLook gives a valid look from anything', () => {
  const empty = { clock: 'thin', reminder: 'card', widget: 'none', layouts: {} }
  for (const junk of [null, undefined, 5, 'x', [], true, () => {}]) assert.deepEqual(cleanLook(junk), empty)
  assert.deepEqual(cleanLook({ clock: 3, layouts: 'nope' }), empty)
  assert.deepEqual(cleanLook({ clock: 'neon', layouts: null }), empty)
  assert.equal(cleanLook({ clock: 'glass' }).clock, 'glass')
})

test('cleanLook validates reminder and widget and defaults old looks', () => {
  assert.deepEqual(cleanLook({ clock: 'hud', layouts: {} }), { clock: 'hud', reminder: 'card', widget: 'none', layouts: {} })
  assert.equal(cleanLook({ reminder: 'pill', widget: 'plant' }).reminder, 'pill')
  assert.equal(cleanLook({ reminder: 'pill', widget: 'plant' }).widget, 'plant')
  assert.equal(cleanLook({ reminder: 'banner', widget: 'orb' }).reminder, 'card')
  assert.equal(cleanLook({ reminder: 7, widget: null }).widget, 'none')
})

test('cleanLook keeps a widget position', () => {
  const look = cleanLook({ layouts: { phone: { widget: { x: 2, y: 0.25, scale: 1.2 } } } })
  assert.deepEqual(look.layouts.phone.widget, { x: 1, y: 0.25, scale: 1.2 })
})

test('cleanLook drops unknown layouts and items and fixes numbers', () => {
  const look = cleanLook({
    clock: 'hud',
    layouts: {
      phone: {
        clock: { x: 1.4, y: -2, scale: 5 },
        cards: { x: 0.12345, y: 0.6789, scale: 'big' },
        weather: { x: 0.5, y: 0.5, scale: 1 },
      },
      watch: { clock: { x: 0.5, y: 0.5, scale: 1 } },
      tablet: { clock: { x: 'a', y: 0.5 }, cards: { x: 0.5 } },
      desktop: 'nope',
      'phone-wide': { clock: { x: 0.5, y: 0.5, scale: 0.1 } },
    },
  })
  assert.deepEqual(look, {
    clock: 'hud',
    reminder: 'card',
    widget: 'none',
    layouts: {
      phone: {
        clock: { x: 1, y: 0, scale: maxScale },
        cards: { x: 0.123, y: 0.679, scale: 1 },
      },
      'phone-wide': { clock: { x: 0.5, y: 0.5, scale: minScale } },
    },
  })
})

test('cleanLook rejects non-finite numbers and rounds scale', () => {
  const look = cleanLook({
    layouts: {
      phone: {
        clock: { x: Infinity, y: 0.5, scale: 1 },
        cards: { x: 0.5, y: 0.5, scale: 1.23456 },
      },
      tablet: { clock: { x: NaN, y: 0.5, scale: 1 } },
    },
  })
  assert.deepEqual(look.layouts, { phone: { cards: { x: 0.5, y: 0.5, scale: 1.235 } } })
})

test('cleanLook does not change what it was given', () => {
  const saved = { clock: 'glass', layouts: { phone: { clock: { x: 2, y: 0.12345, scale: 9 } }, ghost: {} } }
  const copy = JSON.parse(JSON.stringify(saved))
  const look = cleanLook(saved)
  assert.deepEqual(saved, copy)
  assert.notEqual(look.layouts.phone, saved.layouts.phone)
})

test('withClock picks a design and ignores an unknown one', () => {
  const look = cleanLook({ clock: 'thin', layouts: { phone: { clock: { x: 0.5, y: 0.2, scale: 1 } } } })
  const next = withClock(look, 'dual')
  assert.equal(next.clock, 'dual')
  assert.equal(look.clock, 'thin')
  assert.deepEqual(next.layouts, look.layouts)
  assert.equal(withClock(look, 'nope').clock, 'thin')
})

test('withReminder and withWidget pick an option and ignore an unknown one', () => {
  const look = cleanLook({ clock: 'hud', layouts: { phone: { clock: { x: 0.5, y: 0.2, scale: 1 } } } })
  const pill = withReminder(look, 'pill')
  assert.equal(pill.reminder, 'pill')
  assert.equal(pill.clock, 'hud')
  assert.deepEqual(pill.layouts, look.layouts)
  assert.equal(look.reminder, 'card')
  assert.deepEqual(withReminder(look, 'nope'), look)
  const plant = withWidget(look, 'plant')
  assert.equal(plant.widget, 'plant')
  assert.equal(plant.reminder, 'card')
  assert.deepEqual(withWidget(look, 'orb'), look)
  assert.deepEqual(withWidget({ clock: 'x' }, 'battery').clock, 'thin')
})

test('wakingWindowAt gives the window that is running or next', () => {
  const day = { wake: '06:00', sleep: '01:00' }
  assert.deepEqual(wakingWindowAt(at(12), day), { start: at(6), end: at(1, 0, 15) })
  assert.deepEqual(wakingWindowAt(at(0, 30), day), { start: at(6, 0, 13), end: at(1, 0, 14) })
  assert.deepEqual(wakingWindowAt(at(3), day), { start: at(6), end: at(1, 0, 15) })
})

test('withItem moves or resizes one item on one layout', () => {
  const look = cleanLook(null)
  const placed = withItem(look, 'phone', 'clock', { x: 0.3, y: 0.2 })
  assert.deepEqual(placed.layouts.phone.clock, { x: 0.3, y: 0.2, scale: 1 })
  assert.deepEqual(look, { clock: 'thin', reminder: 'card', widget: 'none', layouts: {} })

  const resized = withItem(placed, 'phone', 'clock', { scale: 1.5 })
  assert.deepEqual(resized.layouts.phone.clock, { x: 0.3, y: 0.2, scale: 1.5 })

  const other = withItem(resized, 'tablet', 'cards', { y: 0.9 })
  assert.deepEqual(other.layouts.tablet.cards, { x: 0.5, y: 0.9, scale: 1 })
  assert.deepEqual(other.layouts.phone, resized.layouts.phone)
})

test('withItem cleans the result and ignores unknown keys or items', () => {
  const look = cleanLook({ layouts: { phone: { clock: { x: 0.5, y: 0.5, scale: 1 } } } })
  assert.deepEqual(withItem(look, 'phone', 'clock', { scale: 99 }).layouts.phone.clock.scale, maxScale)
  assert.deepEqual(withItem(look, 'watch', 'clock', { x: 0.1 }), look)
  assert.deepEqual(withItem(look, 'phone', 'weather', { x: 0.1 }), look)
  assert.deepEqual(withItem(look, 'phone', 'widget', { x: 0.2 }).layouts.phone.widget, { x: 0.2, y: 0.5, scale: 1 })
})

test('resetLayout forgets one layout only', () => {
  const look = cleanLook({
    layouts: {
      phone: { clock: { x: 0.1, y: 0.1, scale: 1 } },
      tablet: { cards: { x: 0.9, y: 0.9, scale: 1 } },
    },
  })
  const next = resetLayout(look, 'phone')
  assert.deepEqual(Object.keys(next.layouts), ['tablet'])
  assert.deepEqual(Object.keys(look.layouts), ['phone', 'tablet'])
  assert.deepEqual(resetLayout(look, 'desktop'), look)
})

test('layoutFor returns the saved layout or null', () => {
  const look = cleanLook({ layouts: { phone: { clock: { x: 0.1, y: 0.2, scale: 1 } } } })
  assert.deepEqual(layoutFor(look, 'phone'), { clock: { x: 0.1, y: 0.2, scale: 1 } })
  assert.equal(layoutFor(look, 'tablet'), null)
})

const area = { width: 400, height: 800 }

test('snapBox snaps to the centre line when close enough', () => {
  const snapped = snapBox({ left: 105, top: 300, width: 200, height: 100 }, area)
  assert.deepEqual(snapped, { left: 100, top: 300, guides: ['center-x'] })
  const both = snapBox({ left: 105, top: 355, width: 200, height: 100 }, area)
  assert.deepEqual(both, { left: 100, top: 350, guides: ['center-x', 'center-y'] })
})

test('snapBox snaps to the margins and the nearer guide wins', () => {
  assert.deepEqual(snapBox({ left: 10, top: 20, width: 100, height: 100 }, area), { left: 16, top: 16, guides: ['left', 'top'] })
  assert.deepEqual(snapBox({ left: 280, top: 685, width: 100, height: 100 }, area), { left: 284, top: 684, guides: ['right', 'bottom'] })
  // Right edge is 0 away, the centre line 2 and the left margin 4: the right edge wins.
  assert.deepEqual(snapBox({ left: 20, top: 300, width: 364, height: 100 }, area), { left: 20, top: 300, guides: ['right'] })
  assert.deepEqual(snapBox({ left: 22, top: 300, width: 364, height: 100 }, area), { left: 20, top: 300, guides: ['right'] })
})

test('snapBox does not snap beyond the threshold', () => {
  const free = snapBox({ left: 60, top: 100, width: 100, height: 100 }, area)
  assert.deepEqual(free, { left: 60, top: 100, guides: [] })
  const edge = snapBox({ left: 28, top: 28, width: 100, height: 100 }, area)
  assert.deepEqual(edge, { left: 16, top: 16, guides: ['left', 'top'] })
  const justOut = snapBox({ left: 29, top: 29, width: 100, height: 100 }, area)
  assert.deepEqual(justOut, { left: 29, top: 29, guides: [] })
})

test('snapBox obeys custom threshold and margin', () => {
  const snapped = snapBox({ left: 40, top: 300, width: 100, height: 100 }, area, { threshold: 4, margin: 40 })
  assert.deepEqual(snapped, { left: 40, top: 300, guides: ['left'] })
  assert.deepEqual(snapBox({ left: 46, top: 300, width: 100, height: 100 }, area, { threshold: 4, margin: 40 }).guides, [])
})

test('snapBox keeps the box inside the area', () => {
  assert.deepEqual(snapBox({ left: -50, top: -30, width: 100, height: 100 }, area, { threshold: 0 }), { left: 0, top: 0, guides: [] })
  assert.deepEqual(snapBox({ left: 380, top: 790, width: 100, height: 100 }, area, { threshold: 0 }), { left: 300, top: 700, guides: [] })
})

test('snapBox centres a box that is larger than the area', () => {
  const big = snapBox({ left: 0, top: 0, width: 500, height: 900 }, area, { threshold: 0 })
  assert.deepEqual(big, { left: -50, top: -50, guides: [] })
})

test('toFraction gives the centre as a fraction of the area', () => {
  assert.deepEqual(toFraction({ left: 100, top: 300, width: 200, height: 200 }, area), { x: 0.5, y: 0.5 })
  assert.deepEqual(toFraction({ left: 0, top: 0, width: 100, height: 100 }, { width: 300, height: 300 }), { x: 0.167, y: 0.167 })
  assert.deepEqual(toFraction({ left: -500, top: 5000, width: 10, height: 10 }, area), { x: 0, y: 1 })
})

test('fromFraction places an element by its centre inside the margin', () => {
  const size = { width: 100, height: 50 }
  assert.deepEqual(fromFraction({ x: 0.5, y: 0.5 }, size, area), { left: 150, top: 375 })
  assert.deepEqual(fromFraction({ x: 0, y: 0 }, size, area), { left: 8, top: 8 })
  assert.deepEqual(fromFraction({ x: 1, y: 1 }, size, area), { left: 292, top: 742 })
  assert.deepEqual(fromFraction({ x: 0, y: 0 }, size, area, 20), { left: 20, top: 20 })
})

test('fromFraction centres an element that does not fit', () => {
  assert.deepEqual(fromFraction({ x: 0.1, y: 0.9 }, { width: 400, height: 900 }, area), { left: 0, top: -50 })
  assert.deepEqual(fromFraction({ x: 0, y: 0 }, { width: 395, height: 50 }, area), { left: 2.5, top: 8 })
})

test('toFraction and fromFraction round-trip', () => {
  const size = { width: 120, height: 80 }
  const place = fromFraction({ x: 0.3, y: 0.7 }, size, area)
  const back = toFraction({ ...place, ...size }, area)
  assert.deepEqual(back, { x: 0.3, y: 0.7 })
})

test('dayProgress follows the waking window', () => {
  const day = { wake: '06:00', sleep: '22:00' }
  assert.equal(dayProgress(at(6), day).percent, 0)
  assert.equal(dayProgress(at(14), day).percent, 50)
  assert.equal(dayProgress(at(22), day).percent, 100)
  assert.equal(dayProgress(at(10), day).percent, 25)
})

test('dayProgress is 0 before wake and 100 after sleep', () => {
  const day = { wake: '06:00', sleep: '22:00' }
  assert.equal(dayProgress(at(4), day).percent, 0)
  assert.equal(dayProgress(at(23, 30), day).percent, 100)
})

test('dayProgress handles a sleep time past midnight', () => {
  const day = { wake: '06:00', sleep: '01:00' } // 19 hours
  assert.equal(dayProgress(at(23), day).percent, Math.round((17 / 19) * 100))
  // Just after midnight still belongs to yesterday's window.
  assert.equal(dayProgress(at(0, 30), day).percent, Math.round((18.5 / 19) * 100))
  assert.equal(dayProgress(at(1), day).percent, 100)
  assert.equal(dayProgress(at(3), day).percent, 0)
})

test('dayProgress treats equal wake and sleep as a full day', () => {
  const day = { wake: '06:00', sleep: '06:00' }
  assert.equal(dayProgress(at(18), day).percent, 50)
})

test('dayProgress marks the blocks inside the window, sorted', () => {
  const day = { wake: '06:00', sleep: '22:00' }
  const blocks = [
    { starts_at: at(18).toISOString(), kind: 'fixed' },
    { starts_at: at(5).toISOString() },
    { starts_at: at(10).toISOString(), done_at: at(11).toISOString() },
    { starts_at: at(23).toISOString() },
    { starts_at: at(22).toISOString() },
    { starts_at: 'garbage' },
  ]
  const { marks } = dayProgress(at(12), day, blocks)
  assert.deepEqual(marks, [0.25, 0.75, 1])
  assert.deepEqual(dayProgress(at(12), day).marks, [])
})

test('dayProgress marks use the past-midnight window', () => {
  const day = { wake: '06:00', sleep: '01:00' }
  const blocks = [{ starts_at: at(0, 30, 15).toISOString() }, { starts_at: at(7).toISOString() }]
  const { marks } = dayProgress(at(12), day, blocks)
  assert.deepEqual(marks, [0.053, 0.974])
  // At 00:30 the window is yesterday's, so the same instants shift.
  const late = dayProgress(at(0, 30, 15), day, [{ starts_at: at(7, 0, 14).toISOString() }, { starts_at: at(0, 30, 15).toISOString() }])
  assert.deepEqual(late.marks, [0.053, 0.974])
})

test('isoWeek follows the ISO-8601 calendar', () => {
  assert.equal(isoWeek(new Date(2026, 11, 14)), 51)
  assert.equal(isoWeek(new Date(2026, 0, 1)), 1)
  assert.equal(isoWeek(new Date(2026, 11, 31)), 53)
  assert.equal(isoWeek(new Date(2027, 0, 1)), 53)
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1)
  assert.equal(isoWeek(new Date(2025, 11, 29)), 1)
  assert.equal(isoWeek(new Date(2024, 11, 30)), 1)
  assert.equal(isoWeek(new Date(2026, 5, 15, 23, 59)), 25)
})
