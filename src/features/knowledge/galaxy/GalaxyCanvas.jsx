import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from 'three'
import { LabelProjector } from '../../study/library/SceneLabels.jsx'
import GalaxyRig from './GalaxyRig.jsx'
import {
  beadFragment,
  beadVertex,
  cloudTexture,
  cometFragment,
  cometVertex,
  diskFragment,
  diskVertex,
  dustFragment,
  dustVertex,
  fractionOf,
  glowTexture,
  haloFragment,
  haloVertex,
  moonFragment,
  moonVertex,
  rgbOf,
  ringTexture,
  starFragment,
  starVertex,
} from './galaxyArt.js'
import { cometOrbits, moonOrbit, moonPoint } from './galaxyInsights.js'
import { dustField, viewFor } from './galaxyModel.js'

// The 3D part of the second brain. Loaded on its own (React.lazy), so three.js
// is fetched only when someone opens Knowledge.
//
// Kept light for phones: one draw for all stars, one for all links, one each
// for the beads, moons, comets and dust, painted textures only, no
// post-processing. Frames are drawn on demand, paced at 30 a second on touch
// screens, and not at all while the galaxy is still and the person prefers
// reduced motion: then beads and comets are gone and moons stand still.

const horizon = 1.7
const diskInner = 2.1
const diskOuter = 7
const point = new Vector3()

function useDisposable(factory, deps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps)
  useEffect(() => () => value.dispose?.(), [value])
  return value
}

// A shader material keeps its own copy of the uniforms it was given, so live
// values are written through the material itself.
function live(material, values) {
  const uniforms = material.current?.uniforms
  if (!uniforms) return
  Object.entries(values).forEach(([name, value]) => {
    if (uniforms[name]) uniforms[name].value = value
  })
}

// Pixels per world unit at distance 1, so a star keeps its true size.
function projectionScale(state) {
  return (state.size.height * state.viewport.dpr) / (2 * Math.tan(MathUtils.degToRad(state.camera.fov / 2)))
}

function Ticker({ fps }) {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    if (!fps) return undefined
    let frame = 0
    let last = 0
    const loop = (now) => {
      frame = requestAnimationFrame(loop)
      if (now - last < 1000 / fps - 2) return
      last = now
      invalidate()
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [fps, invalidate])
  return null
}

// Portrait screens get a wider lens. A panel over part of the canvas moves
// the picture's centre into the part that stays visible.
function Lens({ bottom, right }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    camera.fov = size.width < size.height ? 62 : 52
    camera.near = 0.5
    camera.far = 1600
    if (bottom || right) camera.setViewOffset(size.width, size.height, right / 2, bottom / 2, size.width, size.height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    invalidate()
  }, [bottom, camera, invalidate, right, size])
  return null
}

// Phones drop the WebGL context to save memory; the page then offers a reload.
function ContextWatch({ onLost }) {
  const canvas = useThree((state) => state.gl.domElement)
  useEffect(() => {
    const lost = (event) => {
      event.preventDefault()
      onLost?.()
    }
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [canvas, onLost])
  return null
}

// ---------- Backdrop ----------

function Dust({ radius, count, drift }) {
  const material = useRef(null)
  const group = useRef(null)
  const geometry = useDisposable(() => {
    const field = dustField(count, 3, radius * 1.7)
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(field.positions, 3))
    result.setAttribute('aSize', new BufferAttribute(field.sizes, 1))
    result.setAttribute('aTint', new BufferAttribute(field.tints, 1))
    return result
  }, [count, radius])
  const uniforms = useMemo(() => ({
    uScale: { value: 1 },
    uDpr: { value: 1 },
    uInner: { value: rgbOf('#e6edff') },
    uOuter: { value: rgbOf('#5d74c4') },
  }), [])
  useFrame((state, delta) => {
    live(material, { uScale: projectionScale(state), uDpr: state.viewport.dpr })
    if (drift && group.current) group.current.rotation.y += Math.min(delta, 0.05) * 0.008
  })
  return (
    <group ref={group}>
      <points geometry={geometry} frustumCulled={false}>
        <shaderMaterial
          blending={AdditiveBlending}
          depthWrite={false}
          fragmentShader={dustFragment}
          ref={material}
          transparent
          uniforms={uniforms}
          vertexShader={dustVertex}
        />
      </points>
    </group>
  )
}

