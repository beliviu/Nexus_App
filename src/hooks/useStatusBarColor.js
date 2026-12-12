import { useEffect } from 'react'
import { readTopColor } from '../services/theme/topColor.js'

// Keeps the theme colour equal to what is on screen right under the status
// bar. `deps` are whatever changes that: world, theme, picture, page.
export default function useStatusBarColor(picture, ...deps) {
  useEffect(() => {
    let active = true
    let frame = 0

    function apply() {
      try {
        const color = readTopColor(picture)
        if (active && color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
      } catch {
        // The world's own colour, set by useTheme, stays.
      }
    }

    // After the paint, so the new scene and its styles are in place.
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(apply)
    }

    schedule()
    const settled = window.setTimeout(schedule, 1000)
    const timer = window.setInterval(schedule, 60_000) // the sky follows the clock
    window.addEventListener('resize', schedule)
    document.addEventListener('visibilitychange', schedule)
    // The wallpaper finishing its load. These events do not bubble.
    document.addEventListener('load', schedule, true)
    document.addEventListener('loadeddata', schedule, true)
    return () => {
      active = false
      cancelAnimationFrame(frame)
      window.clearTimeout(settled)
      window.clearInterval(timer)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('visibilitychange', schedule)
      document.removeEventListener('load', schedule, true)
      document.removeEventListener('loadeddata', schedule, true)
    }
  }, [picture, ...deps])
}
