import { readAsDataUrl, shrinkImage } from '../productivity/noteImages.js'
import { getSupabaseClient, supabaseConfigState } from '../supabase/client.js'

// The user's own wallpaper. The picture sits in their folder of the private
// note-images bucket and its path in the account metadata, so every device
// shows the same one. A local copy avoids downloading it on every open.
const bucket = 'note-images'
const cacheName = 'nexus-wallpaper'
const demoKey = 'nexus-wallpaper'
const maxBytes = 3 * 1024 * 1024 // the bucket's own limit (migration 10)

const cacheKey = (path) => `/__wallpaper/${path}`

async function remember(path, blob) {
  try {
    await window.caches.delete(cacheName) // only one wallpaper is kept
    await (await window.caches.open(cacheName)).put(cacheKey(path), new Response(blob))
  } catch {
    // Without Cache Storage the picture is simply downloaded again.
  }
}

async function recall(path) {
  try {
    const match = await (await window.caches.open(cacheName)).match(cacheKey(path))
    return match ? await match.blob() : null
  } catch {
    return null
  }
}

async function prepare(file) {
  for (const quality of [0.86, 0.72, 0.58]) {
    const blob = await shrinkImage(file, 2560, quality)
    if (blob.size <= maxBytes) return blob
  }
  throw new Error('This picture is too large. Try a smaller one.')
}

export function initialWallpaperPath(user) {
  if (supabaseConfigState === 'demo') {
    try {
      return window.localStorage.getItem(demoKey)
    } catch {
      return null
    }
  }
  return user?.user_metadata?.wallpaper_path ?? null
}

// The saved session can be older than a change made on another device.
// Returns undefined when the server cannot be asked.
export async function fetchWallpaperPath() {
  if (supabaseConfigState !== 'configured') return undefined
  try {
    const client = await getSupabaseClient()
    const { data, error } = await client.auth.getUser()
    return error || !data?.user ? undefined : data.user.user_metadata?.wallpaper_path ?? null
  } catch {
    return undefined
  }
}

// A URL the browser can paint: a blob URL, or a data URL in the local demo.
export async function loadWallpaper(path) {
  if (path.startsWith('data:')) return path
  let blob = await recall(path)
  if (!blob) {
    const client = await getSupabaseClient()
    const { data, error } = await client.storage.from(bucket).download(path)
    if (error) throw new Error(`The wallpaper could not be loaded: ${error.message}`)
    blob = data
    await remember(path, blob)
  }
  return URL.createObjectURL(blob)
}

// Uploads the new picture, points the account at it, then drops the old one.
// Returns the new path.
export async function saveWallpaper(file, userId, previousPath) {
  if (supabaseConfigState === 'demo') {
    const dataUrl = await readAsDataUrl(await shrinkImage(file, 1600, 0.78))
    try {
      window.localStorage.setItem(demoKey, dataUrl)
    } catch {
      throw new Error('This picture does not fit in browser storage.')
    }
    return dataUrl
  }
  const client = await getSupabaseClient()
  if (!client || !userId) throw new Error('Sign in to change the wallpaper.')
  const blob = await prepare(file)
  const path = `${userId}/wallpaper-${crypto.randomUUID()}.jpg`
  const { error: uploadError } = await client.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (uploadError) throw new Error(`Uploading the wallpaper failed: ${uploadError.message}`)
  const { error } = await client.auth.updateUser({ data: { wallpaper_path: path } })
  if (error) {
    await client.storage.from(bucket).remove([path]).catch(() => {})
    throw new Error(`Saving the wallpaper failed: ${error.message}`)
  }
  await remember(path, blob)
  if (previousPath) await client.storage.from(bucket).remove([previousPath]).catch(() => {})
  return path
}

export async function deleteWallpaper(previousPath) {
  if (supabaseConfigState === 'demo') {
    try {
      window.localStorage.removeItem(demoKey)
    } catch {
      // Nothing was stored.
    }
    return
  }
  const client = await getSupabaseClient()
  if (!client) throw new Error('Sign in to change the wallpaper.')
  const { error } = await client.auth.updateUser({ data: { wallpaper_path: null } })
  if (error) throw new Error(`Removing the wallpaper failed: ${error.message}`)
  await window.caches?.delete(cacheName).catch(() => {})
  if (previousPath) await client.storage.from(bucket).remove([previousPath]).catch(() => {})
}
