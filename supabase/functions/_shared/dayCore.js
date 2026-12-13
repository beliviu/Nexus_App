// Moving planned blocks around a day. Used by the app (dayGuide.js) and by the
// Telegram bot, so it has no imports and knows nothing about time zones: the
// caller says which blocks are today's and when the day ends.

export const minute = 60_000

// Kept free between planned work when the day is reshuffled.
const catchUpGap = 10

export const roundUp = (time, minutes) => Math.ceil(time / (minutes * minute)) * minutes * minute
export const startOf = (block) => new Date(block.starts_at).getTime()
export const endOf = (block) => new Date(block.ends_at).getTime()
export const times = (start, end) => ({ starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() })

// The time a block keeps others out of, with room around it unless it is a rest.
export function keepOut(block, gapMinutes) {
  const gap = block.kind === 'rest' ? 0 : gapMinutes * minute
  return [startOf(block) - gap, endOf(block) + gap]
}

// The earliest start at or after `from` that fits between every busy span.
export function freeSlot(busy, from, length) {
  let start = from
  for (;;) {
    const clash = busy.find(([busyFrom, busyTo]) => start < busyTo && start + length > busyFrom)
    if (!clash) return start
    start = roundUp(clash[1], 5)
  }
}

// Gives unfinished planned work new times, moving as little as possible.
// Fixed events and meals stay where they are. `swapId` sends that block to the
// back of the queue so the next one starts now.
export function replanBlocks({ blocks, time, dayEnd, delayMinutes = 0, swapId = null }) {
  const movable = blocks.filter((block) => block.kind === 'focus' && !block.done_at)
  const busy = blocks.filter((block) => !movable.includes(block)).map((block) => keepOut(block, catchUpGap))
  const running = (block) => startOf(block) <= time && endOf(block) > time
  const rank = (block) => (block.id === swapId ? 2 : running(block) ? 0 : 1)
  const queue = [...movable].sort((left, right) => rank(left) - rank(right) || startOf(left) - startOf(right))

  let cursor = roundUp(time + delayMinutes * minute, 5)
  const moves = []
  const dropped = []
  queue.forEach((block, index) => {
    let start = startOf(block)
    let end = endOf(block)
    // The block being worked on stays put unless it is delayed or swapped.
    const stays = index === 0 && running(block) && !delayMinutes && block.id !== swapId
    if (!stays) {
      const length = running(block) ? Math.max(end - time, 15 * minute) : end - start
      start = freeSlot(busy, index === 0 ? cursor : Math.max(cursor, start), length)
      end = start + length
      if (end > dayEnd) {
        dropped.push(block.id)
        return
      }
      if (start !== startOf(block) || end !== endOf(block)) moves.push({ id: block.id, ...times(start, end) })
    }
    busy.push([start, end])
    cursor = roundUp(end + catchUpGap * minute, 5)
  })
  return { moves, dropped }
}
