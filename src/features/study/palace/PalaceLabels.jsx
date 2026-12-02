import { useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'

// A handful of HTML labels over the canvas (buildings, rooms, the selected
// object). They are plain DOM nodes in the page's React tree; the projector
// inside the canvas only moves them, once per rendered frame. No font files,
// no text meshes, and nothing to do while the scene is idle.

const point = new Vector3()
const widths = new WeakMap()
const edge = 8

export function LabelProjector({ anchors, elements }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  // New labels need one frame to find their place.
  useLayoutEffect(() => invalidate(), [anchors, invalidate])

  useFrame(() => {
    anchors.forEach((anchor) => {
      const element = elements.get(anchor.id)
      if (!element) return
      point.set(anchor.position[0], anchor.position[1], anchor.position[2]).project(camera)
      const visible = point.z < 1 && Math.abs(point.x) < 1.15 && Math.abs(point.y) < 1.15
      element.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) return
      // Keep the whole label on screen: measured once, labels rarely change size.
      if (!widths.has(element)) widths.set(element, element.offsetWidth)
      const half = widths.get(element) / 2
      const x = Math.min(Math.max(((point.x + 1) / 2) * size.width, half + edge), size.width - half - edge)
      const y = ((1 - point.y) / 2) * size.height
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
      // Nearer labels sit on top of farther ones.
      element.style.zIndex = String(Math.round((1 - point.z) * 1000))
    })
  })
  return null
}

// Labels are for the eye only: they let every touch through to the scene, so
// a drag that starts on a label still orbits and a tap on a label lands on the
// building or room under it. The strip under the scene is the accessible list.
export function LabelLayer({ anchors, elements }) {
  const register = (id) => (element) => {
    if (element) elements.set(id, element)
    else elements.delete(id)
  }
  return (
    <div aria-hidden="true" className="palace-labels">
      {anchors.map((anchor) => {
        if (anchor.kind === 'building') {
          const { building } = anchor
          return (
            <span className="palace-label is-building" key={anchor.id} ref={register(anchor.id)}>
              <i className={`palace-dot study-tone-${building.color}`} />
              <span>{building.title}</span>
              {building.needsReview > 0 && <small className="palace-label-review">{building.needsReview} to review</small>}
            </span>
          )
        }
        if (anchor.kind === 'room') {
          return (
            <span className={`palace-label is-room${anchor.quiet ? ' is-quiet' : ''}`} key={anchor.id} ref={register(anchor.id)}>
              <span>{anchor.room.title}</span>
              <small>{anchor.room.objects.length}</small>
            </span>
          )
        }
        return (
          <span className="palace-label is-object" key={anchor.id} ref={register(anchor.id)}>
            <span>{anchor.object.title}</span>
          </span>
        )
      })}
    </div>
  )
}
