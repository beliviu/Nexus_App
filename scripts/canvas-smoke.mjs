// Browser check for the Free page sheet. Start the dev server first:
//   npx vite --port 5199 &   then   node scripts/canvas-smoke.mjs
// The harness page (canvas-harness.html) mounts the canvas alone, with an
// in-memory body exposed as window.__canvas.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const base = process.env.CANVAS_URL ?? 'http://localhost:5199/canvas-harness.html'
const sizes = { tablet: { width: 1024, height: 768 }, phone: { width: 390, height: 844 } }
// CANVAS_SIZE=phone repeats the checks that do not need the room of a tablet.
const sizeName = process.env.CANVAS_SIZE ?? 'tablet'
const phone = sizeName === 'phone'
const failures = []
const check = async (name, run, { tabletOnly = false } = {}) => {
  if (tabletOnly && phone) { console.log('skip', name); return }
  try { await run(); console.log('ok  ', name) } catch (error) { failures.push(name); console.log('FAIL', name, '-', error.message.split('\n')[0]) }
}

const browser = await chromium.launch()
const actionTimeout = 5000

async function open(query = '', size = sizes[sizeName], theme = 'light') {
  const context = await browser.newContext({ viewport: size, hasTouch: true, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.setDefaultTimeout(actionTimeout)
  const errors = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(`${base}${query}`)
  await page.evaluate((value) => { document.documentElement.dataset.theme = value }, theme)
  await page.waitForSelector('.canvas-sheet', { timeout: 8000 })
  return { page, errors, context }
}

// ---- Task 6: the sheet --------------------------------------------------
await check('the sheet, its toolbar and a read-only block render', async () => {
  const { page, errors, context } = await open('?seed=basic')
  await page.waitForSelector('.canvas-block')
  assert.match(await page.locator('.canvas-block').first().innerText(), /Hello sheet/)
  await page.getByRole('button', { name: 'Paper' }).waitFor()
  await page.getByRole('button', { name: 'Fit all blocks' }).waitFor()
  assert.deepEqual(errors, [], errors.join(' | ').slice(0, 600))
  await context.close()
})

await check('each paper style is applied and saved in the body', async () => {
  const { page, errors, context } = await open('?seed=basic')
  for (const [label, key] of [['HVS', 'hvs'], ['Lined', 'lined'], ['Transparent', 'transparent'], ['Theme', 'theme']]) {
    await page.getByRole('button', { name: 'Paper' }).click()
    await page.getByRole('radio', { name: label }).click()
    assert.equal(await page.locator('.canvas-sheet').getAttribute('data-paper'), key)
    assert.equal(await page.evaluate(() => window.__canvas.getBody().paper), key)
  }
  assert.deepEqual(errors, [], errors.join(' | ').slice(0, 600))
  await context.close()
})

await check('Fit copes with blocks 100,000 px away in both directions', async () => {
  const { page, errors, context } = await open('?seed=far')
  await page.getByRole('button', { name: 'Fit all blocks' }).click()
  await page.waitForTimeout(500)
  const view = await page.evaluate(() => window.__canvas.getViewport())
  assert.ok([view.x, view.y, view.zoom].every(Number.isFinite), JSON.stringify(view))
  assert.deepEqual(errors, [], errors.join(' | ').slice(0, 600))
  await context.close()
})

await check('panning alone does not report a change', async () => {
  const { page, context } = await open('?seed=basic')
  const before = await page.evaluate(() => window.__canvas.changes())
  const box = await page.locator('.canvas-sheet').boundingBox()
  await page.mouse.move(box.x + 600, box.y + 400)
  await page.mouse.down()
  await page.mouse.move(box.x + 700, box.y + 450, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => window.__canvas.changes()), before)
  await context.close()
})

// ---- Task 7: adding, editing, moving, resizing ---------------------------
const bodyOf = (page) => page.evaluate(() => window.__canvas.getBody())
const textOf = (block) => JSON.stringify(block.doc)
async function sheetBox(page) { return page.locator('.canvas-sheet').boundingBox() }

await check('double tap on empty paper makes a text block there; typing is stored; others stay read-only', async () => {
  const { page, errors, context } = await open('?seed=basic')
  const box = await sheetBox(page)
  await page.mouse.dblclick(box.x + 700, box.y + 500)
  await page.waitForSelector('.canvas-block.is-editing')
  await page.keyboard.type('hello')
  await page.mouse.click(box.x + 800, box.y + 650)
  await page.waitForTimeout(500)
  const body = await bodyOf(page)
  assert.equal(body.blocks.length, 3)
  const made = body.blocks.find((block) => textOf(block).includes('hello'))
  assert.ok(made, 'typed text is in the body')
  assert.ok(Math.abs(made.x - 700) < 80 && Math.abs(made.y - 500) < 120, `placed at ${made.x},${made.y}`)
  assert.equal(await page.locator('.ProseMirror[contenteditable="true"]').count(), 0)
  assert.deepEqual(errors, [], errors.join(' | ').slice(0, 600))
  await context.close()
}, { tabletOnly: true })

await check('a double-tapped block that is left empty is removed again', async () => {
  const { page, context } = await open('?seed=basic')
  const box = await sheetBox(page)
  await page.mouse.dblclick(box.x + 700, box.y + 500)
  await page.waitForSelector('.canvas-block.is-editing')
  await page.mouse.click(box.x + 800, box.y + 650)
  await page.waitForTimeout(300)
  assert.equal((await bodyOf(page)).blocks.length, 2)
  await context.close()
}, { tabletOnly: true })

await check('each toolbar button adds its kind of block', async () => {
  const { page, context } = await open('?seed=basic')
  const box = await sheetBox(page)
  const kinds = [['Add text block', 'text'], ['Add table', 'table'], ['Add callout', 'callout'], ['Add checklist', 'checklist'], ['Add sticky note', 'sticky']]
  let spot = 0
  for (const [label, kind] of kinds) {
    const before = (await bodyOf(page)).blocks.length
    await page.getByRole('button', { name: label }).click()
    const blocks = (await bodyOf(page)).blocks
    assert.equal(blocks.length, before + 1, label)
    assert.equal(blocks.at(-1).kind, kind, label)
    await page.mouse.click(box.x + 600 + (spot += 90), box.y + 700)
    await page.waitForTimeout(500)
  }
  await context.close()
})

await check('dragging the move handle moves the block by the drag distance at zoom 1 and 0.5', async () => {
  const { page, context } = await open('?seed=basic')
  const drag = async (dx, dy) => {
    const handle = await page.locator('.canvas-block').first().locator('.canvas-handle').boundingBox()
    // The grip sits at the left of the strip; the middle is where a selected block's + goes.
    const x = handle.x + 18
    const y = handle.y + handle.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    // The first small move only starts the drag, as it does under a finger.
    await page.mouse.move(x + 1, y + 1)
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 })
    await page.mouse.move(x + dx, y + dy, { steps: 4 })
    await page.mouse.up()
    await page.waitForTimeout(150)
  }
  await drag(100, 60)
  let first = (await bodyOf(page)).blocks.find((block) => block.id === 'a')
  assert.ok(Math.abs(first.x - 140) <= 3 && Math.abs(first.y - 140) <= 3, `zoom 1: ${first.x},${first.y}`)
  await page.evaluate(() => window.__canvas.setView({ x: 0, y: 0, zoom: 0.5 }))
  await page.waitForTimeout(200)
  await drag(100, 60)
  first = (await bodyOf(page)).blocks.find((block) => block.id === 'a')
  assert.ok(Math.abs(first.x - 340) <= 4 && Math.abs(first.y - 260) <= 4, `zoom 0.5: ${first.x},${first.y}`)
  await context.close()
})

