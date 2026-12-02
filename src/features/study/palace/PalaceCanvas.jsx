import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { focusFor } from '../utils/palaceModel.js'
import CameraRig, { fitDistance } from './CameraRig.jsx'
import PalaceInterior from './PalaceInterior.jsx'
import { LabelLayer, LabelProjector } from './PalaceLabels.jsx'
import { ClosedBuildings, Ground, Trees } from './PalaceWorld.jsx'
import { usePalaceAssets } from './palaceAssets.js'
import { labelAnchors } from './palaceLayout.js'
import { readPalette } from './palaceTheme.js'

// The 3D part of the Mind Palace. Loaded on its own (React.lazy) so three.js
// stays out of the app bundle until someone opens the palace.
//
// Light on purpose: renders only when something changes (frameloop="demand"),
// no shadows, no post-processing, no downloaded textures, fonts or HDRs.

const angles = {
  world: { polar: 0.95, azimuth: 0.45 },
  building: { polar: 0.84, azimuth: 0.28 },
  room: { polar: 0.7, azimuth: 0.16 },
}

// Camera framing for each place. Built on focusFor; the UI adds what only it
// knows: the world is framed around the buildings (not the origin), an open
// building is looked at from floor level (its roof is off), and a room is
// framed around its objects rather than its walls, so they are big enough to tap.
function frameFor(palace, building, room) {
  if (!building) {
    const xs = palace.buildings.flatMap((item) => [item.position[0] - item.width / 2, item.position[0] + item.width / 2])
    const zs = palace.buildings.flatMap((item) => [item.position[2] - item.depth / 2, item.position[2] + item.depth / 2])
    const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2
    return {
      target: [(Math.max(...xs) + Math.min(...xs)) / 2, 0, (Math.max(...zs) + Math.min(...zs)) / 2],
      distance: Math.max(24, half * 2.5),
    }
  }
  const focus = focusFor(palace, building.id, room?.id ?? null)
  if (!room) return { target: [focus.target[0], 0.6, focus.target[2]], distance: focus.distance * 0.85 }
  const reach = room.objects.length
    ? Math.max(...room.objects.map((object) => Math.max(Math.abs(object.position[0]), Math.abs(object.position[2])))) + 1.8
    : room.size / 2
  // Objects across the screen, and on a wide screen the room's walls too.
  return { target: focus.target, distance: 9, span: [reach * 1.15, Math.max(reach, room.size * 0.45)] }
}

function CameraFar({ far }) {
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    camera.far = far
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, far, invalidate])
  return null
}

// Phones drop the WebGL context to save memory; tell the page so it can offer a reload.
function ContextWatch({ onLost, onRestored }) {
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const lost = (event) => {
      event.preventDefault()
      onLost?.()
    }
    const restored = () => {
      onRestored?.()
      invalidate()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [canvas, invalidate, onLost, onRestored])
  return null
}

function Scene({ palace, building, room, selectedId, theme, reducedMotion, resetToken, onBuilding, onRoom, onObject }) {
  const assets = usePalaceAssets()
  const palette = useMemo(() => readPalette(theme), [theme])
  const mode = room ? 'room' : building ? 'building' : 'world'
  const focus = frameFor(palace, building, room)
  const focusKey = `${mode}:${focus.target.join(',')}:${focus.distance}:${focus.span ?? ''}`
  // Same place, same object: a data reload that changes nothing here doesn't move the camera.
  const view = useMemo(() => ({ ...focus, ...angles[mode] }), [focusKey])
  const closed = useMemo(
    () => palace.buildings.filter((item) => item.id !== building?.id),
    [building?.id, palace.buildings],
  )
  // How far the camera ends up, so the fog starts just behind the place in view.
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height))
  const seen = fitDistance(view, aspect)
  const groundRadius = Math.max(700, palace.extent * 8)
  const overview = focusFor(palace).distance

  return (
    <>
      <color args={[palette.sky]} attach="background" />
      <fog args={[palette.sky, seen * 1.3, seen * 3.4 + 60]} attach="fog" />
      <hemisphereLight args={[palette.dark ? '#c9c2ea' : '#ffffff', palette.dark ? '#26232f' : '#d8d2e4', palette.dark ? 1.5 : 2.1]} />
      <directionalLight color={palette.dark ? '#d9d2ff' : '#fff7ec'} intensity={palette.dark ? 1.1 : 1.7} position={[40, 80, 30]} />
      <CameraFar far={groundRadius * 1.6} />
      <CameraRig
        animate={!reducedMotion}
        extent={palace.extent}
        maxDistance={overview * 1.9}
        token={resetToken}
        view={view}
      />

      <Ground assets={assets} palette={palette} radius={groundRadius} />
      <Trees assets={assets} palace={palace} palette={palette} />
      <ClosedBuildings
        assets={assets}
        buildings={closed}
        onEnter={onBuilding}
        palette={palette}
      />
      {building && (
        <PalaceInterior
          assets={assets}
          building={building}
          onObject={onObject}
          onRoom={(target) => onRoom(building.id, target.id)}
          palette={palette}
          roomId={room?.id ?? null}
          selectedId={selectedId}
        />
      )}
    </>
  )
}

export default function PalaceCanvas({ onMiss, onContextLost, onContextRestored, ...sceneProps }) {
  const { palace, building, room, selectedId } = sceneProps
  const elements = useRef(new Map()).current
  const anchors = useMemo(
    () => labelAnchors(palace, building, room, selectedId),
    [building, palace, room, selectedId],
  )
  return (
    <>
      <Canvas
        aria-label="Mind Palace, a 3D view of your courses"
        camera={{ fov: 45, near: 1, far: 2000, position: [0, 120, 160] }}
        dpr={[1, 1.5]}
        flat
        frameloop="demand"
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={onMiss}
        role="img"
      >
        <ContextWatch onLost={onContextLost} onRestored={onContextRestored} />
        <Scene {...sceneProps} />
        <LabelProjector anchors={anchors} elements={elements} />
      </Canvas>
      <LabelLayer anchors={anchors} elements={elements} />
    </>
  )
}
