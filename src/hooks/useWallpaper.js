import { useEffect, useState } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import {
  deleteWallpaper, fetchWallpaperPath, initialWallpaperPath, loadWallpaper, saveWallpaper,
} from '../services/wallpaper/wallpaper.js'
import { deleteLiveWallpaper, loadLiveWallpaper, saveLiveWallpaper } from '../services/wallpaper/liveWallpaper.js'

// Call once (in the app layout) and pass the result down. A live wallpaper on
// this device shows in place of the synced picture.
export default function useWallpaper() {
  const { user } = useAuth()
  const userId = user?.id
  const savedPath = user?.user_metadata?.wallpaper_path
  const [path, setPath] = useState(() => initialWallpaperPath(user))
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState(null)
  const [liveVersion, setLiveVersion] = useState(0) // bumped to read it again
  const [liveFailed, setLiveFailed] = useState(false) // stored, but this device cannot play it

  useEffect(() => {
    let active = true
    loadLiveWallpaper(userId).then((next) => {
      if (active) setLive(next)
      else if (next) URL.revokeObjectURL(next.url)
    })
    return () => { active = false }
  }, [userId, liveVersion])

  useEffect(() => {
    setLiveFailed(false)
    return () => {
      if (live) URL.revokeObjectURL(live.url)
    }
  }, [live])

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
      await action()
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeLive() {
    await deleteLiveWallpaper(userId)
    setLive(null)
  }

  async function removePicture() {
    await deleteWallpaper(path)
    setPath(null)
  }

  return {
    // A live wallpaper that failed to play steps aside for the picture or scenery.
    url: (liveFailed ? null : live?.url) ?? url,
    kind: (!liveFailed && live?.kind) || 'image',
    isLive: Boolean(live),
    liveFailed: Boolean(live) && liveFailed,
    // Called by the backdrop when the file will not play.
    reportLiveFailure: () => setLiveFailed(true),
    hasPicture: Boolean(path), // the synced still picture, shown or not
    hasWallpaper: Boolean(path || live),
    busy,
    error,
    setWallpaper: (file) => run(async () => {
      setPath(await saveWallpaper(file, userId, path))
      await removeLive() // otherwise the new picture stays hidden behind it
    }),
    setLiveWallpaper: (file) => run(async () => {
      await saveLiveWallpaper(file, userId)
      setLiveVersion((version) => version + 1)
    }),
    // Removes what is showing: the live one first, revealing the still picture.
    clearWallpaper: () => run(() => (live ? removeLive() : removePicture())),
    // For picking a world: both go, so the scenery shows.
    clearAll: () => run(async () => {
      if (live) await removeLive()
      if (path) await removePicture()
    }),
  }
}
