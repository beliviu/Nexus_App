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

// view:   { position: [x,y,z], target: [x,y,z] }; a new view (or `token`) moves there.
// limits: { minDistance, maxDistance, minPolar, maxPolar, reach: [min, max] boundary corners }
export default function CameraRig({ view, token, animate, limits }) {
  const camera = useThree((state) => state.camera)
  const domElement = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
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
    controls.smoothTime = 0.5
    controls.draggingSmoothTime = 0.12
    controls.dollyToCursor = true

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
    controls.minDistance = limits.minDistance
    controls.maxDistance = limits.maxDistance
    controls.minPolarAngle = limits.minPolar
    controls.maxPolarAngle = limits.maxPolar
    const [low, high] = limits.reach
    controls.setBoundary(new Box3(new Vector3(...low), new Vector3(...high)))
  }, [controls, limits])

  useEffect(() => {
    const [x, y, z] = view.position
    const [tx, ty, tz] = view.target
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
