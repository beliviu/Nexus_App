import { Color } from 'three'
import { shapeKinds, shapeOf } from './palaceAssets.js'

// Turns the palace model (positions only) into instance lists for the scene:
// what to draw, where and in which colour. Pure functions of the data and the
// palette, so the scene only rebuilds them when one of those changes.

export const plinthHeight = 0.35
export const slabTop = 0.55
export const tileTop = 0.63

const doorWidth = 2.6
const roomDoor = 2.6

function mix(a, b, amount) {
  return new Color(a).lerp(new Color(b), amount)
}

export function buildingColors(building, palette) {
  const course = palette.course(building.color)
  if (palette.dark) {
    const wall = mix('#2d2c37', course, 0.2)
    return {
      course,
      wall,
      upper: mix(wall, '#ffffff', 0.05),
      band: mix(course, wall, 0.35),
      roof: mix(course, '#1d1c25', 0.32),
      door: mix(course, '#121118', 0.55),
      window: mix(course, '#f3e6c4', 0.55),
      roomWall: mix('#3a3945', course, 0.14),
      tile: mix(palette.floor, course, 0.05),
      tileActive: mix(palette.floor, course, 0.12),
    }
  }
  const wall = mix('#fbfaf8', course, 0.16)
  return {
    course,
    wall,
    upper: mix(wall, '#ffffff', 0.4),
    band: mix(course, wall, 0.25),
    roof: mix(course, '#ffffff', 0.08),
    door: mix(course, '#2b2836', 0.45),
    window: mix(course, '#3c3948', 0.5),
    roomWall: mix('#f1eff5', course, 0.22),
    tile: mix(palette.floor, course, 0.08),
    tileActive: mix(palette.floor, course, 0.22),
  }
}

export function roofHeight(building) {
  return Math.min(building.width, building.depth) * 0.2
}

export function buildingTop(building) {
  return plinthHeight + building.height + roofHeight(building)
}

// Closed buildings: the simple blocks seen from outside. World coordinates.
export function closedBuildingItems(buildings, palette) {
  const boxes = []
  const roofs = []
  const arches = []
  const markers = []
  const hits = []
  buildings.forEach((building) => {
    const [x, , z] = building.position
    const { width: w, depth: d, height: h } = building
    const colors = buildingColors(building, palette)
    const lower = h * 0.6
    const upper = h * 0.4
    const front = z + d / 2
    boxes.push(
      { position: [x, plinthHeight / 2, z], scale: [w + 2, plinthHeight, d + 2], color: palette.plinth },
      { position: [x, plinthHeight + lower / 2, z], scale: [w, lower, d], color: colors.wall },
      { position: [x, plinthHeight + lower, z], scale: [w + 0.5, 0.35, d + 0.5], color: colors.band },
      { position: [x, plinthHeight + lower + upper / 2, z], scale: [w * 0.72, upper, d * 0.72], color: colors.upper },
      // The entrance: a tall door with a round arch on the front face.
      { position: [x, plinthHeight + 1.6, front + 0.12], scale: [doorWidth, 3.2, 0.4], color: colors.door },
    )
    arches.push({ position: [x, plinthHeight + 3.2, front + 0.12], scale: [doorWidth, doorWidth * 0.9, 0.4], color: colors.door })
    roofs.push({ position: [x, plinthHeight + h, z], scale: [w * 0.8, roofHeight(building), d * 0.8], color: colors.roof })

    // A row of windows on the front and the sides, a quiet "library" cue.
    const windowHeight = Math.min(1.8, lower * 0.4)
    const windowY = plinthHeight + lower * 0.55
    const frontCount = Math.max(0, Math.floor((w - 3) / 3.2))
    for (let index = 0; index < frontCount; index += 1) {
      const wx = (index - (frontCount - 1) / 2) * 3.2
      if (Math.abs(wx) < doorWidth) continue
      boxes.push({ position: [x + wx, windowY, front + 0.05], scale: [1.1, windowHeight, 0.15], color: colors.window })
    }
    const sideCount = Math.max(0, Math.floor((d - 3) / 3.2))
    for (let index = 0; index < sideCount; index += 1) {
      const wz = z + (index - (sideCount - 1) / 2) * 3.2
      boxes.push(
        { position: [x - w / 2 - 0.05, windowY, wz], scale: [0.15, windowHeight, 1.1], color: colors.window },
        { position: [x + w / 2 + 0.05, windowY, wz], scale: [0.15, windowHeight, 1.1], color: colors.window },
      )
    }

    if (building.needsReview > 0) {
      const size = markerSize(building)
      markers.push({ position: [x, buildingTop(building) + size * 1.6, z], scale: size, color: palette.review })
    }
    // The tap target reaches up over the label, which lets taps through.
    const reach = labelHeight(building) + 2.5
    hits.push({ building, position: [x, reach / 2, z], scale: [w + 2, reach, d + 2.6] })
  })
  return { boxes, roofs, arches, markers, hits }
}