const nebulaTones = ['#3d4fd1', '#6b45c2', '#1f7f95', '#4a3aa8', '#2d64b8', '#5b3fb0', '#227a8a']

function Nebulae({ radius, cloud }) {
  const spots = useMemo(() => nebulaTones.map((color, index) => {
    const angle = index * 2.39996 + 0.6
    const distance = radius * (0.35 + ((index * 37) % 10) / 14)
    return {
      color,
      position: [Math.cos(angle) * distance, ((index % 3) - 1) * 2.5, Math.sin(angle) * distance],
      scale: radius * (0.9 + (index % 4) * 0.22),
      opacity: 0.1 + (index % 3) * 0.03,
    }
  }), [radius])
  return spots.map((spot) => (
    <sprite key={spot.color + spot.position[0]} position={spot.position} scale={[spot.scale, spot.scale * 0.7, 1]}>
      <spriteMaterial blending={AdditiveBlending} color={spot.color} depthWrite={false} map={cloud} opacity={spot.opacity} transparent />
    </sprite>
  ))
}

function circle(radius, segments = 160) {
  const points = []
  for (let index = 0; index < segments; index++) {
    const angle = (index / segments) * Math.PI * 2
    points.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
  }
  return points
}

function Orbits({ ring }) {
  const radii = useMemo(() => [ring * 0.45, ring, ring * 1.5], [ring])
  return radii.map((radius, index) => (
    <OrbitLine key={radius} opacity={index === 1 ? 0.1 : 0.05} radius={radius} tilt={index * 0.05 - 0.03} />
  ))
}

function OrbitLine({ radius, opacity, tilt }) {
  const geometry = useDisposable(() => {
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(circle(radius), 3))
    return result
  }, [radius])
  return (
    <lineLoop geometry={geometry} rotation={[tilt, 0, tilt / 2]}>
      <lineBasicMaterial blending={AdditiveBlending} color="#8fa6ff" depthWrite={false} opacity={opacity} transparent />
    </lineLoop>
  )
}

// ---------- The core ----------

