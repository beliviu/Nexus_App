import { useId } from 'react'
import { getSky } from '../scenery/sky.js'

// Landscapes painted behind the app, one per world. Every scene is drawn on a
// 1600 x 1000 canvas and cropped to cover the screen, so on a phone only the
// middle third (about x 570 to 1030) shows: the moon and main peaks sit there.
// The horizon is near y 640, leaving the upper half quiet for content.
// The sun and moon follow the clock: the sun crosses from 05:30 to 18:00, the
// moon through the night, each on an arc fitted to the part of the canvas the
// screen actually shows, so a phone sees the whole journey too.

const tints = {
  dawn: ['#f4a27e', 0.42],
  morning: ['#8cc0ec', 0.5],
  day: ['#9ccdf2', 0.62],
  dusk: ['#f08868', 0.42],
}

const looks = {
  lake: { moon: 'jade', sun: 'warm' },
  lunar: { moon: 'earth', sun: 'white', tint: false },
  meadow: { moon: 'crescent', sun: 'warm' },
  aurora: { moon: 'pale', sun: 'warm' },
  dusk: { moon: 'rose', sun: 'rose' },
}

export function placeBody(sky, aspect = 1.6) {
  const visible = Math.min(1600, 1000 * aspect)
  const margin = Math.min(120, visible * 0.14)
  const left = 800 - visible / 2 + margin
  return {
    x: left + sky.progress * (visible - margin * 2),
    y: 640 - sky.altitude * 500,
  }
}

function seeded(seed) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return value / 2147483647
  }
}

function Stars({ count, seed, maxY = 520, color = '#ffffff', opacity = 0.8 }) {
  const random = seeded(seed)
  const stars = Array.from({ length: count }, () => ({
    x: random() * 1600,
    y: random() ** 1.6 * maxY,
    r: 0.6 + random() * 1.3,
    o: 0.25 + random() * 0.75,
  }))
  return (
    <g className="world-stars" fill={color} opacity={opacity}>
      {stars.map((star, index) => <circle cx={star.x.toFixed(1)} cy={star.y.toFixed(1)} key={index} opacity={star.o.toFixed(2)} r={star.r.toFixed(2)} />)}
    </g>
  )
}

function pine(x, base, height) {
  const w = height * 0.24
  return `M${x} ${base - height} L${x + w * 0.55} ${base - height * 0.66} L${x + w * 0.3} ${base - height * 0.66} L${x + w * 0.85} ${base - height * 0.33} L${x + w * 0.45} ${base - height * 0.33} L${x + w} ${base} L${x - w} ${base} L${x - w * 0.45} ${base - height * 0.33} L${x - w * 0.85} ${base - height * 0.33} L${x - w * 0.3} ${base - height * 0.66} L${x - w * 0.55} ${base - height * 0.66} Z`
}

function PineRow({ from, to, base, min, max, gap, seed, fill }) {
  const random = seeded(seed)
  const paths = []
  for (let x = from; x < to; x += gap * (0.6 + random() * 0.8)) {
    paths.push(pine(x, base + random() * 10, min + random() * (max - min)))
  }
  return <path d={paths.join(' ')} fill={fill} />
}