await check('the corner resizes the width and keeps it between 160 and 900', async () => {
  const { page, context } = await open('?seed=basic')
  await page.locator('.canvas-block').first().click({ position: { x: 120, y: 60 } })
  const pull = async (dx) => {
    const grip = await page.locator('.canvas-resize').boundingBox()
    const x = grip.x + grip.width / 2
    const y = grip.y + grip.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(150)
    return (await bodyOf(page)).blocks.find((block) => block.id === 'a').w
  }
  const first = await pull(60)
  assert.ok(Math.abs(first - 340) <= 3, `width ${first}`)
  assert.equal(await pull(-900), 160)
  assert.equal(await pull(900), 900)
  await context.close()
}, { tabletOnly: true })

await check('selecting text inside an editing block does not move the block or pan the sheet', async () => {
  const { page, context } = await open('?seed=basic')
  const block = page.locator('.canvas-block').first()
  await block.click({ position: { x: 120, y: 60 } })
  await page.waitForTimeout(450)
  await block.click({ position: { x: 120, y: 60 } })
  await page.waitForSelector('.canvas-block.is-editing')
  await page.keyboard.type(' and some more words')
  const view = () => page.locator('.react-flow__viewport').getAttribute('style')
  const before = { view: await view(), body: await bodyOf(page) }
  const box = await page.locator('.canvas-block.is-editing .ProseMirror').boundingBox()
  await page.mouse.move(box.x + 4, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 10, box.y + 12, { steps: 8 })
  await page.mouse.up()
  const moved = (await bodyOf(page)).blocks.find((item) => item.id === 'a')
  const origin = before.body.blocks.find((item) => item.id === 'a')
  assert.deepEqual([moved.x, moved.y], [origin.x, origin.y])
  assert.equal(await view(), before.view)
  await context.close()
})