function Core({ glow }) {
  const halo = useRef(null)
  const diskMaterial = useRef(null)
  const haloMaterial = useRef(null)
  const camera = useThree((state) => state.camera)
  const diskUniforms = useMemo(() => ({ uTime: { value: 0 }, uInner: { value: diskInner }, uOuter: { value: diskOuter } }), [])
  const haloUniforms = useMemo(() => ({ uTime: { value: 0 }, uReach: { value: 7.5 }, uHorizon: { value: horizon } }), [])
  useFrame((state) => {
    live(diskMaterial, { uTime: state.clock.elapsedTime })
    live(haloMaterial, { uTime: state.clock.elapsedTime })
    halo.current?.quaternion.copy(camera.quaternion)
  })
  return (
    <group>
      <sprite renderOrder={0} scale={[30, 30, 1]}>
        <spriteMaterial blending={AdditiveBlending} color="#7f9cff" depthWrite={false} map={glow} opacity={0.32} transparent />
      </sprite>
      <mesh renderOrder={1}>
        <sphereGeometry args={[horizon, 48, 24]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      <mesh renderOrder={2} rotation={[-Math.PI / 2 + 0.16, 0, 0.08]}>
        <ringGeometry args={[diskInner, diskOuter, 160, 1]} />
        <shaderMaterial
          blending={AdditiveBlending}
          depthWrite={false}
          fragmentShader={diskFragment}
          ref={diskMaterial}
          side={2}
          transparent
          uniforms={diskUniforms}
          vertexShader={diskVertex}
        />
      </mesh>
      <mesh ref={halo} renderOrder={3}>
        <planeGeometry args={[15, 15]} />
        <shaderMaterial
          blending={AdditiveBlending}
          depthWrite={false}
          fragmentShader={haloFragment}
          ref={haloMaterial}
          transparent
          uniforms={haloUniforms}
          vertexShader={haloVertex}
        />
      </mesh>
    </group>
  )
}

// ---------- Groups, stars and links ----------

function ClusterGlows({ clusters, cloud }) {
  return clusters.map((cluster) => (
    <sprite key={cluster.id} position={cluster.center} scale={[cluster.radius * 3.4, cluster.radius * 2.6, 1]}>
      <spriteMaterial blending={AdditiveBlending} color={cluster.color} depthWrite={false} map={cloud} opacity={0.42} transparent />
    </sprite>
  ))
}

function emphasisOf(star, { selectedKey, neighbourKeys, matchKeys, hoveredKey }) {
  if (star.key === selectedKey) return 3
  if (star.key === hoveredKey) return 2
  if (matchKeys) return matchKeys.has(star.key) ? 2 : 1
  if (neighbourKeys.has(star.key)) return 2
  return star.dim ? 1 : 0
}

function Stars({ stars, focus, fresh }) {
  const material = useRef(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1 }, uDpr: { value: 1 } }), [])
  const invalidate = useThree((state) => state.invalidate)
  const geometry = useDisposable(() => {
    const result = new BufferGeometry()
    const count = stars.length
    const position = new Float32Array(count * 3)
    const color = new Float32Array(count * 3)
    const size = new Float32Array(count)
    const phase = new Float32Array(count)
    stars.forEach((star, index) => {
      position.set(star.position, index * 3)
      color.set(rgbOf(star.color), index * 3)
      size[index] = star.size
      phase[index] = fractionOf(star.key)
    })
    result.setAttribute('position', new BufferAttribute(position, 3))
    result.setAttribute('aColor', new BufferAttribute(color, 3))
    result.setAttribute('aSize', new BufferAttribute(size, 1))
    result.setAttribute('aPhase', new BufferAttribute(phase, 1))
    result.setAttribute('aEmphasis', new BufferAttribute(new Float32Array(count), 1))
    result.setAttribute('aFresh', new BufferAttribute(new Float32Array(count), 1))
    result.computeBoundingSphere()
    return result
  }, [stars])

  useEffect(() => {
    const attribute = geometry.getAttribute('aEmphasis')
    stars.forEach((star, index) => { attribute.array[index] = emphasisOf(star, focus) })
    attribute.needsUpdate = true
    invalidate()
  }, [focus, geometry, invalidate, stars])

  useEffect(() => {
    const attribute = geometry.getAttribute('aFresh')
    stars.forEach((star, index) => { attribute.array[index] = fresh.has(star.key) ? 1 : 0 })
    attribute.needsUpdate = true
    invalidate()
  }, [fresh, geometry, invalidate, stars])

  useFrame((state) => {
    live(material, { uTime: state.clock.elapsedTime, uScale: projectionScale(state), uDpr: state.viewport.dpr })
  })

  if (!stars.length) return null
  return (
    <points geometry={geometry} renderOrder={5}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={starFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={starVertex}
      />
    </points>
  )
}

const linkStrength = { 'note-link': 1, concept: 0.9, goal: 0.7, tag: 0.45 }

function linkGeometry(links, byKey) {
  const position = []
  const color = []
  links.forEach((link) => {
    const from = byKey.get(link.from)
    const to = byKey.get(link.to)
    if (!from || !to) return
    const strength = linkStrength[link.kind] ?? 0.6
    position.push(...from.position, ...to.position)
    color.push(...rgbOf(from.color).map((value) => value * strength), ...rgbOf(to.color).map((value) => value * strength))
  })
  const result = new BufferGeometry()
  result.setAttribute('position', new Float32BufferAttribute(position, 3))
  result.setAttribute('color', new Float32BufferAttribute(color, 3))
  return result
}

