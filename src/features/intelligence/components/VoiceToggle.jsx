import { Square, Volume2, VolumeX } from 'lucide-react'

// Spoken replies on/off, plus a stop button while a reply is being read.
// Hidden where the browser cannot speak.
export default function VoiceToggle({ voice }) {
  if (!voice.supported) return null
  return (
    <>
      {voice.speaking && (
        <button aria-label="Stop speaking" className="icon-button voice-stop" onClick={voice.stop} title="Stop speaking" type="button">
          <Square size={13} fill="currentColor" />
        </button>
      )}
      <button
        aria-label="Read replies aloud"
        aria-pressed={voice.enabled}
        className={`icon-button voice-toggle${voice.enabled ? ' is-on' : ''}`}
        onClick={voice.toggle}
        title={voice.enabled ? 'Spoken replies: on' : 'Spoken replies: off'}
        type="button"
      >
        {voice.enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
      </button>
    </>
  )
}