await check('adding past 300 blocks says the page is full and adds nothing', async () => {
  const { page, context } = await open('?seed=full')
  await page.getByRole('button', { name: 'Add text block' }).click()
  await page.getByText(/page is full/i).waitFor()
  assert.equal((await bodyOf(page)).blocks.length, 300)
  await context.close()
})

// ---- Task 8: selection, delete, duplicate, colour, keyboard --------------
const blockById = async (page, id) => (await bodyOf(page)).blocks.find((block) => block.id === id)
const selectBlock = async (page, index) => {
  await page.locator('.canvas-block').nth(index).click({ position: { x: 120, y: 60 } })
  await page.waitForTimeout(450)
}

await check('Shift-drag selects two blocks and they move together', async () => {
  const { page, context } = await open('?seed=basic')
  const box = await sheetBox(page)
  await page.keyboard.down('Shift')
  await page.mouse.move(box.x + 740, box.y + 300)
  await page.mouse.down()
  await page.mouse.move(box.x + 400, box.y + 150, { steps: 5 })
  await page.mouse.move(box.x + 30, box.y + 74, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  assert.equal(await page.locator('.canvas-block.is-selected').count(), 2)
  const handle = await page.locator('.canvas-block').nth(1).locator('.canvas-handle').boundingBox()
  const x = handle.x + 18
  const y = handle.y + handle.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 1, y + 1)
  await page.mouse.move(x + 50, y + 30, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(150)
  const a = await blockById(page, 'a')
  const b = await blockById(page, 'b')
  assert.ok(Math.abs(a.x - 90) <= 3 && Math.abs(b.x - 450) <= 3 && Math.abs(a.y - 110) <= 3 && Math.abs(b.y - 150) <= 3, `${a.x},${a.y} ${b.x},${b.y}`)
  await context.close()
}, { tabletOnly: true })

await check('deleting a linked block removes its line; Undo and Redo bring both back and away', async () => {
  const { page, context } = await open('?seed=linked')
  await selectBlock(page, 0)
  await page.keyboard.press('Delete')
  let body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [2, 0])
  await page.getByRole('button', { name: 'Undo' }).click()
  body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [3, 1])
  await page.getByRole('button', { name: 'Redo' }).click()
  body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [2, 0])
  await page.keyboard.press('Control+z')
  assert.equal((await bodyOf(page)).blocks.length, 3)
  await page.keyboard.press('Control+Shift+z')
  assert.equal((await bodyOf(page)).blocks.length, 2)
  await context.close()
})

await check('Duplicate makes an offset copy that is selected', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  await page.getByRole('button', { name: 'Duplicate' }).click()
  const body = await bodyOf(page)
  assert.equal(body.blocks.length, 3)
  const copy = body.blocks.at(-1)
  assert.ok(copy.x !== 40 || copy.y !== 80)
  assert.ok(textOf(copy).includes('Hello sheet'))
  assert.equal(await page.locator('.canvas-block.is-selected').count(), 1)
  await context.close()
})

await check('Arrow keys move the selection by 10 and Enter starts editing', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const moved = await blockById(page, 'a')
  assert.deepEqual([moved.x, moved.y], [50, 90])
  await page.keyboard.press('Enter')
  await page.waitForSelector('.canvas-block.is-editing')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.canvas-block.is-editing'))
  await context.close()
})

await check('the colour menu changes a sticky note and is hidden for plain text blocks', async () => {
  const { page, context } = await open('?seed=linked')
  await selectBlock(page, 0)
  assert.equal(await page.getByRole('button', { name: 'Colour' }).count(), 0)
  await page.locator('.canvas-block[data-kind="sticky"]').click({ position: { x: 80, y: 40 } })
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Colour' }).click()
  await page.getByRole('radio', { name: 'Pink' }).click()
  assert.equal((await blockById(page, 's')).color, 'pink')
  await context.close()
})

