import { useEffect, useState } from 'react'

const query = '(prefers-reduced-motion: reduce)'

// True while the device asks for less motion; follows the setting live.
export default function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return undefined
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return reduced
}
