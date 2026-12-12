// A moving wallpaper (video, GIF or animated WebP) kept on this device only.
// Videos are too big to sync, so nothing is uploaded and no other device
// changes. It sits in Cache Storage, one per account.
const cacheName = 'nexus-live-wallpaper'
const types = ['video/mp4', 'video/webm', 'image/gif', 'image/webp']
export const liveAccept = types.join(',')
export const liveMaxBytes = 60 * 1024 * 1024

const cacheKey = (userId) => `/__live-wallpaper/${userId ?? 'local'}`
const kindOf = (type) => (type.startsWith('video/') ? 'video' : 'image')

// Rejects a file this browser cannot show, such as an HEVC .mp4, before it
// replaces the wallpaper with a black screen.
function checkPlayable(file) {
  const url = URL.createObjectURL(file)
  const video = kindOf(file.type) === 'video'
  const element = video ? document.createElement('video') : new Image()
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('This file cannot be played here. Try an MP4 (H.264), WebM or GIF.'))
    element.onerror = fail
    // Some browsers never load a file they cannot decode; do not wait forever.
    window.setTimeout(fail, 20_000)
    if (video) {
      element.muted = true
      element.preload = 'auto'
      element.onloadeddata = () => (element.videoWidth ? resolve() : fail())
    } else element.onload = resolve
    element.src = url
  }).finally(() => URL.revokeObjectURL(url))
}

// Returns { url, kind } for what is stored, or null.
export async function loadLiveWallpaper(userId) {
  try {
    const match = await (await window.caches.open(cacheName)).match(cacheKey(userId))
    if (!match) return null
    const blob = await match.blob()
    return { url: URL.createObjectURL(blob), kind: kindOf(blob.type) }
  } catch {
    return null
  }
}

export async function saveLiveWallpaper(file, userId) {
  if (!types.includes(file.type)) throw new Error('Choose an MP4, WebM, GIF or animated WebP file.')
  if (file.size > liveMaxBytes) throw new Error('This file is over 60 MB. Try a shorter or smaller one.')
  await checkPlayable(file)
  try {
    const cache = await window.caches.open(cacheName)
    await cache.put(cacheKey(userId), new Response(file, { headers: { 'Content-Type': file.type } }))
  } catch {
    throw new Error('There is not enough room on this device for that file.')
  }
  // Asks the browser not to clear it when storage runs low.
  navigator.storage?.persist?.().catch(() => {})
}

export async function deleteLiveWallpaper(userId) {
  try {
    await (await window.caches.open(cacheName)).delete(cacheKey(userId))
  } catch {
    // Nothing was stored.
  }
}
