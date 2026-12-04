import { useState } from 'react'
import { CircleAlert, CircleCheck, CircleSlash, ExternalLink, Gauge } from 'lucide-react'
import { timeUntil } from '../../services/ai/usageStats.js'
import { formatClock, formatDay, formatDayNumber, formatNumber, formatWhen, levelWords } from './usageFormat.js'

const levelIcons = { ok: CircleCheck, low: CircleAlert, empty: CircleSlash }

function Today({ usage, now }) {
  const Icon = levelIcons[usage.level]
  const share = usage.used / usage.limit
  return (
    <div className="ai-usage-today">
      <div className="ai-usage-numbers">
        <p className="ai-usage-big"><strong>{usage.remaining}</strong><span> of {usage.limit} left today</span></p>
        <span className={`ai-usage-state is-${usage.level}`}>
          <Icon aria-hidden="true" size={14} />{levelWords[usage.level]}
        </span>
      </div>
      <div
        aria-label="AI requests used today"
        aria-valuemax={usage.limit}
        aria-valuemin={0}
        aria-valuenow={usage.used}
        aria-valuetext={`${usage.used} of ${usage.limit} used`}
        className={`ai-usage-meter is-${usage.level}`}
        role="meter"
      >
        <i style={{ width: `${Math.max(share > 0 ? 2 : 0, share * 100)}%` }} />
      </div>
      <p className="ai-usage-reset">
        {usage.used} used · resets at <strong>{formatClock(usage.resetAt)}</strong> (in {timeUntil(usage.resetAt, now)})
      </p>
    </div>
  )
}

function dayDetail(day) {
  const parts = [`${day.requests} ${day.requests === 1 ? 'request' : 'requests'}`]
  if (day.failed) parts.push(`${day.failed} failed`)
  parts.push(`${formatNumber(day.tokens)} tokens${day.estimated ? ' (estimated)' : ''}`)
  return parts.join(' · ')
}

