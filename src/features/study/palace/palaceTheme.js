import { useEffect, useState } from 'react'

// The 3D world takes its colours from the same CSS tokens as the rest of
// Study (index.css and study.css), so a course that is "sage" on the home
// page is the same sage in the Mind Palace, in light and dark mode.

const fallback = {
  light: {
    '--bg': '#f6f5f2', '--surface': '#ffffff', '--surface-2': '#f3f2ef', '--surface-3': '#ebe9e5',
    '--text-3': '#8f8c98', '--accent': '#7d6fc1', '--sage': '#3f9a6c', '--warn': '#a8603f',
    '--neutral-dot': '#a29db3', '--study-blue': '#4f83b3', '--study-rose': '#b5657d',
    '--study-amber': '#a87a2a', '--study-slate': '#66707f',
  },
  dark: {
    '--bg': '#111016', '--surface': '#1f1e26', '--surface-2': '#27262f', '--surface-3': '#302f39',
    '--text-3': '#807d8a', '--accent': '#9d90e0', '--sage': '#5fae84', '--warn': '#df9d7c',
    '--neutral-dot': '#77728a', '--study-blue': '#85b1da', '--study-rose': '#d897ab',
    '--study-amber': '#d6ad61', '--study-slate': '#9ea6b4',
  },
}

const courseToken = {
  lavender: '--accent',
  sage: '--sage',
  blue: '--study-blue',
  rose: '--study-rose',
  amber: '--study-amber',
  slate: '--study-slate',
}

function readToken(styles, theme, name) {
  const value = styles?.getPropertyValue(name).trim()
  return /^#[0-9a-f]{3,8}$/i.test(value ?? '') ? value : fallback[theme][name]
}

// Plain hex strings: the scene turns them into THREE.Color where needed.
export function readPalette(theme) {
  const styles = typeof window === 'undefined' ? null : window.getComputedStyle(document.documentElement)
  const token = (name) => readToken(styles, theme, name)
  const dark = theme === 'dark'
  return {
    dark,
    sky: dark ? '#16151d' : '#eeedf3',
    ground: dark ? '#1c1b24' : '#e3e1ea',
    plinth: dark ? '#2b2a35' : '#f4f3f7',
    floor: dark ? '#2a2933' : '#faf9fc',
    stone: dark ? '#3a3945' : '#e8e6ee',
    trunk: dark ? '#4a4048' : '#b8a99c',
    tree: token('--sage'),
    accent: token('--accent'),
    surface: token('--surface'),
    status: {
      new: token('--neutral-dot'),
      learning: token('--accent'),
      understood: token('--sage'),
      review: token('--warn'),
    },
    course: (color) => token(courseToken[color] ?? '--accent'),
    review: token('--warn'),
  }
}

// The app writes data-theme on <html>; follow it while the page is open.
export function useDocumentTheme() {
  const read = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const [theme, setTheme] = useState(read)
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(read()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  return theme
}

export function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return undefined
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return reduced
}
