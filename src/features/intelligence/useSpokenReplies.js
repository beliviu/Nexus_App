import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { getEnabled, getSpeaking, setEnabled, speakReply, stopSpeaking, subscribe, synth } from './speakReply.js'

// Reads new NEXUS replies aloud while the voice is on. A reply counts as new
// only after `expectReply()` (called when a question is sent), so history
// that loads or is reopened is never read. `active` false stops and mutes it
// (the Companion while its panel is closed); unmounting stops it too.
export default function useSpokenReplies(messages, { active = true, listening = false } = {}) {
  const enabled = useSyncExternalStore(subscribe, getEnabled, () => false)
  const speaking = useSyncExternalStore(subscribe, getSpeaking, () => false)
  const seen = useRef(null)
  const expecting = useRef(false)

  if (seen.current === null) seen.current = new Set(messages.map((message) => message.id))

  useEffect(() => {
    const fresh = messages.filter((message) => !seen.current.has(message.id))
    messages.forEach((message) => seen.current.add(message.id))
    if (!expecting.current) return
    const reply = fresh.filter((message) => message.role === 'assistant').at(-1)
    if (!reply) return
    expecting.current = false
    if (active && getEnabled()) speakReply(reply.content)
  }, [messages, active])

  useEffect(() => {
    if (!active) stopSpeaking()
  }, [active])

  // Starting the microphone means the person wants to talk, not listen.
  useEffect(() => {
    if (listening) stopSpeaking()
  }, [listening])

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') stopSpeaking()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      stopSpeaking()
    }
  }, [])

  const expectReply = useCallback(() => {
    stopSpeaking()
    expecting.current = true
  }, [])

  const toggle = useCallback(() => setEnabled(!getEnabled()), [])

  return { supported: Boolean(synth), enabled, speaking, toggle, stop: stopSpeaking, expectReply }
}
