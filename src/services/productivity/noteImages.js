import { getSupabaseClient, supabaseConfigState } from '../supabase/client.js'

// Photos for polaroids and person cards live in a private Storage bucket,
// under a folder named after the user id (see migration 10). The local
// demo keeps a small inline copy instead.
const bucket = 'note-images'
const urlLifetime = 60 * 60
const cache = new Map()

// Phone photos are often 4000px and several MB; a board needs far less.
export async function shrinkImage(file, maxSide, quality) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.')
  let bitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('This image format cannot be read here. Try a JPG or PNG.')
  }
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * ratio)
  canvas.height = Math.round(bitmap.height * ratio)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('The photo could not be prepared.')
  return blob
}

export function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('The photo could not be read.'))
    reader.readAsDataURL(blob)
  })
}

// Returns the value to store in notes.image_path.
export async function uploadNoteImage(file, userId) {
  if (supabaseConfigState === 'demo') return readAsDataUrl(await shrinkImage(file, 640, 0.78))
  const client = await getSupabaseClient()
  if (!client || !userId) throw new Error('Sign in to add photos.')
  const blob = await shrinkImage(file, 1600, 0.82)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await client.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw new Error(`Uploading the photo failed: ${error.message}`)
  return path
}

// Best effort: a leftover file costs a little storage, never data.
export async function removeNoteImage(path) {
  if (!path || path.startsWith('data:')) return
  cache.delete(path)
  const client = await getSupabaseClient()
  await client?.storage.from(bucket).remove([path]).catch(() => {})
}

export async function noteImageUrl(path) {
  if (!path) return null
  if (path.startsWith('data:')) return path
  const cached = cache.get(path)
  if (cached && cached.expires > Date.now()) return cached.url
  const client = await getSupabaseClient()
  if (!client) return null
  const { data, error } = await client.storage.from(bucket).createSignedUrl(path, urlLifetime)
  if (error || !data?.signedUrl) return null
  // Renew a few minutes before the link stops working.
  cache.set(path, { url: data.signedUrl, expires: Date.now() + (urlLifetime - 300) * 1000 })
  return data.signedUrl
}
