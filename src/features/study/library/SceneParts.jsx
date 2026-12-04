import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import Instanced from './Instanced.jsx'

// A scene described as plain lists of parts, one list per shape + material:
//   { box: [...], lit: [...], ... } where each part is
//   { position, scale, rotation?, color }
// Each list is one instanced draw call.

const kinds = {
  box: ['box', 'solid'],
  litBox: ['box', 'lit'],
  holoBox: ['box', 'holo'],
  insideRound: ['round', 'inside'],
  cylinder: ['cylinder', 'solid'],
  round: ['round', 'solid'],
  litRound: ['round', 'lit'],
  holoRound: ['round', 'holo'],
  cone: ['cone', 'solid'],
  hip: ['hip', 'solid'],
  gable: ['gable', 'solid'],
  dome: ['dome', 'solid'],
  insideDome: ['dome', 'inside'],
  litSphere: ['sphere', 'lit'],
  pool: ['disc', 'pool'],
  pane: ['pane', 'lit'],
}

export function Parts({ kit, parts }) {
  return Object.entries(parts).map(([kind, items]) => {
    const [shape, material] = kinds[kind] ?? []
    if (!shape || !items.length) return null
    return (
      <Instanced
        geometry={kit.geometries[shape]}
        items={items}
        key={kind}
        material={kit.materials[material]}
        renderOrder={material === 'pool' || material === 'holo' ? 2 : 0}
      />
    )
  })
}

const tint = new Color()

// Soft round glows that always face the camera (lamps, the floating book).
// items: [{ position, color, strength? }]; `size` is in world units.
export function Glows({ kit, items, size }) {
  const invalidate = useThree((state) => state.invalidate)
  const geometry = useMemo(() => {
    const next = new BufferGeometry()
    const positions = []
    const colors = []
    items.forEach((item) => {
      positions.push(...item.position)
      tint.set(item.color).multiplyScalar(item.strength ?? 1)
      colors.push(tint.r, tint.g, tint.b)
    })
    next.setAttribute('position', new Float32BufferAttribute(positions, 3))
    next.setAttribute('color', new Float32BufferAttribute(colors, 3))
    return next
  }, [items])
  useLayoutEffect(() => {
    invalidate()
    return () => geometry.dispose()
  }, [geometry, invalidate])
  const material = useMemo(() => {
    const next = kit.materials.spark.clone()
    next.size = size
    return next
  }, [kit, size])
  useLayoutEffect(() => () => material.dispose(), [material])
  if (!items.length) return null
  return <points geometry={geometry} material={material} renderOrder={3} />
}

// Shorthand used by the scene builders.
export const part = (position, scale, color, rotation) => (rotation ? { position, scale, color, rotation } : { position, scale, color })
