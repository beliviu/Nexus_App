// Run with: node --test src/features/today/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guideNow, planFullDay, replanDay } from './dayGuide.js'

const at = (hour, minute = 0, day = 14) => new Date(2026, 11, day, hour, minute)
const iso = (hour, minute = 0, day = 14) => at(hour, minute, day).toISOString()
const clock = (value) => {
  const date = new Date(value)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
const span = (block) => `${clock(block.starts_at)}-${clock(block.ends_at)} ${block.title}`
const task = (id, extra = {}) => ({ id, title: id, due_at: null, priority: 'medium', completed: false, ...extra })
const block = (id, start, end, extra = {}) => ({ id, title: id, starts_at: start, ends_at: end, kind: 'focus', done_at: null, ...extra })

test('a day is filled around fixed events, with meals and breathing room', () => {
  const { blocks, unplaced } = planFullDay({
    now: at(6, 0),
    schedules: [block('class', iso(7), iso(11, 30), { kind: 'fixed' })],
    tasks: [task('math', { priority: 'high', estimated_minutes: 120 }), task('game')],
  })
  assert.deepEqual(blocks.map(span), [
    '12:00-12:45 Lunch',
    '12:45-14:45 math',
    '15:00-16:00 game',
    '18:30-19:15 Dinner',
  ])
  assert.deepEqual(blocks.map((item) => item.kind), ['rest', 'focus', 'focus', 'rest'])
  assert.equal(blocks[1].task_id, 'math')
  assert.equal(unplaced.length, 0)
})

test('focus time stops at the daily limit so the day is not packed', () => {
  const tasks = ['a', 'b', 'c'].map((id) => task(id, { estimated_minutes: 120 }))
  const { blocks, unplaced } = planFullDay({ now: at(6, 0), schedules: [], tasks, day: { wake: '06:00', sleep: '22:00', focusHours: 4 } })
  assert.deepEqual(blocks.filter((item) => item.kind === 'focus').map((item) => item.task_id), ['a', 'b'])
  assert.deepEqual(unplaced.map((item) => item.id), ['c'])
})

test('planning later in the day starts from now and keeps what is already planned', () => {
  const { blocks } = planFullDay({
    now: at(13, 7),
    schedules: [block('done-already', iso(14), iso(15), { task_id: 'math' })],
    tasks: [task('math'), task('game')],
  })
  // Lunch has passed, math already has a block.
  assert.deepEqual(blocks.map(span), ['15:15-16:15 game', '18:30-19:15 Dinner'])
})

test('a chosen length wins over the saved estimate', () => {
  const { blocks } = planFullDay({ now: at(13, 0), schedules: [], tasks: [task('a', { estimated_minutes: 120 })], durations: { a: 30 } })
  assert.equal(span(blocks[0]), '13:00-13:30 a')
})

test('guideNow says what to do now, what is next, and what was missed', () => {
  const schedules = [
    block('missed', iso(8), iso(9)),
    block('finished', iso(9), iso(10), { done_at: iso(10) }),
    block('class', iso(10), iso(12), { kind: 'fixed' }),
    block('lunch', iso(12), iso(12, 45), { kind: 'rest' }),
    block('tomorrow', iso(8, 0, 15), iso(9, 0, 15)),
  ]
  const guide = guideNow(schedules, at(10, 30))
  assert.equal(guide.current.id, 'class')
  assert.equal(guide.minutesLeft, 90)
  assert.equal(guide.next.id, 'lunch')
  assert.deepEqual(guide.missed.map((item) => item.id), ['missed'])
  const free = guideNow(schedules, at(13, 0))
  assert.equal(free.current, null)
  assert.equal(free.next, null)
})

test('running late moves only what has to move', () => {
  const schedules = [
    block('math', iso(13), iso(14)),
    block('game', iso(14, 15), iso(15, 15)),
    block('dinner', iso(18, 30), iso(19, 15), { kind: 'rest' }),
    block('read', iso(20), iso(20, 30)),
  ]
  const { moves, dropped } = replanDay({ schedules, now: at(13, 0), delayMinutes: 30 })
  assert.deepEqual(moves.map((item) => `${item.id} ${clock(item.starts_at)}-${clock(item.ends_at)}`), [
    'math 13:30-14:30',
    'game 14:40-15:40',
  ])
  assert.deepEqual(dropped, [])
})

test('a missed block is given a new time after the current one and around fixed events', () => {
  const schedules = [
    block('missed', iso(8), iso(9)),
    block('current', iso(13), iso(14)),
    block('class', iso(14), iso(16), { kind: 'fixed' }),
  ]
  const { moves } = replanDay({ schedules, now: at(13, 30), delayMinutes: 0 })
  assert.deepEqual(moves.map((item) => `${item.id} ${clock(item.starts_at)}-${clock(item.ends_at)}`), ['missed 16:10-17:10'])
})

test('swapping does the next block first and puts this one after it', () => {
  const schedules = [block('math', iso(13), iso(14)), block('game', iso(14, 15), iso(15, 15))]
  const { moves } = replanDay({ schedules, now: at(13, 0), delayMinutes: 0, swapId: 'math' })
  assert.deepEqual(
    moves.map((item) => `${item.id} ${clock(item.starts_at)}-${clock(item.ends_at)}`),
    ['game 13:00-14:00', 'math 14:10-15:10'],
  )
})

test('what no longer fits before bedtime is reported, not squeezed in', () => {
  const schedules = [block('late', iso(21), iso(22))]
  const { moves, dropped } = replanDay({ schedules, now: at(21, 0), delayMinutes: 30 })
  assert.deepEqual(moves, [])
  assert.deepEqual(dropped, ['late'])
})
