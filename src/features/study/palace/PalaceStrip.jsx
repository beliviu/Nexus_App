import { BookOpen, DoorOpen } from 'lucide-react'

// The same places as the 3D scene, as a plain row of buttons: quick to scan,
// easy to hit with a thumb, and reachable with a keyboard or screen reader.
export default function PalaceStrip({ palace, building, room, selectedId, onBuilding, onRoom, onObject, onCreate }) {
  if (room) {
    return (
      <nav aria-label={`In ${room.title}`} className="palace-strip">
        {room.objects.length === 0 && (
          <p className="palace-strip-empty">
            This room is empty. <button className="text-button" onClick={onCreate} type="button">Add a concept</button>
          </p>
        )}
        {room.objects.map((object) => (
          <button
            aria-pressed={object.id === selectedId}
            className={`palace-chip is-${object.status ?? 'new'}`}
            key={object.id}
            onClick={() => onObject(object)}
            type="button"
          >
            {object.kind === 'note'
              ? <BookOpen aria-hidden="true" size={14} />
              : <i aria-hidden="true" className="palace-status-dot" />}
            <span>{object.title}</span>
          </button>
        ))}
      </nav>
    )
  }
  if (building) {
    return (
      <nav aria-label={`Rooms in ${building.title}`} className="palace-strip">
        {building.rooms.map((item) => (
          <button className="palace-chip" key={item.id} onClick={() => onRoom(building.id, item.id)} type="button">
            <DoorOpen aria-hidden="true" size={14} />
            <span>{item.depth > 0 ? `↳ ${item.title}` : item.title}</span>
            <small>{item.objects.length}</small>
          </button>
        ))}
      </nav>
    )
  }
  return (
    <nav aria-label="Buildings in your world" className="palace-strip">
      {palace.buildings.map((item) => (
        <button className="palace-chip" key={item.id} onClick={() => onBuilding(item.id)} type="button">
          <i aria-hidden="true" className={`palace-dot study-tone-${item.color}`} />
          <span>{item.title}</span>
          <small>{item.objectCount}</small>
          {item.needsReview > 0 && <small className="palace-chip-review">{item.needsReview} to review</small>}
        </button>
      ))}
    </nav>
  )
}
