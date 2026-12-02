import { useMemo, useState } from 'react'
import { BookOpen, Search, X } from 'lucide-react'
import useAutoFocus from '../components/useAutoFocus.js'
import { searchPalace } from '../utils/palaceModel.js'

// Find a concept or note by name, then fly to its room.
export default function PalaceSearch({ palace, onPick, onClose }) {
  const [query, setQuery] = useState('')
  const inputRef = useAutoFocus()
  const results = useMemo(() => searchPalace(palace, query), [palace, query])
  const trimmed = query.trim()

  return (
    <section aria-label="Search the palace" className="palace-panel palace-search">
      <form
        className="palace-search-field"
        onSubmit={(event) => {
          event.preventDefault()
          if (results[0]) onPick(results[0])
        }}
        role="search"
      >
        <Search aria-hidden="true" size={17} />
        <input
          aria-label="Concept or note name"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a concept or note"
          ref={inputRef}
          type="search"
          value={query}
        />
        <button aria-label="Close search" className="palace-tool is-small" onClick={onClose} type="button">
          <X aria-hidden="true" size={16} />
        </button>
      </form>
      {trimmed && (
        <ul aria-label="Results" className="palace-results">
          {results.length === 0 && <li className="palace-results-empty">Nothing called “{trimmed}” yet.</li>}
          {results.map((result) => (
            <li key={result.object.id}>
              <button className={`palace-result is-${result.object.status ?? 'new'}`} onClick={() => onPick(result)} type="button">
                {result.object.kind === 'note'
                  ? <BookOpen aria-hidden="true" size={15} />
                  : <i aria-hidden="true" className="palace-status-dot" />}
                <span className="palace-result-text">
                  <strong>{result.object.title}</strong>
                  <small>{result.building.title} › {result.room.title}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
