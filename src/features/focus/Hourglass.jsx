import { useEffect, useId, useRef, useState } from 'react'

// Glass outline: two bulbs meeting at a narrow neck around y = 170.
const glass = 'M60 27 C22 50 26 118 95 166 L95 174 C26 222 22 290 60 313 L140 313 C178 290 174 222 105 174 L105 166 C174 118 178 50 140 27 Z'
const topBulb = 'M60 27 C22 50 26 118 95 166 L105 166 C174 118 178 50 140 27 Z'
const bottomBulb = 'M95 174 C26 222 22 290 60 313 L140 313 C178 290 174 222 105 174 Z'

const neck = 168
const topFull = 64
const floor = 313

// Sand sits in the narrow lower part of the top bulb, so a little sand
// still reads as height; the exponents keep the drain looking even.
function topLevel(remaining) {
  return neck - (neck - topFull) * remaining ** 0.55
}

function mound(progress) {
  const peak = floor - 112 * progress ** 0.6
  const edge = Math.min(floor, peak + 26)
  return `M0 ${floor} L0 ${edge} C60 ${edge} 80 ${peak} 100 ${peak} C120 ${peak} 140 ${edge} 200 ${edge} L200 ${floor} Z`
}

export default function Hourglass({ progress, running, turn }) {
  const id = useId().replace(/:/g, '')
  const [turning, setTurning] = useState(false)
  const firstTurn = useRef(turn)
  const remaining = 1 - Math.min(1, Math.max(0, progress))
  const level = topLevel(remaining)
  const dip = running && remaining > 0 ? 5 : 0
  const peak = floor - 112 * (1 - remaining) ** 0.6

  // A new session turns the glass over, the way you would by hand.
  useEffect(() => {
    if (turn === firstTurn.current) return undefined
    firstTurn.current = turn
    setTurning(true)
    const timer = window.setTimeout(() => setTurning(false), 1100)
    return () => window.clearTimeout(timer)
  }, [turn])

  return (
    <svg className={`hourglass${running ? ' is-running' : ''}${turning ? ' is-turning' : ''}`} viewBox="0 0 200 340" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f4e2b6" />
          <stop offset=".45" stopColor="#cfa964" />
          <stop offset=".7" stopColor="#a47e40" />
          <stop offset="1" stopColor="#e2c48a" />
        </linearGradient>
        <linearGradient id={`${id}-collar`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#a47e40" />
          <stop offset=".35" stopColor="#f0dba8" />
          <stop offset=".65" stopColor="#c9a25e" />
          <stop offset="1" stopColor="#8f6c35" />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".26" />
          <stop offset=".22" stopColor="#fff" stopOpacity=".06" />
          <stop offset=".7" stopColor="#fff" stopOpacity=".03" />
          <stop offset="1" stopColor="#fff" stopOpacity=".18" />
        </linearGradient>
        <linearGradient id={`${id}-sand`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sand-1)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sand-2)' }} />
        </linearGradient>
        <clipPath id={`${id}-top`}><path d={topBulb} /></clipPath>
        <clipPath id={`${id}-bottom`}><path d={bottomBulb} /></clipPath>
        <filter id={`${id}-soft`} x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      <ellipse className="hourglass-shadow" cx="100" cy="333" rx="74" ry="5" filter={`url(#${id}-soft)`} />

      <g className="hourglass-body">
        <g clipPath={`url(#${id}-top)`}>
          {remaining > 0 && (
            <path d={`M0 ${level} Q100 ${level + dip * 2} 200 ${level} L200 ${neck + 8} L0 ${neck + 8} Z`} fill={`url(#${id}-sand)`} />
          )}
        </g>
        <g clipPath={`url(#${id}-bottom)`}>
          {remaining < 1 && <path d={mound(1 - remaining)} fill={`url(#${id}-sand)`} />}
        </g>
        {running && remaining > 0 && (
          <line className="hourglass-stream" x1="100" x2="100" y1={neck} y2={Math.min(floor, peak + 2)} />
        )}

        <path className="hourglass-glass" d={glass} fill={`url(#${id}-glass)`} />
        <path className="hourglass-shine" d="M52 44 C38 70 42 104 66 130" />
        <path className="hourglass-shine is-faint" d="M50 298 C38 272 42 238 64 216" />

        <rect x="52" y="22" width="96" height="6" rx="3" fill={`url(#${id}-collar)`} />
        <rect x="34" y="8" width="132" height="15" rx="7.5" fill={`url(#${id}-gold)`} />
        <ellipse cx="100" cy="9" rx="64" ry="3" fill="#fbf0d3" opacity=".55" />
        <rect x="52" y="312" width="96" height="6" rx="3" fill={`url(#${id}-collar)`} />
        <rect x="34" y="317" width="132" height="15" rx="7.5" fill={`url(#${id}-gold)`} />
      </g>
    </svg>
  )
}
