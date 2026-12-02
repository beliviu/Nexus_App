import { ChevronRight, Earth, Info, Search, Shrink } from 'lucide-react'

// Where you are (World › Course › Room, each step tappable) and the tools.
export default function PalaceToolbar({ building, room, panel, onWorld, onBuilding, onOverview, onToggle }) {
  return (
    <div className="palace-top">
      <nav aria-label="Where you are" className={`palace-crumbs${room ? ' has-room' : ''}`}>
        <ol>
          <li>
            <button
              aria-current={building ? undefined : 'location'}
              className="palace-crumb is-world"
              onClick={onWorld}
              type="button"
            >
              <Earth aria-hidden="true" size={16} /><span>World</span>
            </button>
          </li>
          {building && (
            <li>
              <ChevronRight aria-hidden="true" className="palace-crumb-sep" size={14} />
              <button
                aria-current={room ? undefined : 'location'}
                aria-label={building.title}
                className="palace-crumb is-course"
                onClick={() => onBuilding(building.id)}
                type="button"
              >
                <i aria-hidden="true" className={`palace-dot study-tone-${building.color}`} />
                <span>{building.title}</span>
              </button>
            </li>
          )}
          {room && (
            <li>
              <ChevronRight aria-hidden="true" className="palace-crumb-sep" size={14} />
              <span aria-current="location" className="palace-crumb is-here"><span>{room.title}</span></span>
            </li>
          )}
        </ol>
      </nav>
      <div className="palace-tools">
        <button
          aria-expanded={panel === 'search'}
          aria-label="Search the palace"
          className="palace-tool"
          data-tip="Search"
          onClick={() => onToggle('search')}
          type="button"
        >
          <Search aria-hidden="true" size={18} />
        </button>
        <button aria-label="Overview of the whole world" className="palace-tool" data-tip="Overview" onClick={onOverview} type="button">
          <Shrink aria-hidden="true" size={18} />
        </button>
        <button
          aria-expanded={panel === 'legend'}
          aria-label="How to read the palace"
          className="palace-tool"
          data-tip="Legend"
          onClick={() => onToggle('legend')}
          type="button"
        >
          <Info aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  )
}
