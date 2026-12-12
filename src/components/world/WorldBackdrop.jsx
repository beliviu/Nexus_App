import { useEffect, useState } from 'react'
import WorldScene from './WorldScene.jsx'

// The landscape fixed behind the whole app. Switching worlds crossfades the
// old scene out over the new one, the one moment of motion in the theme.
export default function WorldBackdrop({ world }) {
  const [shown, setShown] = useState(world)
  const [leaving, setLeaving] = useState(null)

  if (world !== shown) {
    setLeaving(shown)
    setShown(world)
  }

  useEffect(() => {
    if (!leaving) return undefined
    const timer = window.setTimeout(() => setLeaving(null), 900)
    return () => window.clearTimeout(timer)
  }, [leaving])

  if (world === 'classic' && !leaving) return null
  return (
    <div aria-hidden="true" className="world-backdrop">
      {world !== 'classic' && <WorldScene key={world} world={world} />}
      {leaving && leaving !== 'classic' && <WorldScene className="is-leaving" key={`leaving-${leaving}`} world={leaving} />}
      <span className="world-scrim" />
    </div>
  )
}
