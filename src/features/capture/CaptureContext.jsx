import { createContext, useContext, useEffect, useState } from 'react'
import CaptureSheet from './CaptureSheet.jsx'

const CaptureContext = createContext(() => {})

// Quick capture: Ctrl+J or the Companion's quick commands open the sheet.
export function CaptureProvider({ children }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
        event.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', handleShortcut)
    return () => document.removeEventListener('keydown', handleShortcut)
  }, [])

  return (
    <CaptureContext.Provider value={() => setOpen(true)}>
      {children}
      {open && <CaptureSheet onClose={() => setOpen(false)} />}
    </CaptureContext.Provider>
  )
}

export function useCapture() {
  return useContext(CaptureContext)
}
