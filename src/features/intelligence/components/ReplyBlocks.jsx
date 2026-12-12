import { useCallback, useRef, useState } from 'react'
import { AlertTriangle, CheckCheck, CheckCircle2, ChevronDown, Info, ListChecks, ScanSearch, TrendingDown, TrendingUp, X } from 'lucide-react'
import { money } from '../../../lib/format.js'
import ProposalCard from '../../assistant/components/ProposalCard.jsx'
import { isExpired } from '../../assistant/proposals.js'

// The structured parts of a NEXUS reply. Report figures were computed by the
// server from the user's data; the model only adds the one-line note.

function Sources({ items }) {
  return (
    <p className="reply-sources">
      <ScanSearch size={13} aria-hidden="true" />
      <span><span className="sr-only">NEXUS checked </span>{items.join(' · ')}</span>
    </p>
  )
}

const findingIcons = { good: CheckCircle2, warn: AlertTriangle, info: Info }

function Analysis({ block }) {
  return (
    <section className="reply-card reply-analysis">
      <header>
        <small><ListChecks size={13} /> Analysis</small>
        <strong>{block.title}</strong>
        {block.summary && <p>{block.summary}</p>}
      </header>
      <ul className="reply-findings">
        {block.findings.map((finding, index) => {
          const Icon = findingIcons[finding.tone] ?? Info
          return (
            <li className={`is-${finding.tone}`} key={`${finding.label}-${index}`}>
              <Icon size={15} aria-hidden="true" />
              <span><strong>{finding.label}</strong> {finding.detail}</span>
            </li>
          )
        })}
      </ul>
      {block.next_steps?.length > 0 && (
        <div className="reply-steps">
          <small>Next steps</small>
          <ol>{block.next_steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
        </div>
      )}
    </section>
  )
}

function FinanceReport({ block }) {
  const { data } = block
  const change = data.spentSameDaysLastMonth ? Math.round(((data.spentThisMonth - data.spentSameDaysLastMonth) / data.spentSameDaysLastMonth) * 100) : null
  const top = data.expensesByCategory.slice(0, 5)
  const largest = top[0]?.amount || 1
  return (
    <section className="reply-card reply-finance">
      <header>
        <small>Money · {data.month}</small>
        <strong className={data.balance < 0 ? 'is-negative' : ''}>{money.format(data.balance)}</strong>
        <span>balance, including {money.format(data.carriedOverFromEarlierMonths)} carried over</span>
      </header>
      <dl className="reply-totals">
        <div><dt>Income</dt><dd>{money.format(data.incomeThisMonth)}</dd></div>
        <div><dt>Spent</dt><dd>{money.format(data.spentThisMonth)}</dd></div>
      </dl>
      {change !== null && (
        <p className={`reply-change ${change > 0 ? 'is-up' : 'is-down'}`}>
          {change > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
          {change === 0 ? 'Same as' : `${Math.abs(change)}% ${change > 0 ? 'more than' : 'less than'}`} the same days last month
        </p>
      )}
      {top.length > 0 && (
        <ul className="reply-bars">
          {top.map((item) => (
            <li key={item.category}>
              <span className="reply-bar-row"><span>{item.category}</span><strong>{money.format(item.amount)}</strong></span>
              <span className="reply-bar" aria-hidden="true"><span style={{ width: `${Math.max(4, (item.amount / largest) * 100)}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
      {block.note && <p className="reply-note">{block.note}</p>}
    </section>
  )
}

function HabitReport({ block }) {
  return (
    <section className="reply-card reply-habits">
      <header>
        <small>Habits · last 7 days</small>
      </header>
      <ul>
        {block.habits.map((habit) => {
          const delta = habit.last7 - habit.previous7
          return (
            <li key={habit.title}>
              <span className="reply-habit-name">
                <strong>{habit.title}</strong>
                <small>{habit.target}</small>
              </span>
              <span className="reply-habit-days" aria-label={`${habit.last7} of 7 days`}>
                {Array.from({ length: 7 }, (_, index) => <span className={index < habit.last7 ? 'is-done' : ''} key={index} />)}
              </span>
              <span className={`reply-habit-delta ${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}`}>
                {habit.last7}/7{delta !== 0 && <small> {delta > 0 ? '+' : '−'}{Math.abs(delta)}</small>}
              </span>
            </li>
          )
        })}
      </ul>
      {block.note && <p className="reply-note">{block.note}</p>}
    </section>
  )
}

function Alert({ block }) {
  const Icon = block.severity === 'info' ? Info : AlertTriangle
  return (
    <section className={`reply-card reply-alert is-${block.severity}`} role="note">
      <Icon size={16} aria-hidden="true" />
      <span><strong>{block.title}</strong> {block.detail}</span>
    </section>
  )
}

const collapsedCount = 3

// Several suggestions in one reply: one header to save or dismiss them all,
// and a short list that opens on request so a week's plan stays readable.
function ProposalGroup({ message, blocks, onResolveProposal, disabled }) {
  const savers = useRef(new Map())
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState('')
  const [expanded, setExpanded] = useState(false)
  const registerSaver = useCallback((id, save) => {
    savers.current.set(id, save)
    return () => savers.current.delete(id)
  }, [])

  const open = blocks.filter((block) => block.status === 'pending' &&
    !isExpired({ ...block.proposal, status: 'pending' }, message.created_at))
  const batchable = open.filter((block) => block.proposal.type !== 'delete')
  const resolved = blocks.length - open.length
  const busy = Boolean(progress)
  const collapsible = blocks.length > collapsedCount + 1

  async function saveAll() {
    const ids = batchable.map((block) => block.id)
    const counts = { done: 0, failed: 0, skipped: 0 }
    setResult('')
    setProgress({ done: 0, total: ids.length })
    // One at a time: each save refreshes the data the next card checks.
    for (const [index, id] of ids.entries()) {
      const save = savers.current.get(id)
      const outcome = save ? await save({ batch: true }) : 'skipped'
      counts[outcome] = (counts[outcome] ?? 0) + 1
      setProgress({ done: index + 1, total: ids.length })
    }
    setProgress(null)
    if (counts.failed) {
      setExpanded(true)
      setResult(`${counts.done} saved · ${counts.failed} failed. The reason is shown on each card.`)
    } else {
      setResult(`${counts.done} saved${counts.skipped ? ` · ${counts.skipped} left for you to check` : ''}.`)
    }
  }

  async function dismissAll() {
    for (const block of open) await onResolveProposal(message, block.id, 'dismissed')
    setResult('')
  }

  return (
    <section className="proposal-group" aria-label={`${blocks.length} suggestions`}>
      <header className="proposal-group-head">
        <span className="proposal-group-count">
          <strong>{blocks.length} suggestions</strong>
          <small>
            {busy
              ? `Saving ${progress.done} of ${progress.total}…`
              : result || (resolved ? `${resolved} handled · ${open.length} waiting` : 'Nothing is saved until you confirm')}
          </small>
        </span>
        {open.length > 0 && (
          <span className="proposal-group-actions">
            {batchable.length > 0 && (
              <button className="primary-button" disabled={busy || disabled} onClick={saveAll} type="button">
                <CheckCheck size={14} /> Save all ({batchable.length})
              </button>
            )}
            <button className="secondary-button" disabled={busy || disabled} onClick={dismissAll} type="button" aria-label="Dismiss all">
              <X size={13} /> <span className="proposal-dismiss-label">Dismiss all</span>
            </button>
          </span>
        )}
        {busy && (
          <span className="proposal-group-meter" aria-hidden="true">
            <span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </span>
        )}
      </header>
      <div className="proposal-group-list">
        {blocks.map((block, index) => (
          <ProposalCard
            action={{ ...block.proposal, id: block.id, status: block.status }}
            createdAt={message.created_at}
            disabled={disabled || busy}
            hidden={collapsible && !expanded && index >= collapsedCount}
            key={block.id ?? index}
            onResolve={(status) => onResolveProposal(message, block.id, status)}
            registerSaver={registerSaver}
          />
        ))}
      </div>
      {collapsible && (
        <button className="proposal-group-more" onClick={() => setExpanded((value) => !value)} type="button" aria-expanded={expanded}>
          <ChevronDown size={14} aria-hidden="true" />
          {expanded ? 'Show fewer' : `Show ${blocks.length - collapsedCount} more`}
        </button>
      )}
    </section>
  )
}

export default function ReplyBlocks({ message, onResolveProposal, disabled }) {
  const blocks = message.blocks ?? []
  if (!blocks.length) return null
  const proposals = blocks.filter((block) => block.type === 'proposal' && block.proposal)
  const grouped = proposals.length > 1
  let groupShown = false
  return (
    <div className="reply-blocks">
      {blocks.map((block, index) => {
        const key = block.id ?? `${block.type}-${index}`
        if (block.type === 'sources' && block.items?.length) return <Sources items={block.items} key={key} />
        if (block.type === 'analysis') return <Analysis block={block} key={key} />
        if (block.type === 'finance_report' && block.data) return <FinanceReport block={block} key={key} />
        if (block.type === 'habit_report' && block.habits?.length) return <HabitReport block={block} key={key} />
        if (block.type === 'alert') return <Alert block={block} key={key} />
        if (block.type === 'proposal' && block.proposal) {
          if (grouped) {
            if (groupShown) return null
            groupShown = true
            return <ProposalGroup blocks={proposals} disabled={disabled} key="proposal-group" message={message} onResolveProposal={onResolveProposal} />
          }
          return (
            <ProposalCard
              action={{ ...block.proposal, id: block.id, status: block.status }}
              createdAt={message.created_at}
              disabled={disabled}
              key={key}
              onResolve={(status) => onResolveProposal(message, block.id, status)}
            />
          )
        }
        return null
      })}
    </div>
  )
}
