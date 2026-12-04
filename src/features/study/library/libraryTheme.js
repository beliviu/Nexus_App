import { useEffect, useState } from 'react'

// The Grand Library at night (dark theme) and at dusk (light theme). Stone,
// slate roofs and lit windows are fixed scene colours; course colours come
// from the same CSS tokens as the rest of Study (index.css and study.css), so
// a course that is "sage" on the home page has sage books here.

const fallback = {
  light: {
    '--accent': '#7d6fc1', '--sage': '#3f9a6c', '--study-blue': '#4f83b3', '--study-rose': '#b5657d',
    '--study-amber': '#a87a2a', '--study-slate': '#66707f',
  },
  dark: {
    '--accent': '#9d90e0', '--sage': '#5fae84', '--study-blue': '#85b1da', '--study-rose': '#d897ab',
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

const night = {
  dark: true,
  sky: '#b9adff',
  skyGround: '#2a2238',
  skyIntensity: 1.4,
  sun: '#d6ccff',
  sunIntensity: 1,
  // Outside
  islandSide: '#2f2a44',
  islandTop: '#5a5374',
  paving: '#7b7494',
  path: '#8c85a4',
  grass: '#416d4b',
  hedge: '#2f5a3e',
  pines: ['#2b6146', '#357153', '#255640'],
  trunk: '#4a3a3a',
  wall: '#8a81a3',
  wallDark: '#776e93',
  trim: '#aaa3c0',
  column: '#b2aac6',
  roof: '#3a3f7a',
  roofDark: '#2f336a',
  window: '#ffc56e',
  mullion: '#3b2f3e',
  door: '#ffd796',
  banner: '#5b3ea8',
  emblem: '#f1e9ff',
  holo: '#d6c8ff',
  holoGlow: '#9c84ff',
  water: '#5f86ff',
  waterGlow: '#7c9cff',
  lampHead: '#ffd994',
  lampPole: '#2a2637',
  lampGlow: '#ffb862',
  bench: '#6a4838',
  // Inside
  floor: '#3a3049',
  floorTile: '#433857',
  carpet: '#4b2a55',
  carpetEdge: '#a27a3e',
  wood: '#5c3e37',
  woodLight: '#7b5546',
  hallWall: '#4c4262',
  hallTrim: '#6f6488',
  dome: '#2d2a55',
  domeRib: '#5a5180',
  skylight: '#a9b8ff',
  tableLamp: '#ffd48a',
  books: ['#7c3b48', '#36507e', '#566a3a', '#8a6a2e', '#5d3d70', '#2f5d5d', '#86503a', '#3f3a66'],
}

const dusk = {
  ...night,
  dark: false,
  sky: '#ffffff',
  skyGround: '#8f86a8',
  skyIntensity: 1.55,
  sun: '#fff1df',
  sunIntensity: 1.1,
  islandSide: '#9d95b6',
  islandTop: '#bdb5d1',
  paving: '#d2cbe0',
  path: '#e0dae9',
  grass: '#79a184',
  hedge: '#5f8a6c',
  pines: ['#4f8565', '#5e9572', '#467a5b'],
  trunk: '#8a6c5c',
  wall: '#d2c9df',
  wallDark: '#b9afcb',
  trim: '#e7e1ef',
  column: '#efeaf5',
  roof: '#5d63a8',
  roofDark: '#50559a',
  window: '#ffcd80',
  mullion: '#6b5a6a',
  banner: '#6a4cc0',
  holo: '#b9a5ff',
  water: '#7d9cff',
  lampPole: '#4d4760',
  bench: '#8f6a55',
  floor: '#c9bdd6',
  floorTile: '#d3c8de',
  carpet: '#7a4a86',
  wood: '#8b604c',
  woodLight: '#a8775d',
  hallWall: '#ddd4e8',
  hallTrim: '#efe9f5',
  dome: '#a9a3d8',
  domeRib: '#e6e0f2',
  skylight: '#ffffff',
  books: ['#a2505d', '#4d6aa0', '#6f8a4c', '#b58a3f', '#7b569a', '#3f7d7c', '#ad6a4c', '#5a5490'],
}

function readToken(styles, theme, name) {
  const value = styles?.getPropertyValue(name).trim()
  return /^#[0-9a-f]{3,8}$/i.test(value ?? '') ? value : fallback[theme][name]
}

// Plain hex strings: the scene turns them into THREE.Color where needed.
export function readPalette(theme) {
  const styles = typeof window === 'undefined' ? null : window.getComputedStyle(document.documentElement)
  const base = theme === 'dark' ? night : dusk
  return {
    ...base,
    accent: readToken(styles, theme, '--accent'),
    course: (color) => readToken(styles, theme, courseToken[color] ?? '--accent'),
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
