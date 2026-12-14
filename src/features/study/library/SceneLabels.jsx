import { useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'

// A handful of HTML labels over the canvas (the library, the shelves, the
// chapters of the shelf in view). They are plain DOM nodes in the page's
// React tree; the projector inside the canvas only moves them, once per
// rendered frame. No font files, no text meshes, nothing to do while idle.

const point = new Vector3()
const sizes = new WeakMap()
const edge = 8
const placed = []

// anchors: [{ id, position: [x,y,z], className, content, priority? }]
export function LabelProjector({ anchors, elements }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  // New labels need one frame to find their place.
  useLayoutEffect(() => invalidate(), [anchors, invalidate])

  useFrame(() => {
    const spots = []
    anchors.forEach((anchor) => {
      const element = elements.get(anchor.id)
      if (!element) return
      point.set(anchor.position[0], anchor.position[1], anchor.position[2]).project(camera)
      const visible = point.z < 1 && Math.abs(point.x) < 1.1 && point.y < 1.05 && point.y > -1
      if (!visible) {
        element.style.visibility = 'hidden'
        return
      }
      // Measured once: labels rarely change size.
      if (!sizes.has(element)) sizes.set(element, [element.offsetWidth, element.offsetHeight])
      const [width, height] = sizes.get(element)
      // Keep the whole label on screen.
      const x = Math.min(Math.max(((point.x + 1) / 2) * size.width, width / 2 + edge), size.width - width / 2 - edge)
      const y = ((1 - point.y) / 2) * size.height
      spots.push({ element, x, y, width, height, depth: point.z, priority: anchor.priority ?? 0 })
    })
    // Higher priority, then nearest first; a label that would overlap one
    // placed before it stays hidden.
    spots.sort((a, b) => b.priority - a.priority || a.depth - b.depth)
    placed.length = 0
    spots.forEach((spot) => {
      const clash = placed.some((other) => Math.abs(other.x - spot.x) * 2 < other.width + spot.width + 4
        && Math.abs(other.y - spot.y) * 2 < other.height + spot.height + 2)
      spot.element.style.visibility = clash ? 'hidden' : 'visible'
      if (clash) return
      placed.push(spot)
      spot.element.style.transform = `translate3d(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px, 0) translate(-50%, -100%)`
    })
  })
  return null
}

// Labels are for the eye only: they let every touch through to the scene, so
// a drag that starts on a label still orbits and a tap lands on what is under
// it. The lists under the scene are the accessible way to the same places.
export function LabelLayer({ anchors, elements }) {
  const register = (id) => (element) => {
    if (element) elements.set(id, element)
    else elements.delete(id)
  }
  return (
    <div aria-hidden="true" className="library-labels">
      {anchors.map((anchor) => (
        <span className={`library-label ${anchor.className ?? ''}`} key={anchor.id} ref={register(anchor.id)}>
          {anchor.content}
        </span>
      ))}
    </div>
  )
}
