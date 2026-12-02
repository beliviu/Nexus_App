import { useEffect, useMemo } from 'react'
import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  TetrahedronGeometry,
  TorusGeometry,
} from 'three'

// Every mesh in the palace is drawn from this small kit. Shapes are shared by
// instanced meshes (one draw call per shape, however many copies), so they
// are created once per canvas and disposed when the canvas goes away.

function roofGeometry() {
  // A four-sided pyramid with a 1 x 1 base sitting on y = 0.
  const geometry = new ConeGeometry(Math.SQRT1_2, 1, 4, 1)
  geometry.rotateY(Math.PI / 4)
  geometry.translate(0, 0.5, 0)
  return geometry
}

function archGeometry() {
  // The upper half of a disc, 1 wide and 1 deep, flat side on y = 0.
  const geometry = new CylinderGeometry(0.5, 0.5, 1, 12, 1, false, 0, Math.PI)
  geometry.rotateX(Math.PI / 2)
  geometry.rotateZ(Math.PI / 2)
  return geometry
}

function createAssets() {
  const halo = new CircleGeometry(0.95, 20)
  halo.rotateX(-Math.PI / 2)
  const ring = new TorusGeometry(1.02, 0.07, 6, 28)
  ring.rotateX(Math.PI / 2)
  const crown = new ConeGeometry(1, 1, 6, 1)
  crown.translate(0, 0.5, 0)
  const trunk = new CylinderGeometry(0.18, 0.24, 1, 5, 1)
  trunk.translate(0, 0.5, 0)
  const ground = new CircleGeometry(1, 48)
  ground.rotateX(-Math.PI / 2)

  // Knowledge objects: one quiet shape per concept type, books for notes.
  const definition = new BoxGeometry(0.78, 0.98, 0.18)
  const reference = new CylinderGeometry(0.26, 0.26, 1.05, 8)
  reference.rotateZ(Math.PI / 2)
  const example = new CylinderGeometry(0.48, 0.48, 0.62, 6)
  const process = new TorusGeometry(0.4, 0.15, 6, 14)
  const note = new BoxGeometry(0.95, 0.3, 1.18)
  note.rotateY(0.25)

  const geometries = {
    box: new BoxGeometry(1, 1, 1),
    roof: roofGeometry(),
    arch: archGeometry(),
    marker: new OctahedronGeometry(0.8, 0),
    ground,
    crown,
    trunk,
    halo,
    ring,
    pedestal: new CylinderGeometry(0.42, 0.5, 0.55, 8),
    shapes: {
      concept: new IcosahedronGeometry(0.54, 0),
      definition,
      formula: new TetrahedronGeometry(0.64, 0),
      example,
      process,
      reference,
      note,
      other: new DodecahedronGeometry(0.5, 0),
    },
  }

  const materials = {
    // White base colour: every instance brings its own colour.
    solid: new MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
    glow: new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, depthWrite: false }),
    flat: new MeshBasicMaterial({ color: '#ffffff' }),
    ring: new MeshBasicMaterial({ color: '#ffffff' }),
    // Invisible tap targets: raycast like any mesh, never drawn.
    hit: new MeshBasicMaterial({ visible: false }),
    ground: new MeshLambertMaterial({ color: '#ffffff' }),
  }
  return { geometries, materials }
}

function disposeAll(value) {
  if (!value || typeof value !== 'object') return
  if (typeof value.dispose === 'function') {
    value.dispose()
    return
  }
  Object.values(value).forEach(disposeAll)
}

export function usePalaceAssets() {
  const assets = useMemo(createAssets, [])
  useEffect(() => () => disposeAll(assets), [assets])
  return assets
}

export const shapeKinds = ['concept', 'definition', 'formula', 'example', 'process', 'reference', 'note', 'other']

export function shapeOf(object) {
  if (object.kind === 'note') return 'note'
  return shapeKinds.includes(object.nodeType) ? object.nodeType : 'other'
}
