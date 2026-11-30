import { useEffect, useState } from 'react'
import { noteImageUrl } from '../../services/productivity/noteImages.js'

// The displayable URL for a note's photo, or null while it loads or fails.
export default function useNoteImage(path) {
  const [url, setUrl] = useState(() => (path?.startsWith('data:') ? path : null))

  useEffect(() => {
    let active = true
    if (!path) {
      setUrl(null)
      return undefined
    }
    noteImageUrl(path).then((next) => { if (active) setUrl(next) })
    return () => { active = false }
  }, [path])

  return url
}
