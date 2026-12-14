import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControlsImpl } from '@react-three/drei'
import { Box3, MathUtils, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 } from 'three'

// Orbit, pinch and smooth flights between places, on camera-controls (as in
// the Study library). Left alone for a moment, the galaxy turns slowly by
// itself; any touch stops that at once.

CameraControlsImpl.install({
  THREE: { Box3, MathUtils: { clamp: MathUtils.clamp }, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 },
})

const { ACTION } = CameraControlsImpl
const maxStep = 1 / 20
const idleBeforeDrift = 3500
const driftSpeed = 0.045
const current = new Vector3()
const goal = new Vector3()

export default function GalaxyRig({ view, token, animate, drift, limits }) {
  const camera = useThree((state) => state.camera)
  const domElement = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  const placed = useRef(false)
  const lastTouch = useRef(0)

  const controls = useMemo(() => new CameraControlsImpl(camera), [camera])

  useEffect(() => {
    controls.connect(domElement)
    controls.touches.one = ACTION.TOUCH_ROTATE
    controls.touches.two = ACTION.TOUCH_DOLLY_TRUCK
    controls.touches.three = ACTION.TOUCH_TRUCK
    controls.mouseButtons.left = ACTION.ROTATE
    controls.mouseButtons.right = ACTION.TRUCK
    controls.mouseButtons.middle = ACTION.DOLLY
    controls.mouseButtons.wheel = ACTION.DOLLY
    controls.smoothTime = 0.55
    controls.draggingSmoothTime = 0.12
    controls.dollyToCursor = true

    const touched = () => {
      lastTouch.current = performance.now()
      invalidate()
    }
    const wake = () => invalidate()
    controls.addEventListener('controlstart', touched)
    controls.addEventListener('control', touched)
    const events = ['update', 'transitionstart', 'wake']
    events.forEach((name) => controls.addEventListener(name, wake))
    return () => {
      controls.removeEventListener('controlstart', touched)
      controls.removeEventListener('control', touched)
      events.forEach((name) => controls.removeEventListener(name, wake))
      controls.disconnect()
      controls.dispose()
    }
  }, [controls, domElement, invalidate])

  useEffect(() => {
    controls.minDistance = limits.minDistance
    controls.maxDistance = limits.maxDistance
    controls.minPolarAngle = 0.08
    controls.maxPolarAngle = Math.PI - 0.25
    controls.setBoundary(new Box3(new Vector3(-limits.reach, -limits.reach / 2, -limits.reach), new Vector3(limits.reach, limits.reach / 2, limits.reach)))
  }, [controls, limits])

  useEffect(() => {
    const [x, y, z] = view.position
    const [tx, ty, tz] = view.target
    controls.setLookAt(x, y, z, tx, ty, tz, animate && placed.current)
    placed.current = true
    // A flight counts as a touch, so drifting waits until it has landed.
    lastTouch.current = performance.now()
    invalidate()
  }, [animate, controls, invalidate, token, view])

  useFrame((_, delta) => {
    const step = Math.min(delta, maxStep)
    if (drift && controls.currentAction === ACTION.NONE && performance.now() - lastTouch.current > idleBeforeDrift) {
      controls.getPosition(current, false)
      controls.getPosition(goal, true)
      // Only once the last flight has landed, or the two would fight.
      if (current.distanceToSquared(goal) < 0.0004) controls.rotate(step * driftSpeed, 0, false)
    }
    controls.update(step)
  })

  return null
}