function Links({ links, byKey, selectedKey, quiet }) {
  const all = useDisposable(() => linkGeometry(links, byKey), [byKey, links])
  const chosen = useDisposable(
    () => linkGeometry(selectedKey ? links.filter((link) => link.from === selectedKey || link.to === selectedKey) : [], byKey),
    [byKey, links, selectedKey],
  )
  return (
    <>
      <lineSegments geometry={all} renderOrder={4}>
        <lineBasicMaterial blending={AdditiveBlending} depthWrite={false} opacity={quiet ? 0.1 : 0.34} transparent vertexColors />
      </lineSegments>
      {selectedKey && (
        <lineSegments geometry={chosen} renderOrder={4}>
          <lineBasicMaterial blending={AdditiveBlending} depthWrite={false} opacity={0.95} transparent vertexColors />
        </lineSegments>
      )}
    </>
  )
}

function Rings({ selected, urgent, ring }) {
  const chosen = useRef(null)
  useFrame((state) => {
    if (!chosen.current || !selected) return
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.4) * 0.08
    const scale = (selected.size * 0.75 + 0.6) * pulse
    chosen.current.scale.set(scale, scale, 1)
  })
  return (
    <>
      {selected && (
        <sprite position={selected.position} ref={chosen} renderOrder={6}>
          <spriteMaterial blending={AdditiveBlending} color="#ffffff" depthWrite={false} map={ring} opacity={0.9} transparent />
        </sprite>
      )}
      {urgent.map((star) => (
        <sprite key={star.key} position={star.position} renderOrder={6} scale={[star.size * 0.7 + 0.5, star.size * 0.7 + 0.5, 1]}>
          <spriteMaterial blending={AdditiveBlending} color="#ff9d8f" depthWrite={false} map={ring} opacity={0.55} transparent />
        </sprite>
      ))}
    </>
  )
}

// ---------- Things that move: beads, moons, comets ----------

// The GPU works out where each one is from the time alone, so nothing is
// copied per frame but a few uniforms.
function linkLength(from, to) {
  return Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
}

function Beads({ links, byKey, selectedKey, quiet, limit }) {
  const material = useRef(null)
  const invalidate = useThree((state) => state.invalidate)
  const uniforms = useMemo(() => ({
    uTime: { value: 0 }, uScale: { value: 1 }, uDpr: { value: 1 }, uFocus: { value: 0 }, uQuiet: { value: 0 },
  }), [])
  const drawn = useMemo(() => links.filter((link) => byKey.has(link.from) && byKey.has(link.to)).slice(0, limit), [byKey, limit, links])
  const geometry = useDisposable(() => {
    const count = drawn.length
    const from = new Float32Array(count * 3)
    const to = new Float32Array(count * 3)
    const color = new Float32Array(count * 3)
    const run = new Float32Array(count * 2)
    drawn.forEach((link, index) => {
      const a = byKey.get(link.from)
      const b = byKey.get(link.to)
      from.set(a.position, index * 3)
      to.set(b.position, index * 3)
      color.set(rgbOf(a.color).map((value, channel) => (value + rgbOf(b.color)[channel]) / 2), index * 3)
      // A steady pace in world units, so a long link takes longer to cross.
      run[index * 2] = fractionOf(`${link.from}>${link.to}`)
      run[index * 2 + 1] = 1.6 / Math.max(linkLength(a.position, b.position), 2)
    })
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(from, 3))
    result.setAttribute('aTo', new BufferAttribute(to, 3))
    result.setAttribute('aColor', new BufferAttribute(color, 3))
    result.setAttribute('aRun', new BufferAttribute(run, 2))
    result.setAttribute('aLit', new BufferAttribute(new Float32Array(count), 1))
    return result
  }, [byKey, drawn])

  useEffect(() => {
    const attribute = geometry.getAttribute('aLit')
    drawn.forEach((link, index) => { attribute.array[index] = link.from === selectedKey || link.to === selectedKey ? 1 : 0 })
    attribute.needsUpdate = true
    invalidate()
  }, [drawn, geometry, invalidate, selectedKey])

  useFrame((state) => {
    live(material, {
      uTime: state.clock.elapsedTime,
      uScale: projectionScale(state),
      uDpr: state.viewport.dpr,
      uFocus: selectedKey ? 1 : 0,
      uQuiet: quiet ? 1 : 0,
    })
  })

  if (!drawn.length) return null
  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={4}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={beadFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={beadVertex}
      />
    </points>
  )
}

