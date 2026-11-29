import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { searchRecords } from './searchRecords.js'

export default function SearchDialog({ onClose }) {
  const productivity = useProductivity()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const dialogRef = useRef(null)
  const results = searchRecords(productivity, query)

  // A modal <dialog> provides the focus trap and Escape handling.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  function openResult(result) {
    onClose()
    navigate(result.to)
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (results[0]) openResult(results[0])
  }

  return (
    <dialog
      aria-label="Search your workspace"
      className="search-dialog"
      onClick={(event) => { if (event.target === dialogRef.current) onClose() }}
      onClose={onClose}
      ref={dialogRef}
    >
      <form className="search-field" onSubmit={handleSubmit}>
        <Search size={16} />
        <input
          aria-label="Search tasks, schedule, habits, goals, and notes"
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search tasks, schedule, habits, goals, notes…"
          value={query}
        />
        <button className="row-icon-button" type="button" onClick={onClose} aria-label="Close search"><X size={15} /></button>
      </form>
      <div className="search-results" aria-live="polite">
        {results.map((result) => (
          <button className="search-result" key={result.id} onClick={() => openResult(result)} type="button">
            <span className="search-result-kind">{result.kind}</span>
            <strong>{result.title}</strong>
            <small>{result.detail}</small>
          </button>
        ))}
        {query.trim() && results.length === 0 && <p className="empty-copy">Nothing matches “{query.trim()}”.</p>}
      </div>
    </dialog>
  )
}