await check('Delete and Backspace while typing change the text, not the page', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  await page.keyboard.press('Enter')
  await page.waitForSelector('.canvas-block.is-editing')
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(500)
  assert.equal((await bodyOf(page)).blocks.length, 2)
  assert.ok(textOf(await blockById(page, 'a')).includes('Hello she"'), textOf(await blockById(page, 'a')))
  await context.close()
})

// ---- Task 9: connections and summary -------------------------------------
await check('a selected block shows a + on each side; the right + adds a linked child', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  assert.equal(await page.locator('.canvas-plus').count(), 4)
  await page.getByRole('button', { name: 'Add block to the right' }).click()
  const body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [3, 1])
  const child = body.blocks.at(-1)
  assert.ok(child.x > 40 + 280, `child at ${child.x}`)
  assert.deepEqual([body.links[0].from, body.links[0].to], ['a', child.id])
  await context.close()
})

await check('dragging from a + onto another block links the two', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  const plus = await page.getByRole('button', { name: 'Add block below' }).boundingBox()
  const target = await page.locator('.canvas-block').nth(1).boundingBox()
  const x = plus.x + plus.width / 2
  const y = plus.y + plus.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 20, y + 20, { steps: 4 })
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(200)
  const body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [2, 1])
  assert.deepEqual(new Set([body.links[0].from, body.links[0].to]), new Set(['a', 'b']))
  await context.close()
}, { tabletOnly: true })

await check('tapping a line lets a label be typed and stored; deleting the line keeps both blocks', async () => {
  const { page, errors, context } = await open('?seed=linked')
  await page.locator('.react-flow__edge').first().locator('.react-flow__edge-interaction').click({ force: true })
  const field = page.getByRole('textbox', { name: 'Line label' })
  await field.fill('because')
  await field.press('Enter')
  assert.equal((await bodyOf(page)).links[0].label, 'because')
  await page.locator('.react-flow__edge').first().locator('.react-flow__edge-interaction').click({ force: true })
  await page.getByRole('button', { name: 'Delete line' }).click()
  const body = await bodyOf(page)
  assert.deepEqual([body.blocks.length, body.links.length], [3, 0])
  assert.deepEqual(errors, [], errors.join(' | ').slice(0, 600))
  await context.close()
})

await check('Summarise adds one summary callout and a second run replaces it', async () => {
  const { page, context } = await open('?seed=basic')
  const sample = { overview: 'About sheets.', points: ['One'], terms: [{ term: 'Sheet', meaning: 'a page' }] }
  await page.evaluate((value) => window.__canvas.applySummary(value), sample)
  await page.evaluate((value) => window.__canvas.applySummary({ ...value, overview: 'Second run.' }), sample)
  const body = await bodyOf(page)
  const summaries = body.blocks.filter((block) => block.role === 'summary')
  assert.equal(summaries.length, 1)
  assert.ok(textOf(summaries[0]).includes('Second run.'))
  assert.equal(body.blocks.length, 3)
  await context.close()
})

// ---- Final review fixes ---------------------------------------------------
await check('words typed just before leaving the page reach the save (not after its cleanup)', async () => {
  const { page, context } = await open('?seed=basic')
  const block = page.locator('.canvas-block').first()
  await block.click({ position: { x: 120, y: 60 } })
  await page.waitForTimeout(450)
  await block.click({ position: { x: 120, y: 60 } })
  await page.waitForSelector('.canvas-block.is-editing')
  await page.keyboard.type(' tail')
  await page.evaluate(() => window.__canvas.leave())
  await page.waitForTimeout(300)
  assert.ok(textOf(await blockById(page, 'a')).includes('tail'), 'typed words are in the body')
  assert.equal(await page.evaluate(() => window.__canvas.lateChanges()), 0)
  await context.close()
})

await check('Enter on a focused toolbar button presses it instead of starting to edit', async () => {
  const { page, context } = await open('?seed=basic')
  await selectBlock(page, 0)
  await page.getByRole('button', { name: 'Duplicate' }).focus()
  await page.keyboard.press('Enter')
  assert.equal((await bodyOf(page)).blocks.length, 3)
  assert.equal(await page.locator('.canvas-block.is-editing').count(), 0)
  await context.close()
})

await browser.close()
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1) }
console.log('\nall passed')
