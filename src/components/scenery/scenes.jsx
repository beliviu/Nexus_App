// Each scene is the land only, drawn on a 1200 x 240 canvas anchored to the
// bottom. Sky, sun, and moon sit behind it. Narrow screens show the middle.

function range(count, step, start = 0) {
  return Array.from({ length: count }, (_, index) => start + index * step)
}

function Mountains() {
  return (
    <>
      <g transform="translate(0 26)">
      <path d="M0 130 L140 70 L260 105 L390 30 L520 95 L640 65 L760 95 L880 8 L1000 52 L1200 100 L1200 240 L0 240 Z" fill="#8e88a6" />
      <path d="M880 8 L852 32 L868 29 L880 38 L893 28 L910 34 Z M390 30 L368 46 L382 44 L392 52 L402 43 L416 49 Z" fill="#f5f2f9" opacity="0.8" />
      <path d="M0 165 L120 122 L230 150 L360 98 L470 145 L600 112 L720 158 L850 110 L980 145 L1100 120 L1200 140 L1200 240 L0 240 Z" fill="#aca5c0" />
      </g>
      <path d="M0 200 L150 170 L300 196 L460 165 L620 200 L780 175 L930 202 L1080 180 L1200 195 L1200 240 L0 240 Z" fill="#7f9c8c" />
      <path d="M0 220 Q300 195 600 218 T1200 212 L1200 240 L0 240 Z" fill="#5f8272" />
    </>
  )
}

function Palm({ x, y, scale = 1, flip = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path d="M0 0 C 6 -34 4 -66 18 -96" fill="none" stroke="#8a6248" strokeLinecap="round" strokeWidth="9" />
      {[
        'M18 -96 C -6 -122 -40 -112 -52 -90 C -28 -102 -4 -100 18 -96',
        'M18 -96 C 2 -132 -24 -138 -42 -128 C -16 -126 4 -114 18 -96',
        'M18 -96 C 30 -132 60 -136 78 -122 C 52 -124 34 -112 18 -96',
        'M18 -96 C 48 -116 76 -102 82 -80 C 62 -96 40 -100 18 -96',
        'M18 -96 C 30 -118 28 -142 12 -154 C 18 -134 14 -114 18 -96',
      ].map((leaf) => <path d={leaf} fill="#3f8a63" key={leaf} />)}
      <circle cx="14" cy="-91" fill="#6d4a33" r="5" />
      <circle cx="24" cy="-90" fill="#6d4a33" r="5" />
    </g>
  )
}

function Beach() {
  return (
    <>
      <path d="M840 96 Q 900 62 975 96 Z" fill="#6d8f9d" />
      <rect fill="#4f9fc4" height="144" width="1200" y="96" />
      <rect fill="#6fb8d4" height="22" width="1200" y="96" opacity="0.7" />
      {range(9, 140, 40).map((x, index) => (
        <path d={`M${x} ${128 + (index % 3) * 16} q 18 -7 36 0 t 36 0`} fill="none" key={x} opacity="0.7" stroke="#e8f7fb" strokeLinecap="round" strokeWidth="3" />
      ))}
      <path d="M520 130 L520 96 L548 124 Z" fill="#f7f4ef" />
      <path d="M500 132 L552 132 L542 142 L510 142 Z" fill="#a96a52" />
      <path d="M0 186 C 200 160 360 210 600 192 S 980 166 1200 188 L1200 240 L0 240 Z" fill="#f4e3c1" />
      <path d="M0 214 C 240 196 480 230 760 214 S 1060 206 1200 218 L1200 240 L0 240 Z" fill="#e8cf9f" />
      <Palm x={690} y={212} />
      <Palm flip scale={0.75} x={760} y={222} />
      <Palm scale={0.9} x={150} y={210} />
      <g transform="translate(450 208)">
        <path d="M-30 0 Q 0 -34 30 0 Z" fill="#d97b6c" />
        <path d="M-10 0 Q 0 -34 10 0 Z" fill="#f7efe4" />
        <path d="M0 -2 L6 24" stroke="#8a6248" strokeWidth="3" />
      </g>
    </>
  )
}

function Pine({ x, y, height, fill }) {
  const half = height * 0.28
  return (
    <path
      d={`M${x} ${y - height} L${x + half * 0.7} ${y - height * 0.62} L${x + half * 0.35} ${y - height * 0.62} L${x + half} ${y - height * 0.24} L${x + half * 0.5} ${y - height * 0.24} L${x + half * 1.15} ${y} L${x - half * 1.15} ${y} L${x - half * 0.5} ${y - height * 0.24} L${x - half} ${y - height * 0.24} L${x - half * 0.35} ${y - height * 0.62} L${x - half * 0.7} ${y - height * 0.62} Z`}
      fill={fill}
    />
  )
}

