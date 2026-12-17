import { createContext, useContext } from 'react'

// What a block needs from the sheet it sits on. The value is stable (it only
// holds functions), so blocks do not re-render when the sheet does.
export const CanvasContext = createContext(null)
export const useCanvas = () => useContext(CanvasContext)
