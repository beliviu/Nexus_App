import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarClock, Lightbulb, Sparkles, Target, TrendingUp, Wallet } from 'lucide-react'
import CoreOrb from '../CoreOrb.jsx'

const modules = [
  { name: 'Planner', shared: true },
  { name: 'Growth', shared: true },
  { name: 'Finance', shared: false },
  { name: 'Knowledge', shared: false },
]

function greeting(now = new Date()) {
  const hour = now.getHours()
  if (hour < 5) return 'Still up?'
  if (hour < 12) return 'Good morning.'
  if (hour < 18) return 'Good afternoon.'
  return 'Good evening.'
}

export function CoreHero({ core, mode, attentionCount }) {
  const status = core.state === 'attention'
    ? `${attentionCount} thing${attentionCount === 1 ? '' : 's'} need${attentionCount === 1 ? 's' : ''} a look`
    : core.label
  return (
    <section className="core-hero" aria-labelledby="core-greeting">
      <div className="core-hero-top">
        <CoreOrb state={core.state} />
        <div className="core-hero-copy">
          <span className="core-eyebrow">NEXUS Core</span>
          <h1 id="core-greeting">{greeting()}</h1>
          <p className={`core-status is-${core.state}`} role="status">
            <span className="core-status-dot" aria-hidden="true" />
            {status}
          </p>
          <small className="core-status-engine">{mode === 'configured' ? 'Gemini · private to your account' : 'Local mode · no AI calls'}</small>
        </div>
      </div>
      <ul className="core-modules" aria-label="What NEXUS Core can read">
        {modules.map((module) => (
          <li className={module.shared ? 'is-shared' : ''} key={module.name}>
            <span aria-hidden="true" />
            {module.name}
            <span className="sr-only">{module.shared ? ': shared with the AI' : ': insights on this device only'}</span>
          </li>
        ))}
      </ul>
      <p className="core-modules-legend">
        <span className="is-shared" aria-hidden="true" /> shared with AI
        <span aria-hidden="true" /> insights on this device
      </p>
    </section>
  )
}

export function SystemOverview({ items }) {
  return (
    <section className="core-section" aria-labelledby="core-overview-title">
      <h2 className="core-section-title" id="core-overview-title">Today</h2>
      <div className="core-overview">
        {items.map((item) => (
          <Link className="core-stat" key={item.id} to={item.to}>
            <small>{item.label}</small>
            <strong>{item.value}</strong>
            <span>{item.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

const toneIcons = { attention: AlertTriangle, suggest: Lightbulb, good: TrendingUp }
const toneLabels = { attention: 'Needs attention', suggest: 'Suggestion', good: 'Going well' }

export function InsightList({ insights, onAsk, onReport, disabled }) {
  return (
    <section className="core-section" aria-labelledby="core-insights-title">
      <h2 className="core-section-title" id="core-insights-title">System insights</h2>
      {insights.length ? (
        <ul className="core-insights">
          {insights.map((insight) => {
            const Icon = toneIcons[insight.tone]
            const { action } = insight
            return (
              <li className={`core-insight is-${insight.tone}`} key={insight.id}>
                <span className="core-insight-icon"><Icon size={15} /></span>
                <div className="core-insight-copy">
                  <small>{toneLabels[insight.tone]} · {insight.module}</small>
                  <strong>{insight.title}</strong>
                  <p>{insight.detail}</p>
                  {action.to && <Link className="core-insight-action" to={action.to}>{action.label} <ArrowRight size={13} /></Link>}
                  {action.ask && (
                    <button className="core-insight-action" disabled={disabled} onClick={() => onAsk(action.ask)} type="button">
                      <Sparkles size={13} /> {action.label}
                    </button>
                  )}
                  {action.report && (
                    <button className="core-insight-action" onClick={() => onReport(action.report)} type="button">
                      {action.label} <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="core-all-clear">All clear. No conflicts, late tasks, or slipping habits right now.</p>
      )}
      <p className="core-footnote">Worked out on this device from your data. No AI request is used until you ask.</p>
    </section>
  )
}

export const quickCommands = [
  {
    id: 'plan',
    label: 'Plan my day',
    icon: CalendarClock,
    prompt: 'Plan my day. Look at my schedule for today and my open tasks, then suggest an order and propose time blocks I can approve.',
  },
  {
    id: 'priorities',
    label: 'My priorities',
    icon: Target,
    prompt: 'What should I focus on first today? Rank my open tasks by deadline and priority and explain briefly.',
  },
  {
    id: 'progress',
    label: 'Analyze my progress',
    icon: TrendingUp,
    prompt: 'Analyze my progress this week: my habits and my goals. What is going well, and what needs attention?',
  },
  { id: 'money', label: 'Money this month', icon: Wallet, report: 'money' },
]

export function QuickCommands({ onAsk, onReport, disabled }) {
  return (
    <section className="core-section" aria-labelledby="core-commands-title">
      <h2 className="core-section-title" id="core-commands-title">Quick commands</h2>
      <div className="core-commands">
        {quickCommands.map(({ id, label, icon: Icon, prompt, report }) => (
          <button
            disabled={disabled && !report}
            key={id}
            onClick={() => (report ? onReport(report) : onAsk(prompt))}
            type="button"
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
