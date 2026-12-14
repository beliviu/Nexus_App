// Run with: node --test src/features/home/widgets.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countdownTarget, dayBattery, formatSpan, plantStage } from './widgets.js'

const at = (hour, minute = 0, day = 14, month = 11) => new Date(2026, month, day, hour, minute)
const block = (from, to, extra = {}) => ({ starts_at: from.toISOString(), ends_at: to.toISOString(), ...extra })
const day = { wake: '06:00', sleep: '22:00' }

test('plantStage is a seed with no plan', () => {
  assert.deepEqual(plantStage({ done: 0, total: 0 }), { stage: 0, label: 'Seed' })
  assert.deepEqual(plantStage({ done: 3, total: 0 }), { stage: 0, label: 'Seed' })
})

test('plantStage sprouts as soon as there is a plan', () => {
  assert.deepEqual(plantStage({ done: 0, total: 4 }), { stage: 1, label: 'Sprout' })
  assert.deepEqual(plantStage({ done: 0, total: 1 }), { stage: 1, label: 'Sprout' })
})

test('plantStage grows with the share done and blooms when all is done', () => {
  assert.deepEqual(plantStage({ done: 2, total: 5 }), { stage: 2, label: 'Seedling' })
  assert.deepEqual(plantStage({ done: 3, total: 5 }), { stage: 3, label: 'Young plant' })
  assert.deepEqual(plantStage({ done: 4, total: 5 }), { stage: 4, label: 'Budding' })
  assert.deepEqual(plantStage({ done: 5, total: 5 }), { stage: 5, label: 'In bloom' })
  assert.equal(plantStage({ done: 1, total: 1 }).stage, 5)
})

test('plantStage clamps odd input', () => {
  assert.equal(plantStage({ done: 9, total: 3 }).stage, 5)
  assert.equal(plantStage({ done: -2, total: 3 }).stage, 1)
})

test('dayBattery counts what is left of the waking day', () => {
  const battery = dayBattery(at(14), day)
  assert.deepEqual(battery, { minutesLeft: 480, plannedLeft: 0, freeLeft: 480, percent: 50 })
})

test('dayBattery is full before wake and empty after sleep', () => {
  assert.deepEqual(dayBattery(at(4), day), { minutesLeft: 960, plannedLeft: 0, freeLeft: 960, percent: 100 })
  assert.deepEqual(dayBattery(at(22), day), { minutesLeft: 0, plannedLeft: 0, freeLeft: 0, percent: 0 })
  assert.deepEqual(dayBattery(at(23, 30), day), { minutesLeft: 0, plannedLeft: 0, freeLeft: 0, percent: 0 })
})

test('dayBattery rounds down to whole minutes', () => {
  const now = new Date(2026, 11, 14, 21, 58, 30)
  assert.equal(dayBattery(now, day).minutesLeft, 1)
})

test('dayBattery handles a sleep time past midnight', () => {
  const late = { wake: '06:00', sleep: '01:00' } // 19 hours
  assert.equal(dayBattery(at(23), late).minutesLeft, 120)
  // Just after midnight yesterday's window is still running.
  const after = dayBattery(at(0, 30, 15), late)
  assert.equal(after.minutesLeft, 30)
  assert.equal(after.percent, Math.round((30 / (19 * 60)) * 100))
  assert.equal(dayBattery(at(1, 0, 15), late).minutesLeft, 0)
  // After that window ends, the next day's window is the one ahead.
  assert.equal(dayBattery(at(3, 0, 15), late).minutesLeft, 19 * 60)
})

test('dayBattery counts planned time still ahead, only the part in the window', () => {
  const blocks = [
    block(at(15), at(16)), // 60 ahead
    block(at(21), at(23)), // only 60 inside the window
  ]
  const battery = dayBattery(at(14), day, blocks)
  assert.equal(battery.plannedLeft, 120)
  assert.equal(battery.freeLeft, 360)
})

test('dayBattery counts only the future part of a block already running', () => {
  const battery = dayBattery(at(14), day, [block(at(13), at(15))])
  assert.equal(battery.plannedLeft, 60)
})

test('dayBattery ignores blocks in the past and blocks that are done', () => {
  const blocks = [
    block(at(8), at(9)),
    block(at(15), at(16), { done_at: at(15, 40).toISOString() }),
  ]
  assert.equal(dayBattery(at(14), day, blocks).plannedLeft, 0)
})

