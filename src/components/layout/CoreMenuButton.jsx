import { forwardRef } from 'react'
import CoreOrb from '../../features/intelligence/CoreOrb.jsx'
import { useCompanion } from '../../features/intelligence/companion/CompanionProvider.jsx'

// The NEXUS Core orb in the top-left corner of the home screen. There is no
// sidebar there, so it opens the sidebar as a drawer; the drawer's Core card
// leads on to the assistant.
const CoreMenuButton = forwardRef(function CoreMenuButton({ open, onOpen }, ref) {
  const companion = useCompanion()
  const state = companion?.core.state ?? 'idle'
  return (
    <button
      aria-controls="nexus-drawer"
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-label={`Open the menu. NEXUS Core: ${companion?.core.label ?? 'Ready'}`}
      className={`home-core is-${state}`}
      onClick={onOpen}
      ref={ref}
      title="Menu"
      type="button"
    >
      <CoreOrb size={34} state={state} />
    </button>
  )
})

export default CoreMenuButton
