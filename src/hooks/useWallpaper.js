import { useEffect, useState } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import {
  deleteWallpaper, fetchWallpaperPath, initialWallpaperPath, loadWallpaper, saveWallpaper,
} from '../services/wallpaper/wallpaper.js'

// Call once (in the app layout) and pass the result down.
export default function useWallpaper() {
  const { user } = useAuth()
  const userId = user?.id
  const savedPath = user?.user_metadata?.wallpaper_path
  const [path, setPath] = useState(() => initialWallpaperPath(user))
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => setPath(initialWallpaperPath(user)), [userId, savedPath])

  // Picks up a wallpaper changed on another device.
  useEffect(() => {
    if (!userId) return undefined
    let active = true
    async function sync() {
      if (document.visibilityState !== 'visible') return
      const next = await fetchWallpaperPath()
      if (active && next !== undefined) setPath(next)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', sync)
    }
  }, [userId])

  useEffect(() => {
    let active = true
    if (!path) {
      setUrl(null)
      return undefined
    }
    loadWallpaper(path)
      .then((next) => {
        if (active) {
          setUrl(next)
          setError('') // an earlier failed load no longer applies
        } else if (next.startsWith('blob:')) URL.revokeObjectURL(next)
      })
      .catch((loadError) => {
        if (!active) return
        setUrl(null)
        setError(loadError.message)
      })
    return () => { active = false }
  }, [path])

  useEffect(() => () => {
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
  }, [url])

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      setPath(await action())
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  return {
    url,
    hasWallpaper: Boolean(path),
    busy,
    error,
    setWallpaper: (file) => run(() => saveWallpaper(file, userId, path)),
    clearWallpaper: () => run(async () => {
      await deleteWallpaper(path)
      return null
    }),
  }
}
