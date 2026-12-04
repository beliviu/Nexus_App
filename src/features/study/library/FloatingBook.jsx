import { useEffect, useMemo } from 'react'
import { AdditiveBlending, MeshBasicMaterial, TorusGeometry } from 'three'
import { hash } from './libraryLayout.js'
import { Glows } from './SceneParts.jsx'

// The library's sign: an open book of light, floating over a plinth. Still on
// purpose (no frame loop needed), with a soft halo and a few motes of light.

const pages = [-1, 1].map((side) => ({
  position: [side * 0.49, 0.13, 0],
  rotation: [0, 0, side * 0.27],
}))

export default function FloatingBook({ kit, position, scale = 1, tilt = 0.6, color, glow }) {
  const materials = useMemo(() => ({
    page: new MeshBasicMaterial({ color }),
    cover: new MeshBasicMaterial({ color: glow }),
    ring: new MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }),
  }), [color, glow])
  const ring = useMemo(() => {
    const geometry = new TorusGeometry(1.25, 0.03, 4, 40)
    geometry.rotateX(Math.PI / 2)
    return geometry
  }, [])
  useEffect(() => () => {
    Object.values(materials).forEach((material) => material.dispose())
    ring.dispose()
  }, [materials, ring])

  const motes = useMemo(() => Array.from({ length: 9 }, (_, index) => {
    const angle = hash(`mote${index}`) * Math.PI * 2
    const radius = (0.7 + hash(`mote${index}`, 1) * 0.9) * scale
    return {
      position: [position[0] + Math.sin(angle) * radius, position[1] + (hash(`mote${index}`, 2) - 0.2) * 1.6 * scale, position[2] + Math.cos(angle) * radius],
      color: glow,
      strength: 0.7,
    }
  }), [glow, position, scale])

  const halo = useMemo(() => [{ position, color: glow, strength: 1 }], [glow, position])

  return (
    <>
      <group position={position} scale={scale}>
        <group rotation={[tilt, 0, 0]}>
          {pages.map((page, index) => (
            <group key={index} position={page.position} rotation={page.rotation}>
              <mesh geometry={kit.geometries.box} material={materials.page} scale={[0.98, 0.06, 1.3]} />
              <mesh geometry={kit.geometries.box} material={materials.cover} position={[0, -0.06, 0]} scale={[1.02, 0.05, 1.36]} />
              {/* A few lines of text on each page. */}
              {[0.4, 0.18, -0.04, -0.26, -0.48].map((z) => (
                <mesh geometry={kit.geometries.box} key={z} material={materials.cover} position={[0, 0.035, z]} scale={[0.66, 0.01, 0.05]} />
              ))}
            </group>
          ))}
        </group>
        <mesh geometry={ring} material={materials.ring} position={[0, -0.9, 0]} renderOrder={2} />
        <mesh geometry={ring} material={materials.ring} position={[0, -0.55, 0]} renderOrder={2} scale={0.7} />
      </group>
      <Glows items={halo} kit={kit} size={6 * scale} />
      <Glows items={motes} kit={kit} size={0.45 * scale} />
    </>
  )
}