// The focused building with its roof lifted off: rooms, low walls and doors.
// Coordinates are relative to the building.
export function openBuildingItems(building, roomId, palette) {
  const { width: w, depth: d } = building
  const colors = buildingColors(building, palette)
  const wallHeight = 1.4
  const wallY = slabTop + wallHeight / 2
  const gap = 4
  const sideLength = (w - gap) / 2
  const boxes = [
    { position: [0, plinthHeight / 2, 0], scale: [w + 2, plinthHeight, d + 2], color: palette.plinth },
    { position: [0, plinthHeight + 0.1, 0], scale: [w, 0.2, d], color: palette.floor },
    { position: [0, wallY, -d / 2 + 0.2], scale: [w, wallHeight, 0.4], color: colors.wall },
    { position: [-w / 2 + 0.2, wallY, 0], scale: [0.4, wallHeight, d], color: colors.wall },
    { position: [w / 2 - 0.2, wallY, 0], scale: [0.4, wallHeight, d], color: colors.wall },
    { position: [-(gap / 2 + sideLength / 2), wallY, d / 2 - 0.2], scale: [sideLength, wallHeight, 0.4], color: colors.wall },
    { position: [gap / 2 + sideLength / 2, wallY, d / 2 - 0.2], scale: [sideLength, wallHeight, 0.4], color: colors.wall },
  ]
  const hits = []

  building.rooms.forEach((room) => {
    const [rx, , rz] = room.position
    const s = room.size
    const active = room.id === roomId
    const roomWallHeight = 0.9
    const ry = slabTop + roomWallHeight / 2
    const segment = (s - roomDoor) / 2
    const doorX = roomDoor / 2 + 0.16
    boxes.push(
      { position: [rx, slabTop + 0.04, rz], scale: [s, 0.08, s], color: active ? colors.tileActive : colors.tile },
      { position: [rx, ry, rz - s / 2], scale: [s, roomWallHeight, 0.22], color: colors.roomWall },
      { position: [rx - s / 2, ry, rz], scale: [0.22, roomWallHeight, s], color: colors.roomWall },
      { position: [rx + s / 2, ry, rz], scale: [0.22, roomWallHeight, s], color: colors.roomWall },
      { position: [rx - (roomDoor / 2 + segment / 2), ry, rz + s / 2], scale: [segment, roomWallHeight, 0.22], color: colors.roomWall },
      { position: [rx + roomDoor / 2 + segment / 2, ry, rz + s / 2], scale: [segment, roomWallHeight, 0.22], color: colors.roomWall },
      // The room's door: two posts and a lintel in the course colour.
      { position: [rx - doorX, slabTop + 1.2, rz + s / 2], scale: [0.32, 2.4, 0.32], color: colors.course },
      { position: [rx + doorX, slabTop + 1.2, rz + s / 2], scale: [0.32, 2.4, 0.32], color: colors.course },
      { position: [rx, slabTop + 2.4, rz + s / 2], scale: [doorX * 2 + 0.32, 0.32, 0.32], color: colors.course },
    )
    hits.push({ room, position: [rx, slabTop + 0.3, rz + 0.3], scale: [s, 0.6, s + 0.6] })
  })
  return { boxes, hits }
}

