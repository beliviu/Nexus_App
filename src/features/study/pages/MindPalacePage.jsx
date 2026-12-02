import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStudy } from '../hooks/StudyContext.jsx'
import usePalace from '../hooks/usePalace.js'
import { createNode } from '../services/knowledgeService.js'
import { lobbyId } from '../utils/palaceModel.js'
import useFillHeight from '../tree/useFillHeight.js'
import PalaceCreateDialog from '../palace/PalaceCreateDialog.jsx'
import PalaceLegend from '../palace/PalaceLegend.jsx'
import PalaceObjectCard from '../palace/PalaceObjectCard.jsx'
import PalaceSearch from '../palace/PalaceSearch.jsx'
import PalaceStrip from '../palace/PalaceStrip.jsx'
import PalaceToolbar from '../palace/PalaceToolbar.jsx'
import { useDocumentTheme, useReducedMotion } from '../palace/palaceTheme.js'
import {
  CanvasBoundary,
  hasWebGL,
  PalaceEmpty,
  PalaceFailed,
  PalaceLoading,
  PalaceLost,
  PalaceNo3D,
} from '../palace/PalaceStates.jsx'

const loadCanvas = () => import('../palace/PalaceCanvas.jsx')

function plural(count, word) {
  return `${count} ${count === 1 ? word : `${word}s`}`
}

