import { defaultDay } from './dayGuide.js'

// Wake, sleep and focus limit, remembered on this device.
const key = 'nexus-day'
const clock = /^([01]\d|2[0-3]):[0-5]\d$/

export function loadDay() {
  try {
    const saved = JSON.parse(localStorage.getItem(key)) ?? {}
    return {
      wake: clock.test(saved.wake) ? saved.wake : defaultDay.wake,
      sleep: clock.test(saved.sleep) ? saved.sleep : defaultDay.sleep,
      focusHours: saved.focusHours >= 1 && saved.focusHours <= 12 ? saved.focusHours : defaultDay.focusHours,
    }
  } catch {
    return defaultDay
  }
}

export function saveDay(day) {
  try {
    localStorage.setItem(key, JSON.stringify(day))
  } catch {
    // Private windows may refuse storage; the choice then lasts this visit.
  }
}