// Knowledge objects of one building, relative to the building.
export function objectItems(building, selectedId, palette) {
  const shapes = Object.fromEntries(shapeKinds.map((kind) => [kind, []]))
  const pedestals = []
  const halos = []
  const hits = []
  let selected = null
  const course = palette.course(building.color)
  const pedestal = palette.dark ? '#77748a' : '#e9e7ef'

  building.rooms.forEach((room) => {
    room.objects.forEach((object) => {
      const x = room.position[0] + object.position[0]
      const z = room.position[2] + object.position[2]
      const isSelected = object.id === selectedId
      const kind = shapeOf(object)
      const statusColor = object.kind === 'note' ? course : palette.status[object.status ?? 'new'] ?? palette.status.new
      const lift = isSelected ? 0.18 : 0
      pedestals.push({ position: [x, tileTop + 0.275 + lift / 2, z], color: pedestal, scale: [1, 1 + lift * 2, 1] })
      shapes[kind].push({
        position: [x, tileTop + 0.55 + (kind === 'note' ? 0.15 : 0.58) + lift, z],
        scale: isSelected ? 1.22 : 1,
        color: statusColor,
      })
      if (object.kind === 'node') {
        halos.push({ position: [x, tileTop + 0.01, z], scale: isSelected ? 1.25 : 1, color: statusColor })
      }
      hits.push({ object, position: [x, tileTop + 1.2, z], scale: [2, 2.4, 2] })
      if (isSelected) selected = { object, position: [x, tileTop, z] }
    })
  })
  return { shapes, pedestals, halos, hits, selected }
}

// Where the few HTML labels float, in world coordinates. Overview: one per
// building. Inside: one per other room of the open building, plus the
// selected object.
export function labelAnchors(palace, building, room, selectedId) {
  if (!building) {
    return palace.buildings.map((item) => ({
      id: `building:${item.id}`,
      kind: 'building',
      building: item,
      position: [item.position[0], labelHeight(item), item.position[2]],
    }))
  }
  const [bx, , bz] = building.position
  const anchors = building.rooms
    .filter((item) => item.id !== room?.id)
    .map((item) => ({
      id: `room:${item.id}`,
      kind: 'room',
      room: item,
      quiet: Boolean(room),
      // Over the middle of the room, like a sign hanging from the ceiling.
      position: [bx + item.position[0], slabTop + 2.2, bz + item.position[2]],
    }))
  const object = room?.objects.find((item) => item.id === selectedId)
  if (object) {
    anchors.push({
      id: `object:${object.id}`,
      kind: 'object',
      object,
      position: [bx + room.position[0] + object.position[0], tileTop + 2.2, bz + room.position[2] + object.position[2]],
    })
  }
  return anchors
}

function labelHeight(building) {
  return buildingTop(building) + (building.needsReview ? markerSize(building) * 2 + 3 : 2.2)
}

export function markerSize(building) {
  return Math.max(1, Math.min(building.width, building.depth) * 0.05)
}

// Small deterministic hash, so the same world always grows the same trees.
function hash(a, b) {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return value - Math.floor(value)
}

export function treeItems(palace, palette) {
  const crowns = []
  const trunks = []
  const spacing = 7
  const reach = palace.extent + 34
  const steps = Math.ceil(reach / spacing)
  const blocked = (px, pz) => palace.buildings.some((building) => {
    const [bx, , bz] = building.position
    const halfW = building.width / 2 + 4
    const halfD = building.depth / 2 + 4
    if (Math.abs(px - bx) < halfW && Math.abs(pz - bz) < halfD) return true
    // Keep the walk up to each entrance clear.
    return Math.abs(px - bx) < 5 && pz > bz && pz < bz + building.depth / 2 + 12
  })
  const leaf = new Color(palette.tree)
  const ground = new Color(palette.ground)
  for (let ix = -steps; ix <= steps; ix += 1) {
    for (let iz = -steps; iz <= steps; iz += 1) {
      const keep = hash(ix, iz)
      if (keep > 0.2) continue
      const px = ix * spacing + (hash(iz, ix) - 0.5) * spacing * 0.8
      const pz = iz * spacing + (hash(ix + 7, iz - 3) - 0.5) * spacing * 0.8
      if (Math.hypot(px, pz) > reach || blocked(px, pz)) continue
      const size = 0.8 + hash(ix - 5, iz + 9) * 0.6
      const height = 2.6 + hash(ix + 11, iz) * 1.8
      trunks.push({ position: [px, 0, pz], scale: [size, 1.1, size], color: palette.trunk })
      crowns.push({
        position: [px, 1, pz],
        scale: [1.35 * size, height, 1.35 * size],
        color: leaf.clone().lerp(ground, (palette.dark ? 0.45 : 0.3) + hash(iz - 2, ix) * 0.25),
      })
    }
  }
  return { crowns, trunks }
}
