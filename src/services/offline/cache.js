// The last data read from the server, kept on the device so schedules and
// notes can still be read without a connection. Cache Storage, one set per
// signed-in user, cleared on sign-out.
const cacheName = 'nexus-data'
const ownerKey = 'nexus-offline-owner'

function readOwner() {
  try {
    return window.localStorage.getItem(ownerKey) ?? 'none'
  } catch {
    return 'none'
  }
}

let owner = readOwner()
const address = (key) => `/__data/${owner}/${encodeURIComponent(key)}`

export const isOffline = () => navigator.onLine === false

export const isNetworkError = (error) =>
  isOffline() || /fetch|network|load failed|timed? ?out/i.test(error?.message ?? '')

export async function clearOfflineData() {
  try {
    await window.caches.delete(cacheName)
  } catch {
    // Nothing was saved.
  }
}

// Call whenever the signed-in user is known. A different user drops the copy.
export function claimOfflineData(userId) {
  if (!userId || userId === owner) return
  if (owner !== 'none') clearOfflineData()
  owner = userId
  try {
    window.localStorage.setItem(ownerKey, userId)
  } catch {
    // The copy is then only used within this visit.
  }
}

export async function saveOffline(key, value) {
  try {
    const cache = await window.caches.open(cacheName)
    await cache.put(address(key), new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }))
  } catch {
    // Storage full or blocked: the app works, only without a saved copy.
  }
}

export async function readOffline(key) {
  try {
    const match = await (await window.caches.open(cacheName)).match(address(key))
    return match ? await match.json() : undefined
  } catch {
    return undefined
  }
}

export async function removeOffline(key) {
  try {
    await (await window.caches.open(cacheName)).delete(address(key))
  } catch {
    // Nothing was saved.
  }
}

// Reads from the server and keeps a copy; without a connection, returns it.
export async function readThrough(key, loader) {
  if (isOffline()) {
    const saved = await readOffline(key)
    if (saved !== undefined) return saved
  }
  try {
    const value = await loader()
    saveOffline(key, value)
    return value
  } catch (error) {
    const saved = isNetworkError(error) ? await readOffline(key) : undefined
    if (saved !== undefined) return saved
    throw error
  }
}
