import { useEffect, useState } from 'react'

// The phone's battery, where the browser shares it (Chrome on Android does,
// Safari and Firefox do not). Null means: show nothing.
export default function useBattery(enabled = true) {
  const [battery, setBattery] = useState(null)

  useEffect(() => {
    if (!enabled || typeof navigator.getBattery !== 'function') return undefined
    let manager = null
    let active = true
    const read = () => {
      if (active && manager) setBattery({ level: Math.round(manager.level * 100), charging: manager.charging })
    }
    navigator.getBattery().then((value) => {
      manager = value
      read()
      manager.addEventListener('levelchange', read)
      manager.addEventListener('chargingchange', read)
    }).catch(() => {})
    return () => {
      active = false
      manager?.removeEventListener('levelchange', read)
      manager?.removeEventListener('chargingchange', read)
    }
  }, [enabled])

  return battery
}