function Moons({ stars, selectedKey, still }) {
  const material = useRef(null)
  const invalidate = useThree((state) => state.invalidate)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1 }, uDpr: { value: 1 }, uFocus: { value: 0 } }), [])
  const moons = useMemo(() => stars.flatMap((star) => (star.moons ?? []).map((_, index) => ({ star, orbit: moonOrbit(star, index) }))), [stars])
  const geometry = useDisposable(() => {
    const count = moons.length
    const center = new Float32Array(count * 3)
    const orbit = new Float32Array(count * 4)
    const color = new Float32Array(count * 3)
    moons.forEach((moon, index) => {
      center.set(moon.star.position, index * 3)
      orbit.set([moon.orbit.radius, moon.orbit.speed, moon.orbit.phase, moon.orbit.tilt], index * 4)
      color.set(rgbOf(moon.star.color), index * 3)
    })
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(center, 3))
    result.setAttribute('aOrbit', new BufferAttribute(orbit, 4))
    result.setAttribute('aColor', new BufferAttribute(color, 3))
    result.setAttribute('aLit', new BufferAttribute(new Float32Array(count), 1))
    return result
  }, [moons])

  useEffect(() => {
    const attribute = geometry.getAttribute('aLit')
    moons.forEach((moon, index) => { attribute.array[index] = moon.star.key === selectedKey ? 1 : 0 })
    attribute.needsUpdate = true
    invalidate()
  }, [geometry, invalidate, moons, selectedKey])

  useFrame((state) => {
    live(material, {
      uTime: still ? 0 : state.clock.elapsedTime,
      uScale: projectionScale(state),
      uDpr: state.viewport.dpr,
      uFocus: selectedKey ? 1 : 0,
    })
  })

  if (!moons.length) return null
  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={5}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={moonFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={moonVertex}
      />
    </points>
  )
}

// The names of the chosen star's moons ride along with them: each frame the
// label anchors get the spot the moon shader draws at the same moment.
function MoonFollow({ anchors, still }) {
  useFrame((state) => {
    const time = still ? 0 : state.clock.elapsedTime
    anchors.forEach((anchor) => {
      if (anchor.moon) moonPoint(anchor.moon.center, anchor.moon.orbit, time, anchor.position)
    })
  })
  return null
}

const tailPoints = 34

function Comets({ radius, count }) {
  const material = useRef(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1 }, uDpr: { value: 1 } }), [])
  const geometry = useDisposable(() => {
    const orbits = cometOrbits(count, radius)
    const total = orbits.length * tailPoints
    const shape = new Float32Array(total * 4)
    const turn = new Float32Array(total * 3)
    const lag = new Float32Array(total)
    orbits.forEach((orbit, comet) => {
      for (let step = 0; step < tailPoints; step++) {
        const index = comet * tailPoints + step
        shape.set([orbit.major, orbit.minor, 0.2, orbit.tilt], index * 4)
        turn.set([orbit.spin, orbit.speed, orbit.phase], index * 3)
        lag[index] = step / (tailPoints - 1)
      }
    })
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(new Float32Array(total * 3), 3))
    result.setAttribute('aShape', new BufferAttribute(shape, 4))
    result.setAttribute('aTurn', new BufferAttribute(turn, 3))
    result.setAttribute('aLag', new BufferAttribute(lag, 1))
    return result
  }, [count, radius])

  useFrame((state) => {
    live(material, { uTime: state.clock.elapsedTime, uScale: projectionScale(state), uDpr: state.viewport.dpr })
  })

  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={3}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={cometFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={cometVertex}
      />
    </points>
  )
}

