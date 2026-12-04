import { useEffect, useMemo } from 'react'
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointsMaterial,
  SphereGeometry,
} from 'three'

// Every mesh in the library is drawn from this small kit. Shapes are shared
// by instanced meshes (one draw call per shape and material, however many
// copies), created once per canvas and disposed when the canvas goes away.
// Unit sizes: a part's scale is its size in world units.

// A hip roof on a 1 x 1 base at y = 0, its ridge along x at y = 1.
function hipRoof() {
  const r = 0.28
  const p = {
    a: [-0.5, 0, 0.5], b: [0.5, 0, 0.5], c: [0.5, 0, -0.5], d: [-0.5, 0, -0.5],
    l: [-r, 1, 0], k: [r, 1, 0],
  }
  const faces = [
    [p.a, p.b, p.k], [p.a, p.k, p.l], // front
    [p.c, p.d, p.l], [p.c, p.l, p.k], // back
    [p.b, p.c, p.k], // right
    [p.d, p.a, p.l], // left
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(faces.flat(2), 3))
  geometry.computeVertexNormals()
  return geometry
}

// A triangular gable (pediment): 1 wide along x, 1 deep along z, apex at y = 1.
function gable() {
  const geometry = new CylinderGeometry(0.5, 0.5, 1, 3, 1)
  geometry.rotateX(Math.PI / 2)
  geometry.rotateZ(Math.PI)
  geometry.scale(2 / Math.sqrt(3), 4 / 3, 1)
  geometry.translate(0, 1 / 3, 0)
  return geometry
}

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.14)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new CanvasTexture(canvas)
}

function createKit() {
  const glow = glowTexture()
  const disc = new PlaneGeometry(1, 1)
  disc.rotateX(-Math.PI / 2)
  const pane = new PlaneGeometry(1, 1)

  const geometries = {
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 8, 1),
    round: new CylinderGeometry(0.5, 0.5, 1, 20, 1),
    cone: new ConeGeometry(0.5, 1, 7, 1),
    hip: hipRoof(),
    gable: gable(),
    dome: new SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    sphere: new SphereGeometry(0.5, 8, 6),
    disc,
    pane,
  }

  const materials = {
    // White base colours: every instance brings its own colour.
    solid: new MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
    // Unlit: windows, lamps, water, the floating book. They read as light.
    lit: new MeshBasicMaterial({ color: '#ffffff' }),
    // The hall's walls and dome are seen from inside.
    inside: new MeshLambertMaterial({ color: '#ffffff', flatShading: true, side: BackSide }),
    holo: new MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false,
    }),
    pool: new MeshBasicMaterial({
      color: '#ffffff', map: glow, transparent: true, blending: AdditiveBlending, depthWrite: false,
    }),
    spark: new PointsMaterial({
      size: 1, map: glow, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false,
    }),
    // Invisible tap targets: raycast like any mesh, never drawn.
    hit: new MeshBasicMaterial({ visible: false }),
  }
  return { geometries, materials, textures: { glow } }
}

function disposeAll(value) {
  if (!value || typeof value !== 'object') return
  if (typeof value.dispose === 'function') {
    value.dispose()
    return
  }
  Object.values(value).forEach(disposeAll)
}

export function useLibraryKit() {
  const kit = useMemo(createKit, [])
  useEffect(() => () => disposeAll(kit), [kit])
  return kit
}
