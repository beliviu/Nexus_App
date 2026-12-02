import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControlsImpl } from '@react-three/drei'
import { Box3, MathUtils, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 } from 'three'

// Orbit / pan / zoom with smooth, animated moves between places. Built on
// camera-controls (the engine behind drei's <CameraControls>) but driven here
// so the step after an idle pause is capped: with an on-demand frame loop the
// first delta can be seconds long, which would skip the whole animation.

CameraControlsImpl.install({
  THREE: { Box3, MathUtils: { clamp: MathUtils.clamp }, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 },
})

const { ACTION } = CameraControlsImpl
const maxStep = 1 / 20
const settle = 0.003 ** 2
const current = new Vector3()
const goal = new Vector3()

// A narrow phone screen needs more distance to show the same width. With
// `span` ([half width, half height] that must stay visible) the distance is
// solved for both directions; otherwise the plain distance is scaled.
const tanHalfFov = Math.tan((45 / 2) * (Math.PI / 180))

export function fitDistance(view, aspect) {
  if (!view.span) return view.distance * Math.max(1, 1 / aspect)
  const [halfWidth, halfHeight] = view.span
  return Math.max(view.distance, halfWidth / (tanHalfFov * aspect), halfHeight / tanHalfFov)
}

// view: { target: [x,y,z], distance, span?, polar, azimuth }; `token` re-applies it.
export default function CameraRig({ view, token, animate, extent, maxDistance }) {
  const camera = useThree((state) => state.camera)
  const domElement = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height))
  const aspectRef = useRef(aspect)
  aspectRef.current = aspect
  const placed = useRef(false)

  const controls = useMemo(() => new CameraControlsImpl(camera), [camera])

  useEffect(() => {
    controls.connect(domElement)
    // One finger orbits; two fingers pinch to zoom and drag to move.
    controls.touches.one = ACTION.TOUCH_ROTATE
    controls.touches.two = ACTION.TOUCH_DOLLY_TRUCK
    controls.touches.three = ACTION.TOUCH_TRUCK
    controls.mouseButtons.left = ACTION.ROTATE
    controls.mouseButtons.right = ACTION.TRUCK
    controls.mouseButtons.middle = ACTION.DOLLY
    controls.mouseButtons.wheel = ACTION.DOLLY
    controls.smoothTime = 0.45
    controls.draggingSmoothTime = 0.12
    controls.dollyToCursor = true
    controls.minPolarAngle = 0.12
    controls.maxPolarAngle = 1.32 // never below the floor
    controls.minDistance = 3

    const wake = () => invalidate()
    const events = ['update', 'control', 'controlstart', 'transitionstart', 'wake']
    events.forEach((name) => controls.addEventListener(name, wake))
    return () => {
      events.forEach((name) => controls.removeEventListener(name, wake))
      controls.disconnect()
      controls.dispose()
    }
  }, [controls, domElement, invalidate])

  useEffect(() => {
    controls.maxDistance = maxDistance
    const reach = extent + 30
    // The look-at point stays over the world, so panning can't lose it.
    controls.setBoundary(new Box3(new Vector3(-reach, 0, -reach), new Vector3(reach, 40, reach)))
  }, [controls, extent, maxDistance])

  useEffect(() => {
    const [tx, ty, tz] = view.target
    const distance = fitDistance(view, aspectRef.current)
    const x = tx + distance * Math.sin(view.polar) * Math.sin(view.azimuth)
    const y = ty + distance * Math.cos(view.polar)
    const z = tz + distance * Math.sin(view.polar) * Math.cos(view.azimuth)
    controls.setLookAt(x, y, z, tx, ty, tz, animate && placed.current)
    placed.current = true
    invalidate()
  }, [animate, controls, invalidate, token, view])

  useFrame((_, delta) => {
    controls.update(Math.min(delta, maxStep))
    // camera-controls eases until it is within 1e-5 of the goal, which can mean
    // seconds of invisible motion (and rendering) after a long move. Within a
    // few millimetres of the goal we finish the move, so the frame loop can sleep.
    if (controls.currentAction !== ACTION.NONE) return
    controls.getPosition(current, false)
    controls.getPosition(goal, true)
    if (current.distanceToSquared(goal) > settle) return
    controls.getTarget(current, false)
    controls.getTarget(goal, true)
    if (current.distanceToSquared(goal) > settle) return
    controls.stop()
  }, -1)

  return null
}