// ---------- Touch: a tap picks the nearest star on screen ----------

function Picker({ stars, clusters, onPick, onPickCluster, onPickCore, onHover }) {
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const latest = useRef({})
  latest.current = { stars, clusters, onPick, onPickCluster, onPickCore, onHover }

  useEffect(() => {
    const pointers = new Map()
    let gesture = null
    let hovered = null

    const toScreen = (position, rect) => {
      point.set(position[0], position[1], position[2]).project(camera)
      return { x: ((point.x + 1) / 2) * rect.width, y: ((1 - point.y) / 2) * rect.height, ahead: point.z < 1 }
    }
    const nearestStar = (x, y, reach, rect) => {
      let best = null
      let bestDistance = reach
      latest.current.stars.forEach((star) => {
        const spot = toScreen(star.position, rect)
        if (!spot.ahead) return
        const distance = Math.hypot(spot.x - x, spot.y - y)
        if (distance < bestDistance) {
          best = star
          bestDistance = distance
        }
      })
      return best
    }
    const pixelsPerUnit = (position, rect) => {
      const distance = camera.position.distanceTo(point.set(position[0], position[1], position[2]))
      return rect.height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * Math.max(distance, 0.1))
    }

    function down(event) {
      pointers.set(event.pointerId, true)
      gesture = pointers.size > 1 ? { many: true } : { x: event.clientX, y: event.clientY, at: performance.now(), many: false }
    }
    function up(event) {
      pointers.delete(event.pointerId)
      const start = gesture
      if (!pointers.size) gesture = null
      if (!start || start.many) return
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8 || performance.now() - start.at > 650) return
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const star = nearestStar(x, y, event.pointerType === 'mouse' ? 18 : 30, rect)
      if (star) {
        latest.current.onPick(star.key)
        return
      }
      const core = toScreen([0, 0, 0], rect)
      if (core.ahead && Math.hypot(core.x - x, core.y - y) < Math.max(36, pixelsPerUnit([0, 0, 0], rect) * horizon * 2.2)) {
        latest.current.onPickCore()
        return
      }
      const cluster = latest.current.clusters.find((item) => {
        const spot = toScreen(item.center, rect)
        return spot.ahead && Math.hypot(spot.x - x, spot.y - y) < Math.max(48, pixelsPerUnit(item.center, rect) * item.radius)
      })
      if (cluster) latest.current.onPickCluster(cluster.id)
      else latest.current.onPick(null)
    }
    function cancel(event) {
      pointers.delete(event.pointerId)
      if (!pointers.size) gesture = null
    }
    function move(event) {
      if (event.pointerType !== 'mouse' || pointers.size) return
      const rect = canvas.getBoundingClientRect()
      const star = nearestStar(event.clientX - rect.left, event.clientY - rect.top, 16, rect)
      const key = star?.key ?? null
      if (key === hovered) return
      hovered = key
      canvas.style.cursor = key ? 'pointer' : ''
      latest.current.onHover(key)
    }
    function leave() {
      if (hovered === null) return
      hovered = null
      canvas.style.cursor = ''
      latest.current.onHover(null)
    }

    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerleave', leave)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
    }
  }, [camera, canvas])
  return null
}

// ---------- The scene ----------

