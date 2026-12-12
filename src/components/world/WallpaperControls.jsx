import { useRef } from 'react'
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'

// Upload or remove the owner's own backdrop picture. Used in the world menu
// and in Settings > Appearance. `wallpaper` comes from useWallpaper().
export default function WallpaperControls({ wallpaper, compact = false }) {
  const input = useRef(null)
  const { hasWallpaper, busy, error, setWallpaper, clearWallpaper } = wallpaper

  function handleFile(event) {
    const file = event.target.files?.[0]
    event.target.value = '' // picking the same file again still counts
    if (file) setWallpaper(file)
  }

  const status = busy
    ? (hasWallpaper ? 'Saving your picture…' : 'Uploading your picture…')
    : hasWallpaper
      ? 'Your picture is the backdrop on every page.'
      : 'Use a photo of your own instead of the scenery.'

  return (
    <div className={`wallpaper-controls${compact ? ' is-compact' : ''}`}>
      <p aria-live="polite" className="wallpaper-status">
        {busy && <LoaderCircle aria-hidden="true" className="wallpaper-spin" size={14} />}
        {status}
      </p>
      <div className="wallpaper-actions">
        <button className="secondary-button wallpaper-button" disabled={busy} onClick={() => input.current?.click()} type="button">
          <ImagePlus size={15} /> {hasWallpaper ? 'Change picture' : 'Upload your own picture'}
        </button>
        {hasWallpaper && (
          <button className="secondary-button wallpaper-button is-remove" disabled={busy} onClick={clearWallpaper} type="button">
            <Trash2 size={15} /> Remove picture
          </button>
        )}
      </div>
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      <input accept="image/*" aria-hidden="true" className="sr-only" hidden onChange={handleFile} ref={input} tabIndex={-1} type="file" />
    </div>
  )
}
