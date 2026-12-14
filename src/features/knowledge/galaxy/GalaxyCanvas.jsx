import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  MathUtils,
  Matrix4,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three'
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
  planetAtlas,
  planetFragment,
  planetHaloFragment,
  planetHaloVertex,
  planetRingFragment,
  planetRingVertex,
  planetVertex,
  rgbOf,
  rippleFragment,
  rippleVertex,
  ringTexture,
  shootingFragment,
  shootingVertex,
  skyFragment,
  skyVertex,
  starFragment,
  starVertex,
} from './galaxyArt.js'
import { cometOrbits, moonOrbit, moonPoint, planetLook, rippleDelays, skyField } from './galaxyInsights.js'
import { dustField, orbitPoint, viewFor } from './galaxyModel.js'

// The 3D part of the second brain. Loaded on its own (React.lazy), so three.js
// is fetched only when someone opens Knowledge.
//
// Kept light for phones: one draw for all stars, one for all links, one each
// for the sky, dust, beads, moons, comets, meteors and ripples, three for
// every planet together (instanced), painted textures only, no
// post-processing. Frames are drawn on demand, paced at 30 a second on touch
// screens, and not at all while the galaxy is still and the person prefers
// reduced motion: then beads, comets, meteors and ripples are gone and moons
// and planets stand still.

const horizon = 1.7
const diskInner = 2.1
const diskOuter = 7
const point = new Vector3()
const forward = new Vector3()
const side = new Vector3()
const lift = new Vector3()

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
    uInner: { value: rgbOf('#d9dee8') },
    uOuter: { value: rgbOf('#46556a') },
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

// The far sky: three shells of stars at different distances, so they slide
// past each other as the camera turns. On a desktop the mouse moves the near
// shell a touch more than the far one.
function Sky({ radius, count, follow }) {
  const material = useRef(null)
  const canvas = useThree((state) => state.gl.domElement)
  const pointer = useRef({ x: 0, y: 0, goalX: 0, goalY: 0 })
  const geometry = useDisposable(() => {
    const field = skyField(count, radius)
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(field.positions, 3))
    result.setAttribute('aColor', new BufferAttribute(field.colors, 3))
    result.setAttribute('aSize', new BufferAttribute(field.sizes, 1))
    result.setAttribute('aDepth', new BufferAttribute(field.depths, 1))
    return result
  }, [count, radius])
  const uniforms = useMemo(() => ({ uDpr: { value: 1 }, uPointer: { value: [0, 0] } }), [])

  useEffect(() => {
    if (!follow) return undefined
    const move = (event) => {
      if (event.pointerType !== 'mouse') return
      const rect = canvas.getBoundingClientRect()
      pointer.current.goalX = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.current.goalY = -(((event.clientY - rect.top) / rect.height) * 2 - 1)
    }
    canvas.addEventListener('pointermove', move)
    return () => canvas.removeEventListener('pointermove', move)
  }, [canvas, follow])

  useFrame((state, delta) => {
    const eased = pointer.current
    const step = Math.min(1, Math.min(delta, 0.05) * 3)
    eased.x += (eased.goalX - eased.x) * step
    eased.y += (eased.goalY - eased.y) * step
    live(material, { uDpr: state.viewport.dpr, uPointer: [eased.x, eased.y] })
  })

  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={-2}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={skyFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={skyVertex}
      />
    </points>
  )
}

// Real space is black. Only a breath of cold gas, blue-grey and teal.
const nebulaTones = ['#2a3f55', '#1d4a52', '#30404f', '#1c3b47']