function Scene({ galaxy, byKey, focus, fresh, target, token, reducedMotion, insets, onPick, onPickCluster, onPickCore, onHover, onLost }) {
  const size = useThree((state) => state.size)
  const glow = useDisposable(glowTexture, [])
  const cloud = useDisposable(cloudTexture, [])
  const ring = useDisposable(ringTexture, [])
  const touch = useMemo(() => window.matchMedia?.('(pointer: coarse)').matches ?? false, [])

  // A side panel narrows the sky, so the view is framed for what is left, with
  // some margin: the tilted ring is wider than it is tall, and the outermost
  // group names should clear the panel's edge. A bottom sheet on a phone
  // leaves the width, the tighter side, as it was.
  const aspect = insets.right
    ? (Math.max(1, size.width - insets.right) / Math.max(1, size.height)) * 0.82
    : size.width / Math.max(1, size.height)
  const view = viewFor(target, aspect)
  const viewKey = `${view.position.join(',')}|${view.target.join(',')}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableView = useMemo(() => view, [viewKey])

  const radius = Math.max(galaxy.radius, 24)
  const limits = useMemo(() => ({ minDistance: 2.5, maxDistance: radius * 5, reach: radius * 2.2 }), [radius])
  const ringRadius = useMemo(() => {
    if (!galaxy.clusters.length) return radius * 0.8
    const total = galaxy.clusters.reduce((sum, cluster) => sum + Math.hypot(cluster.center[0], cluster.center[2]), 0)
    return total / galaxy.clusters.length
  }, [galaxy.clusters, radius])
  const selected = focus.selectedKey ? byKey.get(focus.selectedKey) ?? null : null
  const urgent = useMemo(() => galaxy.stars.filter((star) => star.mark === 'urgent'), [galaxy.stars])

  return (
    <>
      <Lens bottom={insets.bottom} right={insets.right} />
      <ContextWatch onLost={onLost} />
      <Ticker fps={reducedMotion ? 0 : touch ? 30 : 60} />
      <GalaxyRig animate={!reducedMotion} drift={!reducedMotion && !selected} limits={limits} token={token} view={stableView} />
      <Dust count={touch ? 2600 : 5200} drift={!reducedMotion} radius={radius} />
      <Nebulae cloud={cloud} radius={radius} />
      <Orbits ring={ringRadius} />
      <ClusterGlows cloud={cloud} clusters={galaxy.clusters} />
      <Core glow={glow} />
      {!reducedMotion && <Comets count={touch ? 3 : 4} radius={radius} />}
      <Links byKey={byKey} links={galaxy.links} quiet={Boolean(focus.matchKeys)} selectedKey={focus.selectedKey} />
      {!reducedMotion && (
        <Beads byKey={byKey} limit={touch ? 400 : 900} links={galaxy.links} quiet={Boolean(focus.matchKeys)} selectedKey={focus.selectedKey} />
      )}
      <Stars focus={focus} fresh={fresh} stars={galaxy.stars} />
      <Moons selectedKey={focus.selectedKey} stars={galaxy.stars} still={reducedMotion} />
      <Rings ring={ring} selected={selected} urgent={urgent} />
      <Picker
        clusters={galaxy.clusters}
        onHover={onHover}
        onPick={onPick}
        onPickCluster={onPickCluster}
        onPickCore={onPickCore}
        stars={galaxy.stars}
      />
    </>
  )
}

export default function GalaxyCanvas({ anchors, elements, label, onMiss, ...sceneProps }) {
  return (
    <Canvas
      aria-label={label}
      camera={{ fov: 55, near: 0.5, far: 1600, position: [0, 90, 80] }}
      dpr={[1, 1.75]}
      flat
      frameloop="demand"
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onPointerMissed={onMiss}
      role="img"
    >
      <Scene {...sceneProps} />
      <MoonFollow anchors={anchors} still={sceneProps.reducedMotion} />
      <LabelProjector anchors={anchors} elements={elements} />
    </Canvas>
  )
}
