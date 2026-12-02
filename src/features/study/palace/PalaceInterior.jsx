import { useMemo } from 'react'
import Instanced from './Instanced.jsx'
import { shapeKinds } from './palaceAssets.js'
import { objectItems, openBuildingItems, tileTop } from './palaceLayout.js'

// The open building: its roof is off, so the camera looks down into the rooms
// (floor tiles with low walls and a door) and the knowledge objects on their
// pedestals. Only this one building is built in full detail.
export default function PalaceInterior({ assets, building, roomId, selectedId, palette, onRoom, onObject }) {
  const { geometries, materials } = assets
  const shell = useMemo(() => openBuildingItems(building, roomId, palette), [building, palette, roomId])
  const objects = useMemo(() => objectItems(building, selectedId, palette), [building, palette, selectedId])
  const selected = objects.selected

  return (
    <group position={building.position}>
      <Instanced geometry={geometries.box} items={shell.boxes} material={materials.solid} />
      <Instanced geometry={geometries.pedestal} items={objects.pedestals} material={materials.solid} />
      {shapeKinds.map((kind) => (
        <Instanced geometry={geometries.shapes[kind]} items={objects.shapes[kind]} key={kind} material={materials.solid} />
      ))}
      <Instanced geometry={geometries.halo} items={objects.halos} material={materials.glow} renderOrder={1} />

      {/* Tap targets, drawn as nothing. Objects sit above the room floors, so they win the tap. */}
      <Instanced geometry={geometries.box} items={shell.hits} material={materials.hit} onTap={(item) => onRoom(item.room)} />
      <Instanced geometry={geometries.box} items={objects.hits} material={materials.hit} onTap={(item) => onObject(item.object)} />

      {selected && (
        <mesh
          dispose={null}
          geometry={geometries.ring}
          material={materials.ring}
          material-color={palette.accent}
          position={[selected.position[0], tileTop + 0.04, selected.position[2]]}
        />
      )}
    </group>
  )
}
