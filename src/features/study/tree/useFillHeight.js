import { useLayoutEffect } from 'react'

// The canvas fills the screen below whatever sits above it (the Study bar,
// a message), so the page itself never scrolls under a dragging finger.
export default function useFillHeight(ref) {
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return undefined
    const update = () => {
      const top = Math.round(element.getBoundingClientRect().top + window.scrollY)
      element.style.setProperty('--tree-top', `${top}px`)
    }
    update()
    const observer = new ResizeObserver(update)
    if (element.parentElement) observer.observe(element.parentElement)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [ref])
}
