import { useEffect, useState } from 'react'

// The in-app fullscreen switch, for devices where the installed app still shows
// the system bars. Browsers only allow it right after a tap, so once switched
// on, the first tap after opening the app (or leaving fullscreen) restores it.
const key = 'nexus-fullscreen'

function readWanted() {
  try {
    return window.localStorage.getItem(key) === 'on'
  } catch {
    return false
  }
}

function enter() {
  // Refused outside a tap or inside some embeds; the button stays available.
  document.documentElement.requestFullscreen({ navigationUI: 'hide' })?.catch(() => {})
}

export default function useFullscreen() {
  const [wanted, setWanted] = useState(readWanted)
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement))
  // Already fullscreen because of how the app was installed: nothing to offer.
  const byInstall = !active && window.matchMedia('(display-mode: fullscreen)').matches
  const supported = Boolean(document.fullscreenEnabled) && !byInstall

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(key, wanted ? 'on' : 'off')
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  }, [wanted])

  // Touch devices only: on a laptop, Escape should keep the window as it is.
  useEffect(() => {
    if (!wanted || !supported || !window.matchMedia('(pointer: coarse)').matches) return undefined
    function restore(event) {
      if (!document.fullscreenElement && !event.target.closest?.('[data-fullscreen-toggle]')) enter()
    }
    document.addEventListener('click', restore, true)
    return () => document.removeEventListener('click', restore, true)
  }, [wanted, supported])

  function toggle() {
    if (document.fullscreenElement) {
      setWanted(false)
      document.exitFullscreen().catch(() => {})
    } else {
      setWanted(true)
      enter()
    }
  }

  return { supported, active, toggle }
}
