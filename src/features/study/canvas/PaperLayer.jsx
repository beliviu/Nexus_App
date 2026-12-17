import { useId } from 'react'
import { Background, BackgroundVariant, useViewport } from '@xyflow/react'

const lineGap = 32
const marginAt = -72

// Ruled lines that move and scale with the sheet. They are drawn inside the
// flow container so they follow every pan and zoom without re-rendering blocks.
function LinedPaper() {
  const { x, y, zoom } = useViewport()
  const id = `canvas-lines-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg aria-hidden="true" className="canvas-paper-lines">
      <defs>
        <pattern height={lineGap} id={id} patternTransform={`translate(${x} ${y}) scale(${zoom})`} patternUnits="userSpaceOnUse" width={lineGap * 2}>
          <line className="canvas-rule" x1="0" x2={lineGap * 2} y1={lineGap - 0.5} y2={lineGap - 0.5} />
        </pattern>
      </defs>
      <rect fill={`url(#${id})`} height="100%" width="100%" />
      <line className="canvas-margin" x1={x + marginAt * zoom} x2={x + marginAt * zoom} y1="0" y2="100%" />
    </svg>
  )
}

export default function PaperLayer({ paper }) {
  if (paper === 'lined') return <LinedPaper />
  if (paper === 'hvs') return null
  return <Background className="canvas-dots" gap={24} size={1.4} variant={BackgroundVariant.Dots} />
}
