import { useEffect, useState } from 'react'

// The in-app fullscreen switch, for devices where the installed app still shows
// the system bars. Fullscreen starts only from the button: browsers announce
// each entry with a notice over the page, so re-entering on ordinary taps kept
// that notice in the way.
export default function useFullscreen() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement))
  // Offered even when the installed app claims to be fullscreen already: some
  // tablets report that and keep their status bar anyway.
  const supported = Boolean(document.fullscreenEnabled)

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  function toggle() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    // Refused inside some embeds; the button stays available.
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' })?.catch(() => {})
  }

  return { supported, active, toggle }
}
