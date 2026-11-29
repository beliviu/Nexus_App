import { createContext, useContext, useEffect, useState } from 'react'
import { Zap } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import CaptureSheet from './CaptureSheet.jsx'

const CaptureContext = createContext(() => {})

export function CaptureProvider({ children }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  // The Assistant page has its own message box in the same corner.
  const showButton = location.pathname !== '/assistant'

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
      {showButton && (
        <button className={`capture-fab${location.pathname === '/' ? ' on-home' : ''}`}onClick={() => setOpen(true)} type="button" aria-label="Quick capture" title="Quick capture (Ctrl+J)">
          <Zap size={22} />
        </button>
      )}
      {open && <CaptureSheet onClose={() => setOpen(false)} />}
    </CaptureContext.Provider>
  )
}

export function useCapture() {
  return useContext(CaptureContext)
}
