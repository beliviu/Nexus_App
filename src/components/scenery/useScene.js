import { useState } from 'react'

const storageKey = 'nexus-scene'

function readScene() {
  try {
    return window.localStorage.getItem(storageKey) || 'mountain'
  } catch {
    return 'mountain'
  }
}

// The chosen scene is remembered on this device.
export default function useScene() {
  const [scene, setScene] = useState(readScene)

  function chooseScene(next) {
    setScene(next)
    try {
      window.localStorage.setItem(storageKey, next)
    } catch {
      // Storage can be blocked; the choice still applies for this visit.
    }
  }

  return [scene, chooseScene]
}
