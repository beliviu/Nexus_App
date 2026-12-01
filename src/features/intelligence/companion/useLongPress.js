import { useEffect, useRef } from 'react'

const holdDelay = 450

// Tap and hold on one button. The click that ends a hold is swallowed, and
// right-click or the context-menu key counts as a hold.
export default function useLongPress({ onTap, onHold }) {
  const timer = useRef(null)
  const held = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  function cancel() {
    clearTimeout(timer.current)
  }

  return {
    onPointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return
      held.current = false
      cancel()
      timer.current = setTimeout(() => {
        held.current = true
        navigator.vibrate?.(12)
        onHold()
      }, holdDelay)
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    // Fires after a touch hold too; the timer has handled that one already.
    onContextMenu(event) {
      event.preventDefault()
      cancel()
      if (!held.current) onHold()
    },
    onClick() {
      if (held.current) {
        held.current = false
        return
      }
      onTap()
    },
  }
}