function Forest() {
  return (
    <>
      <path d="M0 110 Q 200 60 420 105 T 820 90 T 1200 100 L1200 240 L0 240 Z" fill="#93ab9f" />
      {range(34, 37, 4).map((x, index) => <Pine fill="#6f9482" height={54 + (index % 4) * 11} key={x} x={x} y={150 + (index % 3) * 6} />)}
      <path d="M0 150 Q 300 125 600 152 T 1200 145 L1200 240 L0 240 Z" fill="#6f9482" />
      {range(24, 53, 12).map((x, index) => <Pine fill="#477260" height={74 + ((index * 3) % 5) * 12} key={x} x={x} y={196 + (index % 2) * 8} />)}
      <path d="M0 192 Q 260 176 520 198 T 1200 190 L1200 240 L0 240 Z" fill="#477260" />
      {[20, 96, 210, 300, 880, 975, 1070, 1160, 470, 745].map((x, index) => (
        <Pine fill="#2f5446" height={index > 7 ? 76 : 100 + (index % 3) * 18} key={x} x={x} y={238} />
      ))}
      <path d="M0 226 Q 300 214 600 232 T 1200 224 L1200 240 L0 240 Z" fill="#2f5446" />
    </>
  )
}

function Tree({ x, y, size = 1, fill = '#5e9a6a' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-5 0 L-3 -36 L3 -36 L5 0 Z" fill="#8a6248" />
      <circle cx="0" cy="-56" fill={fill} r="26" />
      <circle cx="-18" cy="-44" fill={fill} r="18" />
      <circle cx="18" cy="-44" fill={fill} r="18" />
    </g>
  )
}

function Garden() {
  const flowerColors = ['#e98ca4', '#f2c85b', '#a99ce6', '#f6f1ea']
  return (
    <>
      <path d="M0 120 Q 250 62 520 118 T 1200 96 L1200 240 L0 240 Z" fill="#b9d6a8" />
      <Tree fill="#7fb07c" size={0.7} x={330} y={116} />
      <Tree fill="#8cba7f" size={0.55} x={890} y={110} />
      <path d="M0 158 Q 300 112 640 160 T 1200 146 L1200 240 L0 240 Z" fill="#96c389" />
      <Tree size={1.15} x={180} y={178} />
      <Tree fill="#e7a3b6" size={0.95} x={720} y={170} />
      <Tree fill="#6aa772" size={1.05} x={1040} y={180} />
      <path d="M0 192 Q 300 168 600 196 T 1200 184 L1200 240 L0 240 Z" fill="#78ac6e" />
      <path d="M585 190 C 570 205 640 215 600 240 L 690 240 C 665 218 610 205 605 190 Z" fill="#e9d9b8" />
      {range(26, 18, 330).filter((x) => x < 560 || x > 660).map((x) => (
        <path d={`M${x} 214 L${x} 190 L${x + 4} 185 L${x + 8} 190 L${x + 8} 214 Z`} fill="#f4efe6" key={x} />
      ))}
      <path d="M328 197 H 560 M 668 197 H 798" stroke="#e2dacb" strokeWidth="4" />
      {range(54, 23, 8).map((x, index) => {
        const y = 214 + ((index * 7) % 22)
        return (
          <g key={x}>
            <path d={`M${x} ${y} v 10`} stroke="#4f8a55" strokeWidth="2" />
            <circle cx={x} cy={y} fill={flowerColors[index % flowerColors.length]} r="5" />
            <circle cx={x} cy={y} fill="#f7e08a" r="1.8" />
          </g>
        )
      })}
    </>
  )
}

function RiceField() {
  const terraces = [
    ['M0 128 Q 300 100 620 130 T 1200 118', '#b7d284'],
    ['M0 150 Q 320 124 640 154 T 1200 138', '#9cc46f'],
    ['M0 174 Q 340 146 660 180 T 1200 162', '#84b35f'],
    ['M0 200 Q 360 172 700 208 T 1200 188', '#6da052'],
    ['M0 226 Q 380 204 720 232 T 1200 216', '#598b46'],
  ]
  return (
    <>
      <g transform="translate(0 24)">
      <path d="M180 140 L 430 26 Q 450 16 470 28 L 700 140 Z" fill="#8f9cb4" />
      <path d="M700 140 L 900 56 L 1120 140 Z" fill="#a7b3c6" />
      </g>
      <path d="M0 112 Q 200 88 420 116 T 860 108 T 1200 104 L1200 240 L0 240 Z" fill="#7da375" />
      {terraces.map(([curve, fill]) => (
        <g key={fill}>
          <path d={`${curve} L1200 240 L0 240 Z`} fill={fill} />
          <path d={curve} fill="none" opacity="0.55" stroke="#dcebb4" strokeWidth="2.5" />
        </g>
      ))}
      <g transform="translate(715 166)">
        <path d="M-26 0 V -24 H 26 V 0 Z" fill="#c79a6b" />
        <path d="M-36 -22 L 0 -50 L 36 -22 Z" fill="#8c5d45" />
        <path d="M-7 0 V -15 H 7 V 0 Z" fill="#6d4a33" />
      </g>
      <Palm scale={0.8} x={470} y={168} />
      <Palm flip scale={0.65} x={1010} y={150} />
      {range(40, 31, 12).map((x, index) => (
        <path d={`M${x} ${232 + (index % 3) * 3} l -4 -9 m 4 9 l 1 -11 m -1 11 l 5 -8`} fill="none" key={x} stroke="#b9d67f" strokeLinecap="round" strokeWidth="1.8" />
      ))}
    </>
  )
}

export const scenes = [
  { id: 'mountain', label: 'Mountain', Land: Mountains },
  { id: 'beach', label: 'Beach', Land: Beach },
  { id: 'forest', label: 'Forest', Land: Forest },
  { id: 'garden', label: 'Garden', Land: Garden },
  { id: 'ricefield', label: 'Rice field', Land: RiceField },
]
