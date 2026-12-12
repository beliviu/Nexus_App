import { useRef, useState } from 'react'
import { Clapperboard, ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import useReducedMotion from '../../hooks/useReducedMotion.js'
import { liveAccept, liveMaxBytes } from '../../services/wallpaper/liveWallpaper.js'

const liveMegabytes = Math.round(liveMaxBytes / (1024 * 1024))

function statusText({ busy, action, isLive, liveFailed, hasPicture, reduced }) {
  if (busy) {
    if (action === 'live') return 'Saving your live wallpaper on this device…'
    if (action === 'remove') return isLive ? 'Removing your live wallpaper…' : 'Removing your picture…'
    return hasPicture ? 'Saving your picture…' : 'Uploading your picture…'
  }
  if (liveFailed) return 'Your live wallpaper will not play on this device. Remove it or choose another file.'
  if (isLive) {
    return reduced
      ? 'Your live wallpaper shows as a still, because this device asks for less motion.'
      : 'A live wallpaper is playing on this device.'
  }
  if (hasPicture) return 'Your picture is the backdrop on every page.'
  return 'Use a photo of your own instead of the scenery.'
}

// Upload or remove the owner's own backdrop: a still picture that syncs, or a
// live wallpaper kept on this device only. Used in the world menu and in
// Settings > Appearance. `wallpaper` comes from useWallpaper().
export default function WallpaperControls({ wallpaper, compact = false }) {
  const pictureInput = useRef(null)
  const liveInput = useRef(null)
  const [action, setAction] = useState(null)
  const reduced = useReducedMotion()
  const {
    isLive, liveFailed = false, hasPicture, busy, error, setWallpaper, setLiveWallpaper, clearWallpaper,
  } = wallpaper

  function handleFile(event, save, kind) {
    const file = event.target.files?.[0]
    event.target.value = '' // picking the same file again still counts
    if (!file) return
    setAction(kind)
    save(file)
  }

  function remove() {
    setAction('remove')
    clearWallpaper()
  }

  const status = statusText({ busy, action, isLive, liveFailed, hasPicture, reduced })
  const pictureLabel = isLive ? 'Use a still picture' : hasPicture ? 'Change picture' : 'Upload your own picture'
  const removeLabel = isLive ? 'Remove live wallpaper' : 'Remove picture'

  return (
    <div className={`wallpaper-controls${compact ? ' is-compact' : ''}`}>
      <p aria-live="polite" className={`wallpaper-status${liveFailed && !busy ? ' is-warning' : ''}`}>
        {busy && <LoaderCircle aria-hidden="true" className="wallpaper-spin" size={14} />}
        {status}
      </p>
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      <div className="wallpaper-actions">
        <button className="secondary-button wallpaper-button" disabled={busy} onClick={() => pictureInput.current?.click()} type="button">
          <ImagePlus size={15} /> {pictureLabel}
        </button>
        <button className="secondary-button wallpaper-button" disabled={busy} onClick={() => liveInput.current?.click()} type="button">
          <Clapperboard size={15} /> {isLive ? 'Change live wallpaper' : 'Choose a live wallpaper'}
        </button>
        {(isLive || hasPicture) && (
          <button className="secondary-button wallpaper-button is-remove" disabled={busy} onClick={remove} type="button">
            <Trash2 size={15} /> {removeLabel}
          </button>
        )}
      </div>
      <p className="wallpaper-hint">
        Live wallpapers are a video, GIF or animated WebP up to {liveMegabytes} MB.
        They stay on this device only and use more battery.
        {isLive && hasPicture && ' Removing it brings your picture back.'}
        {isLive && !hasPicture && ' A still picture you choose replaces it here.'}
      </p>
      <input accept="image/*" aria-hidden="true" className="sr-only" hidden onChange={(event) => handleFile(event, setWallpaper, 'picture')} ref={pictureInput} tabIndex={-1} type="file" />
      <input accept={liveAccept} aria-hidden="true" className="sr-only" hidden onChange={(event) => handleFile(event, setLiveWallpaper, 'live')} ref={liveInput} tabIndex={-1} type="file" />
    </div>
  )
}
