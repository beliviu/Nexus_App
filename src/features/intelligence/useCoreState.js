import { useEffect, useRef, useState } from 'react'

const labels = {
  idle: 'Ready',
  listening: 'Listening…',
  processing: 'Analyzing your request…',
  responding: 'Reply ready',
  attention: 'Something needs a look',
}

// The orb follows what the app is really doing: the microphone, a request
// in flight, a reply that just arrived, or an insight that needs attention.
export default function useCoreState({ sending, listening, attention }) {
  const [responding, setResponding] = useState(false)
  const wasSending = useRef(sending)

  useEffect(() => {
    const finished = wasSending.current && !sending
    wasSending.current = sending
    if (!finished) return undefined
    setResponding(true)
    const timer = setTimeout(() => setResponding(false), 1800)
    return () => clearTimeout(timer)
  }, [sending])

  const state = listening ? 'listening'
    : sending ? 'processing'
      : responding ? 'responding'
        : attention ? 'attention'
          : 'idle'
  return { state, label: labels[state] }
}
