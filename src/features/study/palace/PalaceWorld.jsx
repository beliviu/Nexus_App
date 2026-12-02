import { useMemo } from 'react'
import Instanced from './Instanced.jsx'
import { closedBuildingItems, treeItems } from './palaceLayout.js'

// Everything outside: the ground, a few trees and every building that is not
// open. Closed buildings are plain blocks (a handful of draw calls for the
// whole world); their rooms and objects are only built for the open one.

export function Ground({ assets, palette, radius }) {
  return (
    <mesh
      dispose={null}
      geometry={assets.geometries.ground}
      material={assets.materials.ground}
      material-color={palette.ground}
      position={[0, -0.01, 0]}
      scale={[radius, 1, radius]}
    />
  )
}

export function Trees({ assets, palace, palette }) {
  const { crowns, trunks } = useMemo(() => treeItems(palace, palette), [palace, palette])
  return (
    <>
      <Instanced geometry={assets.geometries.trunk} items={trunks} material={assets.materials.solid} />
      <Instanced geometry={assets.geometries.crown} items={crowns} material={assets.materials.solid} />
    </>
  )
}

export function ClosedBuildings({ assets, buildings, palette, onEnter }) {
  const items = useMemo(() => closedBuildingItems(buildings, palette), [buildings, palette])
  const { geometries, materials } = assets
  return (
    <>
      <Instanced geometry={geometries.box} items={items.boxes} material={materials.solid} />
      <Instanced geometry={geometries.roof} items={items.roofs} material={materials.solid} />
      <Instanced geometry={geometries.arch} items={items.arches} material={materials.solid} />
      <Instanced geometry={geometries.marker} items={items.markers} material={materials.flat} />
      <Instanced
        geometry={geometries.box}
        items={items.hits}
        material={materials.hit}
        onTap={(item) => onEnter(item.building.id)}
      />
    </>
  )
}
