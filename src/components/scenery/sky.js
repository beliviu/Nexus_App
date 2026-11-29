export const sunrise = 5.5
export const sunset = 18

const nightLength = 24 - sunset + sunrise

export function getPhase(hour) {
  if (hour >= sunrise && hour < 7) return 'dawn'
  if (hour >= 7 && hour < 10.5) return 'morning'
  if (hour >= 10.5 && hour < 16.5) return 'day'
  if (hour >= 16.5 && hour < 18.5) return 'dusk'
  return 'night'
}

// The sun (or moon) travels an arc: progress runs 0 to 1 from rising to
// setting, and altitude is highest halfway.
export function getSky(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60
  const isDay = hour >= sunrise && hour < sunset
  const progress = isDay
    ? (hour - sunrise) / (sunset - sunrise)
    : ((hour - sunset + 24) % 24) / nightLength
  return {
    phase: getPhase(hour),
    body: isDay ? 'sun' : 'moon',
    progress,
    altitude: Math.sin(Math.PI * progress),
  }
}
