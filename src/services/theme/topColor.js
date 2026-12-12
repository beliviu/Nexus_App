// The colour NEXUS shows along the very top of the screen, so the system's
// status bar (or the laptop's title bar) can be painted to match. It stacks the
// same layers the eye sees: the scenery or picture, the scrim over it, then the
// top bar.

// Reads the first colour written in a CSS value, as [r, g, b, alpha].
function readColor(value) {
  const match = /#[0-9a-f]{6}|rgba?\([^)]*\)|color\(srgb[^)]*\)/i.exec(value ?? '')
  if (!match) return null
  const text = match[0]
  if (text.startsWith('#')) {
    return [1, 3, 5].map((start) => parseInt(text.slice(start, start + 2), 16)).concat(1)
  }
  const numbers = text.match(/[\d.]+/g).map(Number)
  const scale = text.startsWith('color') ? 255 : 1
  return [numbers[0] * scale, numbers[1] * scale, numbers[2] * scale, numbers[3] ?? 1]
}

function over(base, layer) {
  if (!layer) return base
  return base.map((channel, index) => channel + (layer[index] - channel) * layer[3])
}

function backgroundOf(element) {
  if (!element) return null
  const style = getComputedStyle(element)
  return readColor(style.backgroundImage) ?? readColor(style.backgroundColor)
}

// The top edge of a picture or video frame as `object-fit: cover` crops it onto
// the screen. Null until it has something to show.
function pictureTop(media, width, height) {
  const naturalWidth = media.videoWidth ?? media.naturalWidth
  const naturalHeight = media.videoHeight ?? media.naturalHeight
  if (!naturalWidth || (media.readyState ?? 4) < 2) return null
  const scale = Math.max(width / naturalWidth, height / naturalHeight)
  const shownWidth = width / scale
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(
    media,
    (naturalWidth - shownWidth) / 2, (naturalHeight - height / scale) / 2,
    shownWidth, Math.max(12 / scale, 1),
    0, 0, 32, 1,
  )
  const { data } = context.getImageData(0, 0, 32, 1)
  const total = [0, 0, 0]
  for (let index = 0; index < data.length; index += 4) {
    total[0] += data[index]
    total[1] += data[index + 1]
    total[2] += data[index + 2]
  }
  return [...total.map((sum) => sum / 32), 1]
}

// A painted world: the sky's first stop, washed with the time-of-day tint.
function sceneTop(scene) {
  const sky = readColor(scene.querySelector('linearGradient[id$="-sky"] stop')?.getAttribute('stop-color'))
  if (!sky) return null
  const tintId = /#([^)"]+)/.exec(scene.querySelector('.world-tint')?.getAttribute('fill') ?? '')?.[1]
  const stop = tintId ? scene.querySelector(`[id="${tintId}"] stop`) : null
  const tint = readColor(stop?.getAttribute('stop-color'))
  if (tint) tint[3] = Number(stop.getAttribute('stop-opacity') ?? 1)
  return over(sky, tint)
}

export function readTopColor(pictureUrl) {
  const backdrop = document.querySelector('.world-backdrop')
  const scene = backdrop?.querySelector('.world-scene:not(.is-leaving)')
  const page = readColor(getComputedStyle(document.documentElement).getPropertyValue('--bg'))

  let base = null
  const media = backdrop?.querySelector('.world-picture')
  if (pictureUrl) base = media ? pictureTop(media, window.innerWidth, window.innerHeight) : null
  else if (scene) base = sceneTop(scene)
  else base = backgroundOf(backdrop?.querySelector('.scenery'))
  // A picture still loading keeps the current colour; its load event retries.
  if (pictureUrl && !base) return null
  base ??= page
  if (!base) return null

  const shaded = over(base, backgroundOf(backdrop?.querySelector('.world-scrim')))
  const result = over(shaded, backgroundOf(document.querySelector('.topbar')))
  return `#${result.slice(0, 3).map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}
