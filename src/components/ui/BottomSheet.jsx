import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// A modal sheet built on <dialog>, like Quick capture: it rises from the
// bottom on phones (see .sheet-dialog) and Esc closes it.
export default function BottomSheet({ title, icon = null, onClose, children }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
    // showModal() focuses the first control; a field can ask to go first.
    dialog.querySelector('[data-autofocus]')?.focus()
  }, [])

  return (
    <dialog aria-label={title} className="sheet-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2>{icon}{title}</h2>
        <button className="icon-button" onClick={onClose} type="button" aria-label={`Close ${title.toLowerCase()}`}>
          <X size={17} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
