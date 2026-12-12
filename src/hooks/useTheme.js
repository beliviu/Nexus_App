import { useEffect, useState } from 'react'
import { getWorld } from '../components/world/worlds.js'

const STORAGE_KEY = 'nexus-theme'
const WORLD_KEY = 'nexus-world'

function readStored(key, fallback) {
  try {
    return window.localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function store(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be blocked; the choice still applies for this visit.
  }
}

// `theme` is the light or dark choice for the Classic world. Every other world
// is a night scene, so it always uses the dark tokens underneath its own.
export default function useTheme() {
  const [theme, setTheme] = useState(() => (readStored(STORAGE_KEY, 'light') === 'dark' ? 'dark' : 'light'))
  const [worldId, setWorld] = useState(() => getWorld(readStored(WORLD_KEY, 'lake')).id)
  const world = getWorld(worldId)
  const effectiveTheme = world.id === 'classic' ? theme : 'dark'

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = effectiveTheme
    root.dataset.world = world.id
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', world.chrome ?? (effectiveTheme === 'dark' ? '#111016' : '#262433'))
    store(STORAGE_KEY, theme)
    store(WORLD_KEY, world.id)
  }, [theme, world, effectiveTheme])

  return { theme, setTheme, effectiveTheme, world: world.id, setWorld }
}
