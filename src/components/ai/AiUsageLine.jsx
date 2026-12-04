import { CircleAlert, Gauge } from 'lucide-react'
import { timeUntil } from '../../services/ai/usageStats.js'
import { formatClock, formatWhen } from './usageFormat.js'

function geminiWords(gemini, now) {
  if (gemini.kind === 'day') return `Gemini's daily quota ran out; back ${formatWhen(gemini.resetAt, now)}`
  if (gemini.kind === 'minute') return 'Gemini asked for a short pause; try again in a minute'
  return 'Gemini refused a request recently; it may fail again'
}

// One line under an AI action: what is left today and when it resets.
// `ai` is the useAiUsage() result. Shows nothing in demo mode, while loading
// or when the numbers could not be read.
export default function AiUsageLine({ ai }) {
  const { usage, now, available } = ai
  if (!available || !usage) return null
  const warn = usage.level !== 'ok' || Boolean(usage.gemini)
  const reset = formatClock(usage.resetAt)
  const main = usage.remaining === 0
    ? `No AI requests left today · resets ${reset} (in ${timeUntil(usage.resetAt, now)})`
    : `${usage.remaining} of ${usage.limit} AI requests left today · resets ${reset}`

  return (
    <div className={`ai-usage-line${warn ? ' is-warn' : ''}`} role="status">
      {warn ? <CircleAlert aria-hidden="true" size={15} /> : <Gauge aria-hidden="true" size={15} />}
      <span>
        {main}
        {usage.gemini && <><br />{geminiWords(usage.gemini, now)}</>}
      </span>
    </div>
  )
}