// Requests per day, the failed part stacked on top, the daily limit as a
// dashed reference. Tap, hover or arrow keys show one day's numbers.
function History({ usage }) {
  const { days, limit } = usage
  const [picked, setPicked] = useState(days.length - 1)
  const top = Math.max(limit, ...days.map((day) => day.requests))
  const day = days[picked] ?? days[days.length - 1]
  const height = (value) => `${(value / top) * 100}%`

  function onKeyDown(event) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = Math.min(days.length - 1, Math.max(0, picked + step))
    setPicked(next)
    event.currentTarget.parentElement.children[next]?.focus()
  }

  return (
    <section aria-labelledby="ai-usage-history-title" className="ai-usage-history">
      <div className="ai-usage-history-head">
        <h3 id="ai-usage-history-title">Last 14 days</h3>
        <span className="ai-usage-legend" aria-hidden="true">
          <span><i className="is-ok" />Requests</span>
          <span><i className="is-failed" />Failed</span>
          <span><i className="is-limit" />Limit</span>
        </span>
      </div>
      <p className="ai-usage-detail" aria-live="polite">
        <strong>{formatDay(day.start)}</strong> {dayDetail(day)}
      </p>
      <div className="ai-usage-chart">
        <span aria-hidden="true" className="ai-usage-limit" style={{ '--at': limit / top }}><em>{limit}</em></span>
        <div aria-label="Pick a day" className="ai-usage-bars" onMouseLeave={() => setPicked(days.length - 1)} role="group">
          {days.map((item, index) => {
            const ok = item.requests - item.failed
            return (
              <button
                aria-label={`${formatDay(item.start)}: ${dayDetail(item)}`}
                aria-pressed={index === picked}
                className={`ai-usage-bar${index === picked ? ' is-picked' : ''}`}
                key={item.start}
                onClick={() => setPicked(index)}
                onFocus={() => setPicked(index)}
                onKeyDown={onKeyDown}
                onMouseEnter={() => setPicked(index)}
                tabIndex={index === picked ? 0 : -1}
                type="button"
              >
                <span className="ai-usage-stack">
                  {item.failed > 0 && <i className="is-failed" style={{ height: height(item.failed) }} />}
                  {ok > 0 && <i className="is-ok" style={{ height: height(ok) }} />}
                </span>
                <small>{formatDayNumber(item.start)}</small>
              </button>
            )
          })}
        </div>
      </div>
      <table className="ai-sr-only">
        <caption>AI requests per day, last 14 days (daily limit {limit})</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Requests</th><th scope="col">Failed</th><th scope="col">Tokens</th></tr></thead>
        <tbody>
          {days.map((item) => (
            <tr key={item.start}>
              <th scope="row">{formatDay(item.start)}</th>
              <td>{item.requests}</td>
              <td>{item.failed}</td>
              <td>{formatNumber(item.tokens)}{item.estimated ? ' (estimated)' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Gemini({ gemini, now }) {
  if (!gemini) {
    return (
      <div className="ai-usage-gemini">
        <h3>Gemini (Google)</h3>
        <p>No refusal from Gemini recently. Google does not share how much of its own quota is left.</p>
        <a href="https://aistudio.google.com/rate-limit" rel="noreferrer" target="_blank">
          See your limits in Google AI Studio<ExternalLink aria-hidden="true" size={13} />
        </a>
      </div>
    )
  }
  let text
  if (gemini.kind === 'day') {
    text = `Gemini's daily quota ran out ${formatWhen(gemini.hitAt, now)}. Expected back ${formatWhen(gemini.resetAt, now)} (in ${timeUntil(gemini.resetAt, now)}).`
  } else if (gemini.kind === 'minute') {
    text = `Gemini asked for a short pause at ${formatClock(gemini.hitAt)}. Wait about a minute and try again.`
  } else {
    text = `Gemini refused a request at ${formatClock(gemini.hitAt)}. Try again later.`
  }
  return (
    <div className="ai-usage-gemini is-warn" role="status">
      <h3><CircleAlert aria-hidden="true" size={15} />Gemini (Google)</h3>
      <p>{text}</p>
      <small>This is Google’s limit, separate from your NEXUS allowance above.</small>
    </div>
  )
}

// The full AI usage view. `ai` is the useAiUsage() result.
export default function AiUsageCard({ ai, className = '' }) {
  const { usage, now, available, error, reload } = ai
  if (!available) return null
  const today = usage?.today

  return (
    <section aria-labelledby="ai-usage-title" className={`ai-usage-card ${className}`}>
      <h2 id="ai-usage-title"><Gauge aria-hidden="true" size={17} />AI usage</h2>
      {!usage && !error && <p className="ai-usage-quiet" role="status">Reading your usage…</p>}
      {!usage && error && (
        <p className="ai-usage-quiet">
          Could not read your usage right now. <button className="core-link-button" onClick={reload} type="button">Try again</button>
        </p>
      )}
      {usage && (
        <>
          <Today now={now} usage={usage} />
          <p className="ai-usage-tokens">
            Tokens today: {formatNumber(today.inputTokens)} in · {formatNumber(today.outputTokens)} out
            {today.estimated && <em> (estimated)</em>}
          </p>
          <History usage={usage} />
          <Gemini gemini={usage.gemini} now={now} />
        </>
      )}
    </section>
  )
}

// A small status for screens where the full card is out of the way; opens it.
export function AiUsageStatus({ ai, onOpen }) {
  const { usage, available } = ai
  if (!available || !usage) return null
  const warn = usage.level !== 'ok' || Boolean(usage.gemini)
  const Icon = warn ? CircleAlert : Gauge
  return (
    <button className={`ai-usage-status${warn ? ' is-warn' : ''}`} onClick={onOpen} type="button">
      <Icon aria-hidden="true" size={17} />
      <span>
        <strong>{usage.remaining} of {usage.limit} AI requests left</strong>
        <small>
          {levelWords[usage.level]} · resets {formatClock(usage.resetAt)}
          {usage.gemini ? ' · Gemini is refusing' : ''}
        </small>
      </span>
      <span className="ai-usage-status-more">Details</span>
    </button>
  )
}
