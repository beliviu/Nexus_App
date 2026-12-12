import { useEffect, useRef, useState } from 'react'
import { Check, MountainSnow } from 'lucide-react'
import WallpaperControls from './WallpaperControls.jsx'
import { worlds } from './worlds.js'

function Swatch({ colors }) {
  return (
    <span aria-hidden="true" className="world-swatch" style={{ '--a': colors[0], '--b': colors[1], '--c': colors[2] }} />
  )
}

// A quick switcher in the top bar, so changing the scene is one tap away.
export default function WorldMenu({ world, onWorld, wallpaper }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function close(event) {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div className="world-menu" ref={ref}>
      <button
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Change world or picture"
        className="icon-button"
        onClick={() => setOpen((value) => !value)}
        title="World and picture"
        type="button"
      >
        <MountainSnow size={18} />
      </button>
      {open && (
        <div className="world-menu-panel">
          {wallpaper?.hasWallpaper && (
            <p className="world-menu-note">Your picture is showing. Picking a world removes it and brings the scenery back.</p>
          )}
          <div className="world-menu-list" role="radiogroup" aria-label="World">
            {worlds.map((item) => (
              <button
                aria-checked={world === item.id}
                className="world-menu-item"
                key={item.id}
                onClick={() => { onWorld(item.id); setOpen(false) }}
                role="radio"
                type="button"
              >
                <Swatch colors={item.swatch} />
                <span><strong>{item.label}</strong><small>{item.blurb}</small></span>
                {world === item.id && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
          </div>
          {wallpaper && (
            <section className="world-menu-picture" aria-label="Your own picture">
              <strong>Your own picture</strong>
              <WallpaperControls compact wallpaper={wallpaper} />
            </section>
          )}
        </div>
      )}
    </div>
  )
}
