import { useMemo } from 'react'
import { hash } from './libraryLayout.js'
import FloatingBook from './FloatingBook.jsx'
import { tapSlop } from './Instanced.jsx'
import { Glows, part, Parts } from './SceneParts.jsx'

// The Grand Library seen from its courtyard at night: one building with a
// portico, slate roofs and a dome, lit windows, the floating book, a fountain,
// pines and lamps, all on a small paved island. Built once from boxes,
// cylinders and cones; every repeated thing is one instanced draw call.

const floor = 1.2 // the building's floor level, reached by the front steps

// A lit window with panes, on a wall facing `rotation` (default: +z).
function windowAt(list, x, y, z, width, height, palette, { rotation, sill = true } = {}) {
  const angle = rotation?.[1] ?? 0
  const out = (distance) => [x + Math.sin(angle) * distance, z + Math.cos(angle) * distance]
  list.lit.push(part([x, y + height / 2, z], [width, height, 0.12], palette.window, rotation))
  // Mullions: one upright, one transom, so the window reads as panes.
  const [mx, mz] = out(0.07)
  list.box.push(part([mx, y + height / 2, mz], [0.08, height, 0.06], palette.mullion, rotation))
  list.box.push(part([mx, y + height * 0.66, mz], [width, 0.08, 0.06], palette.mullion, rotation))
  if (sill) {
    const [sx, sz] = out(0.1)
    list.box.push(part([sx, y - 0.08, sz], [width + 0.3, 0.16, 0.28], palette.trim, rotation))
  }
}

