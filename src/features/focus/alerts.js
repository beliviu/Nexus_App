let audioContext

// Browsers only allow sound after a tap, so this runs when a timer starts.
export function prepareSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) return
  audioContext ??= new AudioContext()
  if (audioContext.state === 'suspended') void audioContext.resume()
}

// Three soft rising notes; no audio file needed.
export function playChime() {
  if (!audioContext) return
  ;[523.25, 659.25, 783.99].forEach((frequency, index) => {
    const startsAt = audioContext.currentTime + index * 0.22
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, startsAt)
    gain.gain.exponentialRampToValueAtTime(0.22, startsAt + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + 0.8)
    oscillator.connect(gain).connect(audioContext.destination)
    oscillator.start(startsAt)
    oscillator.stop(startsAt + 0.85)
  })
}

export function endMessage(finished) {
  return finished === 'focus'
    ? { title: 'Focus session complete', body: 'You planted a tree. Time for a break.' }
    : { title: 'Break is over', body: 'Ready for the next focus session?' }
}

export async function showEndNotification(finished) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const registration = await navigator.serviceWorker?.getRegistration('/')
  if (!registration) return
  const { title, body } = endMessage(finished)
  await registration.showNotification(title, { body, tag: 'nexus-focus', icon: '/icons/icon-192.png', data: { url: '/' } })
}
