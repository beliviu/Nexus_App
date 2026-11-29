import { scenes } from '../scenery/scenes.jsx'
import { getSky } from '../scenery/sky.js'

// Decorative nature scene. The sky, sun, and moon follow the time of day,
// unless a caller (the focus timer) supplies its own sky.
export default function Landscape({ scene = 'mountain', now = new Date(), sky }) {
  const { phase, body, progress, altitude } = sky ?? getSky(now)
  const { Land } = scenes.find((item) => item.id === scene) ?? scenes[0]

  return (
    <div aria-hidden="true" className="scenery" data-phase={phase}>
      <span className="scenery-stars" />
      <span
        className={`scenery-body is-${body}`}
        style={{ '--progress': progress.toFixed(3), '--altitude': altitude.toFixed(3) }}
      />
      <span className="scenery-cloud is-first" />
      <span className="scenery-cloud is-second" />
      <svg className="scenery-land" preserveAspectRatio="xMidYMax slice" viewBox="0 0 1200 240">
        <Land />
      </svg>
    </div>
  )
}
