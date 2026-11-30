import { Plus } from 'lucide-react'
import Card from './Card.jsx'

// A form card that folds to its heading on phones, where an always-open
// form pushes the list it feeds out of view. On wider screens the toggle
// is hidden and the body always shows.
export default function CollapsibleCard({ title, open, onToggle, className = '', children }) {
  return (
    <Card className={`module-card collapsible-card${open ? ' is-open' : ''} ${className}`.trim()}>
      <div className="module-card-heading">
        <div><h2>{title}</h2></div>
        <button
          aria-expanded={open}
          aria-label={open ? `Hide ${title.toLowerCase()} form` : title}
          className="collapse-toggle"
          onClick={onToggle}
          type="button"
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="collapsible-body">{children}</div>
    </Card>
  )
}
