import { useEffect, useRef } from 'react'

// Focuses a field inside a BottomSheet. The sheet's showModal() runs after the
// field mounts and would otherwise move focus to the close button.
export default function useAutoFocus() {
  const ref = useRef(null)
  useEffect(() => {
    const frame = requestAnimationFrame(() => ref.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])
  return ref
}