function SkyTint({ p, phase }) {
  const tint = tints[phase]
  if (!tint) return null
  const [color, strength] = tint
  return (
    <>
      <defs>
        <linearGradient id={`${p}tint`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={strength * 0.55} />
          <stop offset="0.7" stopColor={color} stopOpacity={strength} />
        </linearGradient>
      </defs>
      <rect className="world-tint" fill={`url(#${p}tint)`} height="700" width="1600" />
    </>
  )
}

function Moon({ p, look }) {
  if (look === 'crescent') {
    return (
      <>
        <circle fill="#eef1f6" opacity="0.08" r="120" />
        <path d="M-5 -31 a 38 38 0 1 0 30 62 a 30 30 0 1 1 -30 -62 Z" fill="#eef1f6" opacity="0.92" transform="scale(1.3)" />
      </>
    )
  }
  if (look === 'earth') {
    return (
      <>
        <defs>
          <radialGradient id={`${p}earth`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#9fd0f2" />
            <stop offset="0.55" stopColor="#3f7fc0" />
            <stop offset="1" stopColor="#173a6a" />
          </radialGradient>
          <radialGradient id={`${p}earth-glow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.45" stopColor="#7fb6ea" stopOpacity="0.28" />
            <stop offset="1" stopColor="#7fb6ea" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${p}earth-disc`}><circle r="52" /></clipPath>
        </defs>
        <circle fill={`url(#${p}earth-glow)`} r="110" />
        <circle fill={`url(#${p}earth)`} r="52" />
        <g clipPath={`url(#${p}earth-disc)`}>
          <path d="M-30 -30 C -10 -40 6 -24 -4 -10 C -14 2 -30 -4 -38 -14 Z M8 6 C 26 0 40 14 32 30 C 22 44 6 34 4 22 Z" fill="#6fae7c" opacity="0.85" />
          <circle cx="26" cy="10" fill="#050a14" opacity="0.5" r="56" />
        </g>
      </>
    )
  }
  const tones = {
    jade: ['#e4f6f0', '#9fd6c8', '#6aa99c', '#c8efe4'],
    pale: ['#f6f8fc', '#cfd8ea', '#9aa8c4', '#cfdcf4'],
    rose: ['#fdeee8', '#f3c6c6', '#c98f9e', '#f6d0d2'],
  }[look]
  return (
    <>
      <defs>
        <radialGradient id={`${p}moon`} cx="0.38" cy="0.35" r="0.75">
          <stop offset="0" stopColor={tones[0]} />
          <stop offset="0.6" stopColor={tones[1]} />
          <stop offset="1" stopColor={tones[2]} />
        </radialGradient>
        <radialGradient id={`${p}moon-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={tones[3]} stopOpacity="0.32" />
          <stop offset="1" stopColor={tones[3]} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle fill={`url(#${p}moon-glow)`} r="220" />
      <circle fill={`url(#${p}moon)`} r="84" />
      <path d="M-26 -60 a 26 16 0 1 0 1 0 M26 40 a 14 9 0 1 0 1 0" fill={tones[2]} opacity="0.3" />
    </>
  )
}

function Sun({ p, look, phase }) {
  const low = phase === 'dawn' || phase === 'dusk'
  const tones = {
    warm: low ? ['#ffe2bc', '#ffa66e'] : ['#fff1c4', '#ffd57e'],
    white: ['#ffffff', '#dfe8ff'],
    rose: ['#fff1ea', '#f5b8b8'],
  }[look]
  return (
    <>
      <defs>
        <radialGradient id={`${p}sun-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={tones[1]} stopOpacity="0.75" />
          <stop offset="0.3" stopColor={tones[1]} stopOpacity="0.28" />
          <stop offset="1" stopColor={tones[1]} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle fill={`url(#${p}sun-glow)`} r="280" />
      <circle fill={tones[0]} opacity="0.88" r="56" />
    </>
  )
}

// The tint, then the sun or moon, drawn between a scene's sky and its land.
function Sky({ p, world, sky }) {
  const look = looks[world]
  return (
    <>
      {look.tint !== false && <SkyTint p={p} phase={sky.phase} />}
      <g className="world-body" transform={`translate(${sky.x.toFixed(1)} ${sky.y.toFixed(1)})`}>
        {sky.body === 'sun' ? <Sun look={look.sun} p={p} phase={sky.phase} /> : <Moon look={look.moon} p={p} />}
      </g>
    </>
  )
}

function Lake({ p, sky }) {
  const far = 'M0 600 L120 560 L240 585 L380 520 L470 548 L560 470 L650 530 L760 500 L860 420 L960 505 L1060 470 L1180 540 L1300 505 L1440 560 L1600 540 L1600 640 L0 640 Z'
  const mid = 'M0 615 L160 590 L300 612 L460 575 L600 610 L760 588 L900 615 L1080 582 L1240 612 L1420 590 L1600 610 L1600 640 L0 640 Z'
  return (
    <>
      <defs>
        <linearGradient id={`${p}lake-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2a3350" />
          <stop offset="0.45" stopColor="#6a6a96" />
          <stop offset="0.78" stopColor="#b391b8" />
          <stop offset="1" stopColor="#d9afc2" />
        </linearGradient>
        <linearGradient id={`${p}lake-water`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9a92b8" />
          <stop offset="0.35" stopColor="#56708a" />
          <stop offset="1" stopColor="#142530" />
        </linearGradient>
        <clipPath id={`${p}lake-water-clip`}><rect height="360" width="1600" y="640" /></clipPath>
      </defs>
      <rect fill={`url(#${p}lake-sky)`} height="640" width="1600" />
      <Stars count={70} maxY={380} seed={11} />
      <Sky p={p} sky={sky} world="lake" />
      <path d={far} fill="#7d84a8" />
      <path d="M860 420 L838 446 L852 444 L862 456 L874 444 L888 452 Z M560 470 L542 492 L556 489 L566 498 L578 488 Z" fill="#e9e3f2" opacity="0.6" />
      <path d={mid} fill="#5a6886" />
      <PineRow base={640} fill="#2f4752" from={0} gap={26} max={150} min={70} seed={5} to={520} />
      <PineRow base={640} fill="#2f4752" from={1180} gap={26} max={140} min={60} seed={8} to={1600} />
      <rect fill={`url(#${p}lake-water)`} height="360" width="1600" y="640" />
      <g clipPath={`url(#${p}lake-water-clip)`} opacity="0.28" transform="translate(0 1280) scale(1 -1)">
        <path d={far} fill="#7d84a8" />
        <path d={mid} fill="#5a6886" />
        <PineRow base={640} fill="#2f4752" from={0} gap={26} max={150} min={70} seed={5} to={520} />
        <PineRow base={640} fill="#2f4752" from={1180} gap={26} max={140} min={60} seed={8} to={1600} />
      </g>
      <g className="world-body-x" fill={sky.body === 'sun' ? '#fff1d6' : '#d6f2ea'} opacity={(0.2 + sky.altitude * 0.4).toFixed(2)}>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <rect height="3" key={index} rx="1.5" width={150 - index * 16} x={(sky.x - (150 - index * 16) / 2).toFixed(1)} y={668 + index * 22} />
        ))}
      </g>
      <path d="M0 640 H1600" stroke="#e8dff0" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M1060 1000 C 1160 930 1320 900 1600 892 L1600 1000 Z" fill="#0f1c24" />
      <path d="M0 1000 L0 900 C 150 912 300 950 420 1000 Z" fill="#0f1c24" />
    </>
  )
}

function Lunar({ p, sky }) {
  const random = seeded(29)
  const craters = Array.from({ length: 26 }, () => {
    const angle = random() * Math.PI * 2
    const distance = Math.sqrt(random()) * 640
    return { x: 800 + Math.cos(angle) * distance, y: 1420 + Math.sin(angle) * distance * 0.95, r: 12 + random() ** 2 * 70 }
  }).filter((crater) => crater.y > 690)
  return (
    <>
      <defs>
        <linearGradient id={`${p}lunar-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#07090f" />
          <stop offset="0.6" stopColor="#121826" />
          <stop offset="1" stopColor="#1f2738" />
        </linearGradient>
        <radialGradient id={`${p}lunar-surface`} cx="0.42" cy="0.18" r="0.7">
          <stop offset="0" stopColor="#e3e6ea" />
          <stop offset="0.45" stopColor="#a8adb6" />
          <stop offset="1" stopColor="#4b505a" />
        </radialGradient>
        <radialGradient id={`${p}lunar-halo`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.82" stopColor="#b8cbea" stopOpacity="0.22" />
          <stop offset="1" stopColor="#b8cbea" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${p}lunar-disc`}><circle cx="800" cy="1420" r="760" /></clipPath>
      </defs>
      <rect fill={`url(#${p}lunar-sky)`} height="1000" width="1600" />
      <Stars count={140} maxY={720} seed={3} />
      <Sky p={p} sky={sky} world="lunar" />
      <circle cx="800" cy="1420" fill={`url(#${p}lunar-halo)`} r="900" />
      <circle cx="800" cy="1420" fill={`url(#${p}lunar-surface)`} r="760" />
      <g clipPath={`url(#${p}lunar-disc)`}>
        <path d="M300 860 C 420 800 560 820 640 880 C 700 930 620 990 520 1000 L260 1000 C 230 950 240 900 300 860 Z" fill="#7d838d" opacity="0.45" />
        <path d="M960 760 C 1080 730 1200 770 1240 840 C 1270 900 1180 940 1080 930 C 990 920 900 860 960 760 Z" fill="#7d838d" opacity="0.4" />
        {craters.map((crater, index) => (
          <g key={index}>
            <circle cx={crater.x.toFixed(0)} cy={crater.y.toFixed(0)} fill="#5c616b" opacity="0.38" r={crater.r.toFixed(0)} />
            <circle cx={(crater.x + crater.r * 0.18).toFixed(0)} cy={(crater.y + crater.r * 0.2).toFixed(0)} fill="#d7dbe1" opacity="0.18" r={(crater.r * 0.82).toFixed(0)} />
          </g>
        ))}
        <rect fill="#05070c" height="800" opacity="0.38" width="1600" y="1000" />
      </g>
    </>
  )
}

function Meadow({ p, sky }) {
  return (
    <>
      <defs>
        <linearGradient id={`${p}meadow-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#24314d" />
          <stop offset="0.55" stopColor="#5c7395" />
          <stop offset="1" stopColor="#b9b4b8" />
        </linearGradient>
        <linearGradient id={`${p}meadow-rock`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#566078" />
          <stop offset="0.5" stopColor="#737c92" />
          <stop offset="1" stopColor="#465068" />
        </linearGradient>
        <linearGradient id={`${p}meadow-grass`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4d6b56" />
          <stop offset="1" stopColor="#1d2f25" />
        </linearGradient>
      </defs>
      <rect fill={`url(#${p}meadow-sky)`} height="1000" width="1600" />
      <Stars count={40} maxY={300} opacity={0.6} seed={17} />
      <Sky p={p} sky={sky} world="meadow" />
      <path d="M0 640 L180 560 L300 590 L420 520 L520 380 L560 400 L600 300 L650 360 L700 280 L760 350 L820 250 L880 330 L930 300 L1000 420 L1080 400 L1160 500 L1300 540 L1460 520 L1600 570 L1600 700 L0 700 Z" fill={`url(#${p}meadow-rock)`} />
      <path d="M600 300 L585 380 L620 330 Z M820 250 L800 340 L845 300 Z M700 280 L690 350 L720 320 Z" fill="#c9cfdc" opacity="0.5" />
      <path d="M0 660 C 200 610 380 640 560 620 C 760 598 960 640 1160 610 C 1340 586 1480 610 1600 600 L1600 1000 L0 1000 Z" fill="#5e7d68" />
      <path d="M0 740 C 260 690 520 740 800 708 C 1060 680 1320 720 1600 690 L1600 1000 L0 1000 Z" fill={`url(#${p}meadow-grass)`} />
      <path d="M790 708 C 760 760 860 800 800 860 C 750 910 640 950 600 1000 L760 1000 C 800 950 900 900 920 850 C 950 790 840 760 820 708 Z" fill="#a7a991" opacity="0.55" />
      <path d="M0 880 C 300 840 520 900 760 880 C 1040 856 1300 900 1600 860 L1600 1000 L0 1000 Z" fill="#15241c" />
    </>
  )
}

function Aurora({ p, sky }) {
  return (
    <>
      <defs>
        <linearGradient id={`${p}aurora-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#040817" />
          <stop offset="0.55" stopColor="#0d1d40" />
          <stop offset="1" stopColor="#1a3558" />
        </linearGradient>
        <linearGradient id={`${p}aurora-band`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8a7cf0" stopOpacity="0" />
          <stop offset="0.45" stopColor="#5fe0b4" stopOpacity="0.55" />
          <stop offset="1" stopColor="#5fe0b4" stopOpacity="0" />
        </linearGradient>
        <filter height="2" id={`${p}aurora-soft`} width="1.4" x="-0.2" y="-0.5"><feGaussianBlur stdDeviation="22" /></filter>
        <linearGradient id={`${p}aurora-snow`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d3def0" />
          <stop offset="0.4" stopColor="#6f82a6" />
          <stop offset="1" stopColor="#2a3a5c" />
        </linearGradient>
        <clipPath id={`${p}aurora-water-clip`}><rect height="360" width="1600" y="660" /></clipPath>
      </defs>
      <rect fill={`url(#${p}aurora-sky)`} height="1000" width="1600" />
      <Stars count={120} maxY={600} seed={41} />
      <Sky p={p} sky={sky} world="aurora" />
      <g className="world-aurora" filter={`url(#${p}aurora-soft)`}>
        <path d="M-100 330 C 200 180 420 380 700 250 C 960 130 1160 300 1700 160 L1700 330 C 1180 470 960 300 700 420 C 420 540 200 350 -100 500 Z" fill={`url(#${p}aurora-band)`} />
        <path d="M300 170 C 520 90 760 200 980 120 C 1160 60 1340 120 1500 80 L1500 170 C 1340 210 1160 150 980 210 C 760 290 520 180 300 260 Z" fill={`url(#${p}aurora-band)`} opacity="0.6" />
      </g>
      <path d="M0 660 L140 600 L260 620 L420 500 L520 560 L640 430 L760 520 L860 470 L1000 560 L1120 480 L1260 590 L1400 560 L1600 620 L1600 680 L0 680 Z" fill={`url(#${p}aurora-snow)`} />
      <rect fill="#0d1a30" height="340" width="1600" y="660" />
      <g clipPath={`url(#${p}aurora-water-clip)`} opacity="0.22" transform="translate(0 1320) scale(1 -1)">
        <path d="M-100 330 C 200 180 420 380 700 250 C 960 130 1160 300 1700 160 L1700 330 C 1180 470 960 300 700 420 C 420 540 200 350 -100 500 Z" fill="#5fe0b4" filter={`url(#${p}aurora-soft)`} />
        <path d="M0 660 L140 600 L260 620 L420 500 L520 560 L640 430 L760 520 L860 470 L1000 560 L1120 480 L1260 590 L1400 560 L1600 620 L1600 680 L0 680 Z" fill="#6f82a6" />
      </g>
      <PineRow base={1000} fill="#050c18" from={-20} gap={30} max={300} min={150} seed={13} to={480} />
      <PineRow base={1000} fill="#050c18" from={1160} gap={30} max={320} min={150} seed={19} to={1640} />
      <path d="M0 960 C 400 930 1200 930 1600 960 L1600 1000 L0 1000 Z" fill="#050c18" />
    </>
  )
}

function Dusk({ p, sky }) {
  const ridges = [
    ['M0 610 C 200 560 360 600 520 570 C 700 536 860 590 1040 560 C 1220 530 1400 580 1600 556 L1600 1000 L0 1000 Z', '#6a4683'],
    ['M0 680 C 240 630 420 690 640 650 C 860 612 1060 676 1260 640 C 1420 612 1520 640 1600 630 L1600 1000 L0 1000 Z', '#4a3166'],
    ['M0 770 C 200 730 460 780 700 748 C 980 712 1200 770 1600 730 L1600 1000 L0 1000 Z', '#2f2048'],
    ['M0 880 C 300 846 640 892 900 868 C 1180 842 1400 880 1600 860 L1600 1000 L0 1000 Z', '#1a1129'],
  ]
  return (
    <>
      <defs>
        <linearGradient id={`${p}dusk-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#150f27" />
          <stop offset="0.4" stopColor="#3e2a5c" />
          <stop offset="0.7" stopColor="#8e5a8e" />
          <stop offset="0.9" stopColor="#d79aa4" />
        </linearGradient>
      </defs>
      <rect fill={`url(#${p}dusk-sky)`} height="1000" width="1600" />
      <Stars count={60} maxY={320} opacity={0.7} seed={23} />
      <Sky p={p} sky={sky} world="dusk" />
      {ridges.map(([d, fill]) => <path d={d} fill={fill} key={fill} />)}
    </>
  )
}

const scenes = { lake: Lake, lunar: Lunar, meadow: Meadow, aurora: Aurora, dusk: Dusk }

export default function WorldScene({ world, className = '', now, aspect = 1.6 }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '')
  const Scene = scenes[world]
  if (!Scene) return null
  const sky = getSky(now ?? new Date())
  const placed = { ...sky, ...placeBody(sky, aspect) }
  return (
    <svg aria-hidden="true" className={`world-scene ${className}`} data-phase={sky.phase} focusable="false" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1600 1000">
      <Scene p={p} sky={placed} />
    </svg>
  )
}
