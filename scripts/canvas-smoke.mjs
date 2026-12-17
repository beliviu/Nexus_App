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
const failures = []
const check = async (name, run) => {
  try { await run(); console.log('ok  ', name) } catch (error) { failures.push(name); console.log('FAIL', name, '-', error.message.split('\n')[0]) }
}

const browser = await chromium.launch()

async function open(query = '', size = sizes.tablet, theme = 'light') {
  const context = await browser.newContext({ viewport: size, hasTouch: true, deviceScaleFactor: 1 })
  const page = await context.newPage()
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

await browser.close()
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1) }
console.log('\nall passed')
