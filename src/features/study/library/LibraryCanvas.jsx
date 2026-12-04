import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { LibraryBig } from 'lucide-react'
import CameraRig from './CameraRig.jsx'
import Exterior from './Exterior.jsx'
import Interior from './Interior.jsx'
import { useLibraryKit } from './libraryKit.js'
import { bookView, exteriorView, fovFor, hallView, shelfSize, shelfView, toWorld } from './libraryLayout.js'
import { readPalette } from './libraryTheme.js'
import { LabelLayer, LabelProjector } from './SceneLabels.jsx'

// The 3D part of the Mind Palace. Loaded on its own (React.lazy) so three.js
// stays out of the app bundle until someone opens the library.
//
// Light on purpose: renders only when something changes (frameloop="demand"),
// no shadows, no post-processing, no downloaded models, textures, fonts or HDRs.

// Narrow screens get a wider lens, so a portrait phone still sees the building.
// Panels over the canvas (bottom, right) shift the picture's centre into the
// part that stays visible.
function Lens({ inside, bottom, right }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    camera.fov = fovFor(size.width / Math.max(1, size.height))
    camera.near = inside ? 0.1 : 0.5
    camera.far = inside ? 260 : 400
    if (bottom || right) camera.setViewOffset(size.width, size.height, right / 2, bottom / 2, size.width, size.height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    invalidate()
  }, [bottom, camera, inside, invalidate, right, size])
  return null
}

// Phones drop the WebGL context to save memory; tell the page so it can offer a reload.
function ContextWatch({ onLost, onRestored }) {
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const lost = (event) => {
      event.preventDefault()
      onLost?.()
    }
    const restored = () => {
      onRestored?.()
      invalidate()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [canvas, invalidate, onLost, onRestored])
  return null
}

const outsideLimits = { minDistance: 14, maxDistance: 120, minPolar: 0.3, maxPolar: 1.32, reach: [[-24, 0, -22], [24, 14, 24]] }

function Scene({ mode, library, hall, layouts, shelfIndex, selectedNoteId, theme, reducedMotion, insets, resetToken, onEnter, onShelf, onBook }) {
  const kit = useLibraryKit()
  const palette = useMemo(() => readPalette(theme), [theme])
  const size = useThree((state) => state.size)
  const bottom = Math.min(insets?.bottom ?? 0, size.height * 0.75)
  const right = Math.min(insets?.right ?? 0, size.width * 0.7)
  const frame = { width: Math.max(1, size.width), height: Math.max(1, size.height), bottom, right }
  const inside = mode === 'inside'
  const shelf = inside ? library.shelves[shelfIndex] ?? null : null
  const slot = shelf ? hall.slots[shelfIndex] : null
  const placed = shelf && selectedNoteId
    ? layouts.get(shelf.id)?.books.find((item) => item.book.id === selectedNoteId) ?? null
    : null

  let view
  if (!inside) view = exteriorView(frame)
  else if (placed) view = bookView(slot, placed, frame)
  else if (slot) view = shelfView(slot, frame)
  else view = hallView(hall, frame)
  // Same place: a data reload that changes nothing here doesn't move the camera.
  const viewKey = `${view.position.map((value) => value.toFixed(2))}|${view.target.map((value) => value.toFixed(2))}`
  const stableView = useMemo(() => view, [viewKey])

  const limits = useMemo(() => {
    if (!inside) return outsideLimits
    const reach = hall.hallRadius - 2
    return { minDistance: 1, maxDistance: hall.hallRadius * 1.4, minPolar: 0.35, maxPolar: 1.95, reach: [[-reach, 0.5, -reach], [reach, 9, reach]] }
  }, [hall.hallRadius, inside])

  return (
    <>
      {inside && <fog args={[palette.dark ? '#28214a' : '#d9d1ea', hall.hallRadius * 1.5, hall.hallRadius * 4.5]} attach="fog" />}
      <hemisphereLight args={[palette.sky, palette.skyGround, palette.skyIntensity]} />
      <directionalLight color={palette.sun} intensity={palette.sunIntensity} position={inside ? [6, 20, 14] : [-30, 45, 40]} />
      <Lens bottom={bottom} inside={inside} right={right} />
      <CameraRig animate={!reducedMotion} key={mode} limits={limits} token={resetToken} view={stableView} />
      {inside ? (
        <Interior
          focusedId={shelf?.id ?? null}
          hall={hall}
          kit={kit}
          layouts={layouts}
          onBook={onBook}
          onShelf={onShelf}
          palette={palette}
          selectedNoteId={selectedNoteId}
          shelves={library.shelves}
        />
      ) : (
        <Exterior kit={kit} onEnter={onEnter} palette={palette} />
      )}
    </>
  )
}

function plural(count, word) {
  return `${count} ${count === 1 ? word : `${word}s`}`
}

function labelAnchors({ mode, library, hall, layouts, shelfIndex, selectedNoteId }) {
  if (mode !== 'inside') {
    return [{
      id: 'library',
      position: [0, 16.9, -10.4],
      className: 'is-place',
      content: <><LibraryBig aria-hidden="true" size={15} /><span>Grand Library</span></>,
    }]
  }
  if (selectedNoteId) return []
  const shelf = library.shelves[shelfIndex]
  if (shelf) {
    const slot = hall.slots[shelfIndex]
    return layouts.get(shelf.id).sectionMarks.map((mark) => ({
      id: `section:${mark.id}`,
      position: toWorld(slot, [mark.x + 0.15, mark.y + 0.72, shelfSize.depth / 2]),
      className: 'is-section',
      content: <span>{mark.title}</span>,
    }))
  }
  return library.shelves.map((item, index) => {
    const layout = layouts.get(item.id)
    return {
      id: `shelf:${item.id}`,
      position: toWorld(hall.slots[index], [0, shelfSize.height + 1.05, 0.1]),
      className: 'is-shelf',
      content: (
        <>
          <i className={`library-dot study-tone-${item.color}`} />
          <span>{item.title}</span>
          <small>{item.books.length ? plural(item.books.length, 'note') : 'Empty'}{layout.hidden > 0 ? ` · +${layout.hidden}` : ''}</small>
        </>
      ),
    }
  })
}

export default function LibraryCanvas({ onMiss, onContextLost, onContextRestored, ...sceneProps }) {
  const { mode, library, hall, layouts, shelfIndex, selectedNoteId } = sceneProps
  const elements = useRef(new Map()).current
  const anchors = useMemo(
    () => labelAnchors({ mode, library, hall, layouts, shelfIndex, selectedNoteId }),
    [hall, layouts, library, mode, selectedNoteId, shelfIndex],
  )
  return (
    <>
      <Canvas
        aria-label={mode === 'inside' ? 'The reading hall of the Grand Library, with one bookshelf per course' : 'The Grand Library, seen from its courtyard'}
        camera={{ fov: 50, near: 0.5, far: 400, position: [0, 30, 60] }}
        dpr={[1, 1.5]}
        flat
        frameloop="demand"
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onPointerMissed={onMiss}
        role="img"
      >
        <ContextWatch onLost={onContextLost} onRestored={onContextRestored} />
        <Scene {...sceneProps} />
        <LabelProjector anchors={anchors} elements={elements} />
      </Canvas>
      <LabelLayer anchors={anchors} elements={elements} />
    </>
  )
}
