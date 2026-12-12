import { useEffect, useState } from 'react'
import Landscape from '../ui/Landscape.jsx'
import useScene from '../scenery/useScene.js'
import WorldScene from './WorldScene.jsx'

function readAspect() {
  return window.innerWidth / Math.max(window.innerHeight, 1)
}

// The time, checked each minute and whenever the app comes back into view, so
// the sun or moon is where it should be after the phone wakes.
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

function useAspect() {
  const [aspect, setAspect] = useState(readAspect)
  useEffect(() => {
    const update = () => setAspect(readAspect())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return aspect
}

// Classic has no landscape behind its pages, but its home screen shows the
// chosen scenery full screen. Mounted only there, so a scenery picked in
// Settings is read afresh.
function ClassicScenery({ now }) {
  const [scene] = useScene()
  return (
    <div aria-hidden="true" className="world-backdrop is-classic-home">
      <Landscape now={now} scene={scene} />
    </div>
  )
}

// The landscape fixed behind the whole app. Switching worlds crossfades the
// old scene out over the new one, the one moment of motion in the theme.
// The owner's own picture, when set, replaces the scene in every world.
export default function WorldBackdrop({ world, picture = null, home = false }) {
  const [shown, setShown] = useState(world)
  const [leaving, setLeaving] = useState(null)
  const now = useMinuteClock()
  const aspect = useAspect()

  if (world !== shown) {
    setLeaving(shown)
    setShown(world)
  }

  useEffect(() => {
    if (!leaving) return undefined
    const timer = window.setTimeout(() => setLeaving(null), 900)
    return () => window.clearTimeout(timer)
  }, [leaving])

  if (picture) {
    return (
      <div aria-hidden="true" className="world-backdrop has-picture">
        <img alt="" className="world-picture" decoding="async" key={picture} src={picture} />
        <span className="world-scrim" />
      </div>
    )
  }

  if (world === 'classic' && !leaving) return home ? <ClassicScenery now={now} /> : null
  return (
    <div aria-hidden="true" className="world-backdrop">
      {world !== 'classic' && <WorldScene aspect={aspect} key={world} now={now} world={world} />}
      {leaving && leaving !== 'classic' && <WorldScene aspect={aspect} className="is-leaving" key={`leaving-${leaving}`} now={now} world={leaving} />}
      <span className="world-scrim" />
    </div>
  )
}