// /study/palace?course=<id>&room=<id>
// World -> Building (course) -> Room (topic) -> Object (concept or note).
// The place lives in the URL, so the phone's Back button walks back out.
export default function MindPalacePage() {
  const { userId, courses, topics, refresh } = useStudy()
  const { palace, loading, error, reload } = usePalace()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const theme = useDocumentTheme()
  const reducedMotion = useReducedMotion()
  const pageRef = useRef(null)
  useFillHeight(pageRef)

  const [selectedId, setSelectedId] = useState(null)
  const [panel, setPanel] = useState(null)
  const [creating, setCreating] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  const webgl = useMemo(hasWebGL, [])
  // A fresh lazy() per attempt, so "Try again" asks for a chunk that failed to load again.
  const PalaceCanvas = useMemo(() => lazy(loadCanvas), [attempt])

  const building = palace.buildings.find((item) => item.id === params.get('course')) ?? null
  const room = building?.rooms.find((item) => item.id === params.get('room')) ?? null
  // Objects are picked inside a room; leaving the room drops the selection.
  const selected = room?.objects.find((object) => object.id === selectedId) ?? null

  const go = useCallback((buildingId, roomId = null, objectId = null) => {
    setSelectedId(objectId)
    const next = {}
    if (buildingId) next.course = buildingId
    if (buildingId && roomId) next.room = roomId
    setParams(next)
  }, [setParams])

  const openObject = useCallback((object) => {
    if (object.noteId) navigate(`/study/note/${object.noteId}`)
  }, [navigate])

  const handleObject = useCallback((object) => {
    if (room && object.roomId === room.id && object.courseId === building?.id) {
      // Tap selects; tapping the selected object again opens its note.
      if (selectedId === object.id) openObject(object)
      else setSelectedId(object.id)
      return
    }
    go(object.courseId, object.roomId, object.id)
  }, [building?.id, go, openObject, room, selectedId])

  const handleRoom = useCallback((buildingId, roomId) => {
    if (room && room.id === roomId && building?.id === buildingId) setSelectedId(null)
    else go(buildingId, roomId)
  }, [building?.id, go, room])

  const handleBuilding = useCallback((buildingId) => go(buildingId), [go])
  const handleMiss = useCallback(() => setSelectedId(null), [])
  const handleLost = useCallback(() => setContextLost(true), [])
  const handleRestored = useCallback(() => setContextLost(false), [])

  function toggle(name) {
    setPanel((current) => (current === name ? null : name))
  }

  function showOverview() {
    if (building) go(null)
    // Already there: re-frame the world, in case the camera wandered off.
    else setResetToken((token) => token + 1)
  }

  // Esc closes a panel, then the selection, then walks one level out.
  useEffect(() => {
    function handleKey(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || creating) return
      if (document.querySelector('dialog[open]')) return
      if (panel) setPanel(null)
      else if (selected) setSelectedId(null)
      else if (room) go(building.id)
      else if (building) go(null)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [building, creating, go, panel, room, selected])

  async function handleCreate(courseId, input) {
    const node = await createNode(userId, courseId, input)
    await Promise.all([reload(), refresh({ quiet: true })])
    setCreating(false)
    setPanel(null)
    go(courseId, input.topic_id ?? lobbyId, `node:${node.id}`)
  }

  const activeCourses = courses.filter((course) => !course.archived)
  const roomCount = palace.buildings.reduce((sum, item) => sum + item.rooms.length, 0)
  const objectCount = palace.buildings.reduce((sum, item) => sum + item.objectCount, 0)
  const reviewCount = palace.buildings.reduce((sum, item) => sum + item.needsReview, 0)
  const hasWorld = palace.buildings.length > 0

  let stage
  if (loading && !hasWorld) stage = <PalaceLoading label="Finding your courses…" />
  else if (error && !hasWorld) stage = <PalaceFailed message={error} onRetry={() => { reload(); refresh() }} />
  else if (!hasWorld) stage = <PalaceEmpty />
  else if (!webgl) {
    stage = <PalaceNo3D reason="This browser or device can’t show 3D graphics (WebGL is off or not supported). Your concepts are all in the Knowledge Tree." />
  } else {
    stage = (
      <>
        <div className="palace-canvas">
          <CanvasBoundary onRetry={() => setAttempt((value) => value + 1)}>
            <Suspense fallback={<PalaceLoading />}>
              <PalaceCanvas
                building={building}
                key={attempt}
                onBuilding={handleBuilding}
                onContextLost={handleLost}
                onContextRestored={handleRestored}
                onMiss={handleMiss}
                onObject={handleObject}
                onRoom={handleRoom}
                palace={palace}
                reducedMotion={reducedMotion}
                resetToken={resetToken}
                room={room}
                selectedId={selected?.id ?? null}
                theme={theme}
              />
            </Suspense>
          </CanvasBoundary>
        </div>
        <PalaceToolbar
          building={building}
          onBuilding={(id) => go(id)}
          onOverview={showOverview}
          onToggle={toggle}
          onWorld={() => go(null)}
          panel={panel}
          room={room}
        />
        {panel === 'search' && (
          <PalaceSearch
            onClose={() => setPanel(null)}
            onPick={(result) => {
              setPanel(null)
              go(result.building.id, result.room.id, result.object.id)
            }}
            palace={palace}
          />
        )}
        {panel === 'legend' && <PalaceLegend onClose={() => setPanel(null)} />}
        <div className="palace-bottom">
          {selected && (
            <PalaceObjectCard
              key={selected.id}
              object={selected}
              onClose={() => setSelectedId(null)}
              onOpen={openObject}
              room={room}
            />
          )}
          <PalaceStrip
            building={building}
            onBuilding={handleBuilding}
            onCreate={() => setCreating(true)}
            onObject={handleObject}
            onRoom={handleRoom}
            palace={palace}
            room={room}
            selectedId={selected?.id ?? null}
          />
        </div>
        {contextLost && (
          <PalaceLost
            onReload={() => {
              setContextLost(false)
              setAttempt((value) => value + 1)
            }}
          />
        )}
      </>
    )
  }

  return (
    <section className="module-page palace-page" ref={pageRef}>
      <header className="palace-header">
        <div className="palace-title">
          <h1>Mind Palace</h1>
          {hasWorld && (
            <p>
              {plural(palace.buildings.length, 'building')} · {plural(roomCount, 'room')} · {plural(objectCount, 'object')}
              {reviewCount > 0 && <span className="palace-wide-only"> · {reviewCount} to review</span>}
            </p>
          )}
        </div>
        {hasWorld && (
          <button aria-label="New concept" className="primary-button palace-create" onClick={() => setCreating(true)} type="button">
            <Plus aria-hidden="true" size={17} /><span>New concept</span>
          </button>
        )}
      </header>
      <div className="palace-stage card">{stage}</div>
      {creating && (
        <PalaceCreateDialog
          courses={activeCourses}
          defaultCourseId={building?.id ?? activeCourses[0]?.id}
          defaultTopicId={room?.topicId ?? ''}
          onClose={() => setCreating(false)}
          onSubmit={handleCreate}
          topics={topics}
        />
      )}
    </section>
  )
}
