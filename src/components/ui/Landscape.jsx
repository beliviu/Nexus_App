// Decorative misty mountain scene. Colors come from CSS variables, so the
// same drawing follows the light and dark themes.
export default function Landscape({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={`landscape ${className}`.trim()}
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 1200 420"
    >
      <defs>
        <linearGradient id="landscape-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sky-top)' }} />
          <stop offset="0.65" style={{ stopColor: 'var(--sky-mid)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sky-low)' }} />
        </linearGradient>
        <linearGradient id="landscape-mist" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--mist)', stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: 'var(--mist)', stopOpacity: 0.95 }} />
        </linearGradient>
      </defs>
      <rect fill="url(#landscape-sky)" height="420" width="1200" />
      <circle cx="610" cy="150" fill="var(--sun)" r="38" opacity="0.6" />
      <path d="M0 250 L140 190 L260 225 L390 150 L520 215 L640 185 L760 215 L880 112 L1000 160 L1200 220 L1200 420 L0 420 Z" fill="var(--mountain-far)" />
      <path d="M880 112 L852 136 L868 133 L880 142 L893 132 L910 138 Z" fill="var(--snow)" opacity="0.55" />
      <path d="M0 300 L120 255 L230 285 L360 230 L470 280 L600 245 L720 290 L850 240 L980 275 L1100 250 L1200 270 L1200 420 L0 420 Z" fill="var(--mountain-mid)" />
      <rect fill="url(#landscape-mist)" height="140" width="1200" y="230" />
      <path d="M0 350 L150 320 L300 345 L460 315 L620 350 L780 325 L930 352 L1080 330 L1200 345 L1200 420 L0 420 Z" fill="var(--mountain-near)" />
      <rect fill="url(#landscape-mist)" height="90" opacity="0.8" width="1200" y="330" />
    </svg>
  )
}
