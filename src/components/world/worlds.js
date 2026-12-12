// A world is a colour theme plus the landscape painted behind the whole app.
// Colours live in styles/worlds.css under :root[data-world="<id>"].

export const worlds = [
  { id: 'lake', label: 'Lake', blurb: 'Jade moon over still water', chrome: '#2a3350', swatch: ['#8f86b0', '#7fd1bf', '#1c2b3a'] },
  { id: 'lunar', label: 'Lunar', blurb: 'Moonrise on a quiet sky', chrome: '#0c0f16', swatch: ['#1b2230', '#a9c4ea', '#9aa0aa'] },
  { id: 'meadow', label: 'Meadow', blurb: 'Grey peaks above a green valley', chrome: '#2e3d5c', swatch: ['#6f86a6', '#9fd4a8', '#2b4436'] },
  { id: 'aurora', label: 'Aurora', blurb: 'Northern lights over snow', chrome: '#060b1e', swatch: ['#10224a', '#7cc8ff', '#5fe0b4'] },
  { id: 'dusk', label: 'Dusk', blurb: 'Violet ridges at nightfall', chrome: '#1d1533', swatch: ['#4b2f66', '#c9b4ff', '#e0a3a8'] },
  { id: 'classic', label: 'Classic', blurb: 'The plain NEXUS look, light or dark', chrome: null, swatch: ['#f6f5f2', '#7d6fc1', '#262433'] },
]

export function getWorld(id) {
  return worlds.find((world) => world.id === id) ?? worlds[0]
}