function buildExterior(palette) {
  const list = { box: [], litBox: [], cylinder: [], round: [], litRound: [], cone: [], hip: [], gable: [], dome: [], pool: [] }
  // litBox is listed as `lit` while building, for readability.
  list.lit = list.litBox
  const sparks = []
  const lamps = []

  // ---- The island ----
  const octagon = [0, Math.PI / 8, 0]
  list.round.push(part([0, -1.3, 1], [47, 2.2, 47], palette.islandSide, octagon))
  list.round.push(part([0, -0.1, 1], [46, 0.2, 46], palette.islandTop, octagon))
  // Paths: the front walk, the cross walk and the plaza round the fountain.
  list.box.push(part([0, 0.03, 10.5], [5.2, 0.06, 21], palette.path))
  list.box.push(part([0, 0.03, 9.5], [38, 0.06, 3.6], palette.path))
  list.round.push(part([0, 0.05, 9.5], [12.5, 0.08, 12.5], palette.paving, octagon))
  list.box.push(part([0, 0.03, -0.5], [34, 0.06, 4.2], palette.path))

  // Lawns with hedges and benches, mirrored left and right.
  for (const side of [-1, 1]) {
    const beds = [
      { x: 11.6, z: 4.6, w: 13, d: 5.6 },
      { x: 11.6, z: 15.6, w: 13, d: 6.8 },
      { x: 18.2, z: -9.5, w: 5, d: 15 },
    ]
    beds.forEach((bed) => {
      list.box.push(part([side * bed.x, 0.08, bed.z], [bed.w, 0.16, bed.d], palette.grass))
    })
    list.box.push(part([side * 11.6, 0.45, 7.2], [10.5, 0.7, 0.7], palette.hedge))
    list.box.push(part([side * 11.6, 0.45, 12.4], [10.5, 0.7, 0.7], palette.hedge))
    list.box.push(part([side * 5, 0.45, 16], [0.7, 0.7, 5], palette.hedge))
    list.box.push(part([side * 5, 0.45, 4.3], [0.7, 0.7, 3.2], palette.hedge))
    // Benches face the front walk.
    ;[6.2, 14.5].forEach((z) => {
      list.box.push(part([side * 3.55, 0.42, z], [0.5, 0.12, 1.7], palette.bench))
      list.box.push(part([side * 3.82, 0.72, z], [0.1, 0.5, 1.7], palette.bench))
      list.box.push(part([side * 3.55, 0.18, z], [0.36, 0.36, 1.4], palette.lampPole))
    })
    // Benches round the fountain plaza.
    list.box.push(part([side * 8.2, 0.42, 9.5], [1.7, 0.12, 0.5], palette.bench))
    list.box.push(part([side * 8.2, 0.18, 9.5], [1.4, 0.36, 0.36], palette.lampPole))
  }

  // ---- The building ----
  const blocks = [
    { x: 0, z: -9.75, w: 13, d: 11.5, h: 8.2 },
    { x: -10.75, z: -10, w: 8.5, d: 9, h: 6.2 },
    { x: 10.75, z: -10, w: 8.5, d: 9, h: 6.2 },
  ]
  // Plinth under everything.
  list.box.push(part([0, floor / 2, -9.8], [31, floor, 12.4], palette.trim))
  blocks.forEach((block, index) => {
    const top = floor + block.h
    list.box.push(part([block.x, floor + block.h / 2, block.z], [block.w, block.h, block.d], index ? palette.wall : palette.wallDark))
    // Cornice and roof.
    list.box.push(part([block.x, top + 0.22, block.z], [block.w + 0.6, 0.44, block.d + 0.6], palette.trim))
    if (index === 0) list.hip.push(part([block.x, top + 0.44, block.z], [block.w + 0.9, 1.7, block.d + 0.9], palette.roofDark))
    else list.hip.push(part([block.x, top + 0.44, block.z], [block.w + 0.9, 2.6, block.d + 0.9], palette.roof))
  })

  // The wings: two floors of windows, pilasters and a string course.
  for (const side of [-1, 1]) {
    const front = -5.5 + 0.02
    list.box.push(part([side * 10.75, floor + 3.05, front + 0.08], [8.5, 0.22, 0.2], palette.trim))
    ;[7.85, 9.8, 11.7, 13.65].forEach((x) => {
      windowAt(list, side * x, floor + 0.55, front, 1.15, 2.05, palette)
      windowAt(list, side * x, floor + 3.6, front, 1.15, 1.75, palette)
    })
    ;[6.85, 8.8, 10.75, 12.7, 14.7].forEach((x) => {
      list.box.push(part([side * x, floor + 3.1, front + 0.1], [0.32, 6.2, 0.22], palette.trim))
    })
    // A side door with a warm glow on each wing's end.
    windowAt(list, side * 15.02, floor + 0.1, -10, 1.3, 2.6, palette, { rotation: [0, side * Math.PI / 2, 0], sill: false })
  }

  // The centre: tall windows behind the columns and the great door.
  const centreFront = -4 + 0.02
  ;[-4.6, -2.4, 2.4, 4.6].forEach((x) => windowAt(list, x, floor + 0.9, centreFront, 1.2, 4.2, palette))
  ;[-4.6, -2.4, 2.4, 4.6].forEach((x) => windowAt(list, x, floor + 5.6, centreFront, 1.2, 1.4, palette, { sill: false }))
  list.lit.push(part([0, floor + 1.7, centreFront], [1.9, 3.4, 0.14], palette.door))
  list.box.push(part([0, floor + 1.7, centreFront + 0.08], [0.1, 3.4, 0.06], palette.mullion))
  list.box.push(part([0, floor + 3.5, centreFront + 0.1], [2.5, 0.3, 0.25], palette.trim))

  // The banner over the door, with an open book on it.
  list.box.push(part([0, floor + 5.6, centreFront + 0.12], [2.1, 3.3, 0.08], palette.banner))
  list.box.push(part([0, floor + 7.3, centreFront + 0.16], [2.5, 0.16, 0.16], palette.mullion))
  ;[-1, 1].forEach((side) => {
    list.lit.push(part([side * 0.36, floor + 5.75, centreFront + 0.18], [0.66, 0.08, 0.04], palette.emblem, [0, 0, side * -0.35]))
    list.lit.push(part([side * 0.36, floor + 5.5, centreFront + 0.18], [0.66, 0.08, 0.04], palette.emblem, [0, 0, side * -0.35]))
  })
  list.lit.push(part([0, floor + 5.5, centreFront + 0.18], [0.06, 0.55, 0.04], palette.emblem))

  // Portico: floor, six columns, entablature, pediment.
  list.box.push(part([0, floor / 2, -2.6], [12.6, floor, 3], palette.trim))
  ;[-5.1, -3.05, -1.05, 1.05, 3.05, 5.1].forEach((x) => {
    list.cylinder.push(part([x, floor + 0.2, -1.9], [1.05, 0.4, 1.05], palette.trim))
    list.cylinder.push(part([x, floor + 3.3, -1.9], [0.8, 6, 0.8], palette.column))
    list.box.push(part([x, floor + 6.45, -1.9], [1.1, 0.3, 1.1], palette.trim))
  })
  list.box.push(part([0, floor + 7.05, -2.7], [12.8, 0.9, 2.9], palette.trim))
  list.box.push(part([0, floor + 7.55, -2.7], [13.2, 0.16, 3.1], palette.column))
  list.gable.push(part([0, floor + 7.63, -2.85], [13.2, 2.3, 3.2], palette.roof))
  list.gable.push(part([0, floor + 7.75, -1.22], [11.4, 1.9, 0.12], palette.trim))

  // Front steps.
  ;[0, 1, 2, 3].forEach((step) => {
    const h = floor * (1 - step / 4)
    list.box.push(part([0, h / 2, -0.95 + step * 0.55 + 0.275], [9.5 + step * 0.6, h, 0.55], step % 2 ? palette.trim : palette.column))
  })

  // Drum and dome over the reading hall.
  const domeZ = -10.4
  const drumBase = floor + 8.2 + 0.9
  list.round.push(part([0, drumBase + 0.8, domeZ], [7, 1.6, 7], palette.wall))
  list.round.push(part([0, drumBase + 1.7, domeZ], [7.6, 0.24, 7.6], palette.trim))
  for (let index = 0; index < 10; index += 1) {
    const angle = (index / 10) * Math.PI * 2
    windowAt(list, Math.sin(angle) * 3.52, drumBase + 0.35, domeZ + Math.cos(angle) * 3.52, 0.55, 0.9, palette, { rotation: [0, angle, 0], sill: false })
  }
  list.dome.push(part([0, drumBase + 1.8, domeZ], [7.2, 5.4, 7.2], palette.roof))
  list.cylinder.push(part([0, drumBase + 4.75, domeZ], [0.8, 0.9, 0.8], palette.trim))
  list.litBox.push(part([0, drumBase + 4.75, domeZ], [0.5, 0.5, 0.86], palette.window))
  list.cone.push(part([0, drumBase + 5.5, domeZ], [0.9, 0.8, 0.9], palette.roofDark))

  // ---- Fountain ----
  list.round.push(part([0, 0.35, 9.5], [7, 0.7, 7], palette.trim, octagon))
  list.litRound.push(part([0, 0.64, 9.5], [6.2, 0.06, 6.2], palette.water, octagon))
  list.cylinder.push(part([0, 1.1, 9.5], [0.8, 1.6, 0.8], palette.column))
  list.round.push(part([0, 1.95, 9.5], [2.8, 0.3, 2.8], palette.trim))
  list.litRound.push(part([0, 2.12, 9.5], [2.4, 0.05, 2.4], palette.water))
  list.cylinder.push(part([0, 2.55, 9.5], [0.36, 0.9, 0.36], palette.column))
  list.litRound.push(part([0, 3.05, 9.5], [0.24, 0.5, 0.24], palette.waterGlow))
  list.pool.push(part([0, 0.7, 9.5], [7, 1, 7], palette.waterGlow))
  sparks.push({ position: [0, 3.2, 9.5], color: palette.waterGlow, strength: 0.9 })
  sparks.push({ position: [0, 1.2, 9.5], color: palette.waterGlow, strength: 0.6 })

  // ---- The floating book's plinth (the book itself is FloatingBook) ----
  list.round.push(part([0, 0.15, 3.6], [4.6, 0.3, 4.6], palette.trim, octagon))
  list.round.push(part([0, 0.45, 3.6], [3.2, 0.3, 3.2], palette.column, octagon))
  list.cylinder.push(part([0, 0.95, 3.6], [1.2, 0.7, 1.2], palette.trim))
  list.litRound.push(part([0, 1.32, 3.6], [1.3, 0.04, 1.3], palette.holoGlow))
  list.pool.push(part([0, 0.32, 3.6], [6, 1, 6], palette.holoGlow))

  // ---- Lamps ----
  const lampSpots = [
    [-3.1, 2.1], [3.1, 2.1], [-3.1, 7.2], [3.1, 7.2], [-3.1, 12], [3.1, 12], [-3.1, 18.6], [3.1, 18.6],
    [-17.5, 7.7], [17.5, 7.7], [-9, 1.6], [9, 1.6], [-16.5, 1.6], [16.5, 1.6],
  ]
  lampSpots.forEach(([x, z]) => {
    list.cylinder.push(part([x, 1.35, z], [0.16, 2.7, 0.16], palette.lampPole))
    list.cylinder.push(part([x, 0.12, z], [0.42, 0.24, 0.42], palette.lampPole))
    list.litBox.push(part([x, 2.92, z], [0.34, 0.42, 0.34], palette.lampHead))
    list.cone.push(part([x, 3.25, z], [0.56, 0.3, 0.56], palette.lampPole))
    list.pool.push(part([x, 0.09, z], [4.6, 1, 4.6], palette.lampGlow))
    lamps.push({ position: [x, 2.92, z], color: palette.lampGlow, strength: 0.85 })
  })
  // Warm light spilling from the door and the windows onto the steps.
  list.pool.push(part([0, 0.08, 1.4], [10, 1, 6], palette.lampGlow))

  // ---- Pines ----
  const pineSpots = [
    // Behind the building.
    [-17, -17], [-12, -18.5], [-6.5, -19], [-1, -19.8], [4.5, -19.2], [10, -18.8], [15.5, -17.5],
    [-20, -12], [20, -12], [-20.5, -5], [20.5, -5], [-19.5, -15.5], [19.5, -15.5],
    // Around the lawns and the front corners.
    [-19.8, 2], [19.8, 2], [-19, 13], [19, 13], [-15.5, 19], [15.5, 19], [-9.5, 20.5], [9.5, 20.5],
    [-15, 4.6], [15, 4.6], [-7.5, 4.5], [7.5, 4.5], [-12.5, 16.8], [12.5, 16.8],
  ]
  pineSpots.forEach(([x, z], index) => {
    const key = `${x}:${z}`
    const size = 0.85 + hash(key) * 0.5
    const color = palette.pines[index % palette.pines.length]
    list.cylinder.push(part([x, 0.5 * size, z], [0.4 * size, size, 0.4 * size], palette.trunk))
    list.cone.push(part([x, 1.9 * size, z], [2.7 * size, 2.3 * size, 2.7 * size], color, [0, hash(key, 4), 0]))
    list.cone.push(part([x, 3.1 * size, z], [2.1 * size, 2 * size, 2.1 * size], color, [0, hash(key, 5), 0]))
    list.cone.push(part([x, 4.2 * size, z], [1.3 * size, 1.7 * size, 1.3 * size], color, [0, hash(key, 6), 0]))
  })
  // Low round shrubs by the steps.
  ;[-5.6, 5.6].forEach((x) => {
    list.cone.push(part([x, 0.6, 0.4], [1.4, 1.2, 1.4], palette.hedge))
  })

  delete list.lit
  return { parts: list, sparks, lamps }
}

export default function Exterior({ kit, palette, onEnter }) {
  const scene = useMemo(() => buildExterior(palette), [palette])
  return (
    <>
      <Parts kit={kit} parts={scene.parts} />
      <Glows items={scene.lamps} kit={kit} size={2.2} />
      <Glows items={scene.sparks} kit={kit} size={4.5} />
      <FloatingBook color={palette.holo} glow={palette.holoGlow} kit={kit} position={[0, 2.9, 3.6]} scale={1.5} tilt={0.6} />
      {/* One generous tap target over the building: tapping it goes in. */}
      <mesh
        material={kit.materials.hit}
        onClick={(event) => {
          if (event.delta > tapSlop) return
          event.stopPropagation()
          onEnter()
        }}
        onPointerOut={() => { document.body.style.cursor = '' }}
        onPointerOver={() => { document.body.style.cursor = 'pointer' }}
        position={[0, 7, -8]}
        scale={[31, 15, 15]}
      >
        <boxGeometry />
      </mesh>
    </>
  )
}
