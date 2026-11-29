import { useEffect, useRef, useState } from 'react'

const Recognition = typeof window === 'undefined'
  ? undefined
  : window.SpeechRecognition || window.webkitSpeechRecognition

const errorMessages = {
  'not-allowed': 'Microphone access was blocked. Allow it in your browser settings.',
  'no-speech': 'No speech was heard. Try again.',
  network: 'Voice input needs an internet connection.',
}

// Speech is processed by the browser's own recognition service.
export default function useSpeechInput(onText, language = 'id-ID') {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const recognitionRef = useRef(null)

  useEffect(() => () => recognitionRef.current?.abort(), [])

  function toggle() {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const recognition = new Recognition()
    recognition.lang = language
    recognition.interimResults = false
    recognition.continuous = false
    recognition.onresult = (event) => {
      const heard = Array.from(event.results).map((result) => result[0].transcript).join(' ').trim()
      if (heard) onText(heard)
    }
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setError(errorMessages[event.error] ?? 'Voice input failed. Type instead.')
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    setError('')
    try {
      recognition.start()
      setListening(true)
    } catch {
      setError('Voice input could not start. Type instead.')
    }
  }

  return { supported: Boolean(Recognition), listening, error, toggle }
}
