import { useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Color, Object3D } from 'three'

// Taps that moved more than this many pixels were drags (orbiting), not taps.
export const tapSlop = 10

const dummy = new Object3D()
const tint = new Color()

// Many copies of one shape in a single draw call.
// items: [{ position: [x,y,z], scale?: number | [x,y,z], rotation?: [x,y,z], color?: string | Color }]
// onTap(item, event) fires for real taps only (not the end of a drag).
export default function Instanced({ geometry, material, items, onTap, renderOrder = 0 }) {
  const ref = useRef(null)
  const invalidate = useThree((state) => state.invalidate)
  const count = items.length

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    items.forEach((item, index) => {
      dummy.position.set(item.position[0], item.position[1], item.position[2])
      const rotation = item.rotation ?? [0, 0, 0]
      dummy.rotation.set(rotation[0], rotation[1], rotation[2])
      const scale = item.scale ?? 1
      if (Array.isArray(scale)) dummy.scale.set(scale[0], scale[1], scale[2])
      else dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
      if (item.color) mesh.setColorAt(index, tint.set(item.color))
    })
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // Culling and tap detection use these bounds, so refresh them with the matrices.
    mesh.computeBoundingSphere()
    mesh.computeBoundingBox()
    invalidate()
  }, [count, invalidate, items])

  if (!count) return null

  const handleClick = onTap
    ? (event) => {
      if (event.delta > tapSlop || event.instanceId === undefined) return
      event.stopPropagation()
      onTap(items[event.instanceId], event)
    }
    : undefined

  return (
    <instancedMesh
      args={[geometry, material, count]}
      // The geometry and material are shared, so unmounting must not dispose them.
      dispose={null}
      key={count}
      onClick={handleClick}
      ref={ref}
      renderOrder={renderOrder}
    />
  )
}