test('dayBattery does not count overlapping blocks twice', () => {
  const blocks = [
    block(at(15), at(17)),
    block(at(16), at(18)),
    block(at(15, 30), at(16, 30)),
    block(at(20), at(21)),
  ]
  assert.equal(dayBattery(at(14), day, blocks).plannedLeft, 240)
})

test('dayBattery counts blocks from the start of the window when before wake', () => {
  const blocks = [block(at(5), at(7))]
  const battery = dayBattery(at(4), day, blocks)
  assert.equal(battery.plannedLeft, 60)
  assert.equal(battery.freeLeft, 900)
})

test('dayBattery never has negative free time and skips broken blocks', () => {
  const blocks = [block(at(6), at(23)), { starts_at: 'junk', ends_at: 'junk' }, { starts_at: at(9).toISOString() }]
  const battery = dayBattery(at(20), day, blocks)
  assert.equal(battery.plannedLeft, 120)
  assert.equal(battery.freeLeft, 0)
  assert.equal(dayBattery(at(23), day, blocks).freeLeft, 0)
})

test('countdownTarget picks the earliest open task and counts calendar days', () => {
  const tasks = [
    { id: 'b', title: 'Later', due_at: at(9, 0, 18).toISOString() },
    { id: 'a', title: 'Exam', due_at: at(8, 0, 16).toISOString() },
  ]
  const target = countdownTarget(tasks, at(10))
  assert.equal(target.id, 'a')
  assert.equal(target.title, 'Exam')
  assert.equal(target.days, 2)
  assert.ok(target.due instanceof Date)
  assert.equal(target.due.getTime(), at(8, 0, 16).getTime())
})

test('countdownTarget counts calendar dates, not 24-hour periods', () => {
  const tasks = [{ id: 'a', title: 'Tomorrow early', due_at: at(0, 5, 15).toISOString() }]
  assert.equal(countdownTarget(tasks, at(23, 50)).days, 1)
  assert.equal(countdownTarget([{ id: 'x', title: 'x', due_at: at(23, 59).toISOString() }], at(0, 1)).days, 0)
})

test('countdownTarget works across a month end', () => {
  const tasks = [{ id: 'a', title: 'Report', due_at: new Date(2027, 0, 2, 12).toISOString() }]
  assert.equal(countdownTarget(tasks, at(9, 0, 30)).days, 3)
  const feb = [{ id: 'a', title: 'x', due_at: new Date(2026, 2, 1, 12).toISOString() }]
  assert.equal(countdownTarget(feb, new Date(2026, 1, 27, 9)).days, 2)
})

test('countdownTarget counts an overdue task from earlier today as today', () => {
  const tasks = [{ id: 'a', title: 'Missed', due_at: at(7).toISOString() }]
  const target = countdownTarget(tasks, at(15))
  assert.equal(target.id, 'a')
  assert.equal(target.days, 0)
})

test('countdownTarget ignores yesterday, completed tasks and tasks with no date', () => {
  const tasks = [
    { id: 'old', title: 'Old', due_at: at(20, 0, 13).toISOString() },
    { id: 'done', title: 'Done', due_at: at(18).toISOString(), completed: true },
    { id: 'none', title: 'No date' },
    { id: 'junk', title: 'Junk', due_at: 'garbage' },
    { id: 'ok', title: 'Fine', due_at: at(9, 0, 20).toISOString() },
  ]
  assert.equal(countdownTarget(tasks, at(10)).id, 'ok')
})

test('countdownTarget is null when nothing is due', () => {
  assert.equal(countdownTarget([], at(10)), null)
  assert.equal(countdownTarget([{ id: 'a', title: 'x', due_at: at(9, 0, 10).toISOString() }], at(10)), null)
  assert.equal(countdownTarget([{ id: 'a', title: 'x', due_at: at(18), completed: true }], at(10)), null)
})

test('formatSpan writes minutes as hours and minutes', () => {
  assert.equal(formatSpan(0), '0m')
  assert.equal(formatSpan(45), '45m')
  assert.equal(formatSpan(60), '1h')
  assert.equal(formatSpan(65), '1h 5m')
  assert.equal(formatSpan(380), '6h 20m')
  assert.equal(formatSpan(120), '2h')
})

test('formatSpan copes with odd numbers', () => {
  assert.equal(formatSpan(-5), '0m')
  assert.equal(formatSpan(59.6), '1h')
  assert.equal(formatSpan(NaN), '0m')
})