function Nebulae({ radius, cloud }) {
  const spots = useMemo(() => nebulaTones.map((color, index) => {
    const angle = index * 2.39996 + 0.6
    const distance = radius * (0.35 + ((index * 37) % 10) / 14)
    return {
      color,
      position: [Math.cos(angle) * distance, ((index % 3) - 1) * 2.5, Math.sin(angle) * distance],
      scale: radius * (0.9 + (index % 4) * 0.22),
      opacity: 0.035 + (index % 3) * 0.012,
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
    <OrbitLine key={radius} opacity={index === 1 ? 0.16 : 0.035} radius={radius} tilt={index === 1 ? 0 : index * 0.05 - 0.03} />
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
      <lineBasicMaterial blending={AdditiveBlending} color="#b4c2d8" depthWrite={false} opacity={opacity} transparent />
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
        <spriteMaterial blending={AdditiveBlending} color="#a9b9d4" depthWrite={false} map={glow} opacity={0.17} transparent />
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

// Each group is a small solar system: a planet lit from the core, the rings
// its stars sit on, and the group's path round the black hole (Orbits).
// Three draws for every planet together: halos, planets, planet rings.
const unitSphere = new SphereGeometry(1, 40, 20)
const ringInner = 1.45
const ringOuter = 2.3
const placeMatrix = new Matrix4()
const turn = new Quaternion()
const tiltAxis = new Vector3()

function Planets({ clusters, still }) {
  const material = useRef(null)
  const looks = useMemo(() => clusters.map(planetLook), [clusters])
  const atlas = useDisposable(() => planetAtlas(looks), [looks])
  const uniforms = useMemo(() => ({ uMap: { value: null }, uRows: { value: 1 }, uTime: { value: 0 } }), [])
  const geometry = useDisposable(() => {
    const result = unitSphere.clone()
    result.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(clusters.flatMap((cluster) => rgbOf(cluster.color))), 3))
    result.setAttribute('aRow', new InstancedBufferAttribute(new Float32Array(clusters.map((_, index) => index)), 1))
    result.setAttribute('aSpin', new InstancedBufferAttribute(new Float32Array(looks.map((look) => look.spin)), 1))
    return result
  }, [clusters, looks])
  const ringed = useMemo(() => clusters.filter((_, index) => looks[index].ringed), [clusters, looks])
  const ringGeometry = useDisposable(() => {
    const result = new RingGeometry(ringInner, ringOuter, 96, 1)
    result.rotateX(-Math.PI / 2)
    result.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(ringed.flatMap((cluster) => rgbOf(cluster.color))), 3))
    return result
  }, [ringed])
  const ringUniforms = useMemo(() => ({ uInner: { value: ringInner }, uOuter: { value: ringOuter } }), [])
  const haloGeometry = useDisposable(() => {
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(clusters.flatMap((cluster) => cluster.center), 3))
    result.setAttribute('aColor', new Float32BufferAttribute(clusters.flatMap((cluster) => rgbOf(cluster.color)), 3))
    result.setAttribute('aSize', new Float32BufferAttribute(clusters.map((cluster) => (cluster.planet ?? 1.2) * 5.5), 1))
    return result
  }, [clusters])
  const haloUniforms = useMemo(() => ({ uScale: { value: 1 }, uDpr: { value: 1 } }), [])
  const haloMaterial = useRef(null)

  const placePlanets = (mesh) => {
    if (!mesh) return
    clusters.forEach((cluster, index) => {
      const size = cluster.planet ?? 1.2
      placeMatrix.compose(point.set(...cluster.center), turn.identity(), lift.set(size, size, size))
      mesh.setMatrixAt(index, placeMatrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  // Rings lie in the plane of the system's own orbits, tipped a little more.
  const placeRings = (mesh) => {
    if (!mesh) return
    ringed.forEach((cluster, index) => {
      const size = cluster.planet ?? 1.2
      const [tx, tz] = cluster.tilt ?? [0, 0]
      turn.setFromAxisAngle(tiltAxis.set(1, 0, 0), tx + 0.35).premultiply(new Quaternion().setFromAxisAngle(tiltAxis.set(0, 0, 1), tz))
      placeMatrix.compose(point.set(...cluster.center), turn, lift.set(size, size, size))
      mesh.setMatrixAt(index, placeMatrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  useFrame((state) => {
    live(material, { uMap: atlas, uRows: clusters.length, uTime: still ? 0 : state.clock.elapsedTime })
    live(haloMaterial, { uScale: projectionScale(state), uDpr: state.viewport.dpr })
  })

  if (!clusters.length) return null
  return (
    <>
      <points frustumCulled={false} geometry={haloGeometry} renderOrder={1}>
        <shaderMaterial
          blending={AdditiveBlending}
          depthWrite={false}
          fragmentShader={planetHaloFragment}
          ref={haloMaterial}
          transparent
          uniforms={haloUniforms}
          vertexShader={planetHaloVertex}
        />
      </points>
      <instancedMesh args={[geometry, undefined, clusters.length]} frustumCulled={false} key={`p${clusters.length}`} ref={placePlanets} renderOrder={2}>
        <shaderMaterial fragmentShader={planetFragment} ref={material} uniforms={uniforms} vertexShader={planetVertex} />
      </instancedMesh>
      {ringed.length > 0 && (
        <instancedMesh args={[ringGeometry, undefined, ringed.length]} frustumCulled={false} key={`r${ringed.length}`} ref={placeRings} renderOrder={3}>
          <shaderMaterial
            depthWrite={false}
            fragmentShader={planetRingFragment}
            side={DoubleSide}
            transparent
            uniforms={ringUniforms}
            vertexShader={planetRingVertex}
          />
        </instancedMesh>
      )}
    </>
  )
}

// The faint rings each group's stars sit on, all in one draw.
function SystemOrbits({ clusters }) {
  const geometry = useDisposable(() => {
    const position = []
    const color = []
    const steps = 96
    clusters.forEach((cluster) => {
      const tint = rgbOf(cluster.color).map((value) => value * 0.55)
      ;(cluster.orbits ?? []).forEach((radius) => {
        for (let step = 0; step < steps; step++) {
          ;[step, step + 1].forEach((at) => {
            const spot = orbitPoint(cluster.tilt ?? [0, 0], radius, (at / steps) * Math.PI * 2)
            position.push(spot[0] + cluster.center[0], spot[1] + cluster.center[1], spot[2] + cluster.center[2])
            color.push(...tint)
          })
        }
      })
    })
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(position, 3))
    result.setAttribute('color', new Float32BufferAttribute(color, 3))
    return result
  }, [clusters])
  return (
    <lineSegments geometry={geometry} renderOrder={4}>
      <lineBasicMaterial blending={AdditiveBlending} depthWrite={false} opacity={0.45} transparent vertexColors />
    </lineSegments>
  )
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

// Now and then a meteor crosses the far sky: one streak at a time, somewhere
// in front of the camera, gone in under a second.
const trailPoints = 24

function ShootingStars() {
  const material = useRef(null)
  const camera = useThree((state) => state.camera)
  const next = useRef({ at: 4 + Math.random() * 6, born: -10, life: 0.9 })
  const geometry = useDisposable(() => {
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(new Float32Array(trailPoints * 3), 3))
    result.setAttribute('aLag', new BufferAttribute(new Float32Array(Array.from({ length: trailPoints }, (_, index) => index / (trailPoints - 1))), 1))
    return result
  }, [])
  const uniforms = useMemo(() => ({
    uStart: { value: new Vector3() }, uDir: { value: new Vector3() }, uAge: { value: 2 }, uDpr: { value: 1 },
  }), [])

  useFrame((state) => {
    const time = state.clock.elapsedTime
    const meteor = next.current
    const shader = material.current
    if (!shader) return
    if (time >= meteor.at) {
      // Far beyond what is being looked at, off to one side, falling across.
      const reach = camera.position.length() * 1.4 + 60
      camera.getWorldDirection(forward)
      side.crossVectors(forward, camera.up).normalize()
      lift.crossVectors(side, forward).normalize()
      const across = (Math.random() * 2 - 1) * reach * 0.5
      const high = (Math.random() * 0.8 - 0.1) * reach * 0.35
      shader.uniforms.uStart.value.copy(camera.position).addScaledVector(forward, reach).addScaledVector(side, across).addScaledVector(lift, high)
      const sign = across > 0 ? -1 : 1
      shader.uniforms.uDir.value.copy(side).multiplyScalar(sign).addScaledVector(lift, -0.45).normalize().multiplyScalar(reach * 0.32)
      meteor.born = time
      meteor.life = 0.7 + Math.random() * 0.5
      meteor.at = time + 7 + Math.random() * 12
    }
    shader.uniforms.uAge.value = (time - meteor.born) / meteor.life
    shader.uniforms.uDpr.value = state.viewport.dpr
  })

  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={3}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={shootingFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={shootingVertex}
      />
    </points>
  )
}

// When the galaxy opens with stars new since the last visit, a gold ripple
// spreads from each of them once, then this draws nothing more.
function Discovery({ stars }) {
  const material = useRef(null)
  const start = useRef(null)
  const [done, setDone] = useState(false)
  const geometry = useDisposable(() => {
    const delays = rippleDelays(stars.length)
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(stars.flatMap((star) => star.position), 3))
    result.setAttribute('aSize', new Float32BufferAttribute(stars.map((star) => star.size), 1))
    result.setAttribute('aDelay', new Float32BufferAttribute(delays, 1))
    return result
  }, [stars])
  const uniforms = useMemo(() => ({ uTime: { value: -1 }, uScale: { value: 1 }, uDpr: { value: 1 } }), [])
  const length = rippleDelays(stars.length).at(-1) + 1.7

  useFrame((state) => {
    if (done) return
    // A beat after the galaxy appears, so the eye has found it first.
    start.current ??= state.clock.elapsedTime + 0.9
    const time = state.clock.elapsedTime - start.current
    live(material, { uTime: time, uScale: projectionScale(state), uDpr: state.viewport.dpr })
    if (time > length) setDone(true)
  })

  if (done || !stars.length) return null
  return (
    <points frustumCulled={false} geometry={geometry} renderOrder={7}>
      <shaderMaterial
        blending={AdditiveBlending}
        depthWrite={false}
        fragmentShader={rippleFragment}
        ref={material}
        transparent
        uniforms={uniforms}
        vertexShader={rippleVertex}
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
      // A system too small on screen to pick a star from, or a tap right on
      // a planet, flies to that system.
      const system = latest.current.clusters.find((item) => {
        const spot = toScreen(item.center, rect)
        if (!spot.ahead) return false
        const scale = pixelsPerUnit(item.center, rect)
        const away = Math.hypot(spot.x - x, spot.y - y)
        const small = scale * item.radius < (event.pointerType === 'mouse' ? 45 : 70)
        return (small && away < Math.max(scale * item.radius, 28)) || away < Math.max(scale * (item.planet ?? 1) * 1.15, 10)
      })
      if (system) {
        latest.current.onPickCluster(system.id)
        return
      }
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
  // The stars that were new when the galaxy opened; they are greeted once.
  const [greeted] = useState(() => galaxy.stars.filter((star) => fresh.has(star.key)))

  return (
    <>
      <Lens bottom={insets.bottom} right={insets.right} />
      <ContextWatch onLost={onLost} />
      <Ticker fps={reducedMotion ? 0 : touch ? 30 : 60} />
      <GalaxyRig animate={!reducedMotion} drift={!reducedMotion && !selected} limits={limits} token={token} view={stableView} />
      <Sky count={touch ? 2200 : 4200} follow={!reducedMotion && !touch} radius={radius} />
      <Dust count={touch ? 1300 : 2400} drift={!reducedMotion} radius={radius} />
      <Nebulae cloud={cloud} radius={radius} />
      <Orbits ring={ringRadius} />
      <SystemOrbits clusters={galaxy.clusters} />
      <Planets clusters={galaxy.clusters} still={reducedMotion} />
      {!reducedMotion && <ShootingStars />}
      {!reducedMotion && greeted.length > 0 && <Discovery stars={greeted} />}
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
