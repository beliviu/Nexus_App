import { useEffect, useState } from 'react'

// Whether the browser believes it has a connection. A weak signal still counts
// as online; reads fall back to the saved copy on their own when they fail.
export default function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine !== false)

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine !== false)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  return online
}
