// The NEXUS Core orb. It is decoration: the state it shows is also written
// out as text next to it, so screen readers and reduced-motion users lose
// nothing. States: idle, listening, processing, responding, attention.
export default function CoreOrb({ state = 'idle', size = 72, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`core-orb is-${state} ${className}`.trim()}
      style={{ '--orb-size': `${size}px` }}
    >
      <span className="orb-halo" />
      <span className="orb-ripple" />
      <span className="orb-sphere">
        <span className="orb-band band-a" />
        <span className="orb-band band-b" />
        <span className="orb-core" />
      </span>
      <span className="orb-orbit"><span className="orb-satellite" /></span>
    </span>
  )
}
