import { Link } from 'react-router-dom'
import { Sparkles, Wallet } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { money } from '../../../lib/format.js'
import { moneySnapshot } from '../insights.js'

const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

// A report computed from the transactions on this device; no AI involved.
export default function MoneyReport({ transactions, onClose, onAsk, disabled }) {
  const report = moneySnapshot(transactions)
  const change = report.change === null ? null : Math.round(report.change * 100)

  return (
    <BottomSheet icon={<Wallet size={17} />} onClose={onClose} title="Money this month">
      <div className="money-report">
        <div className="money-report-balance">
          <small>{monthName.format(new Date(`${report.month}-01T12:00:00`))} · balance</small>
          <strong className={report.balance < 0 ? 'is-negative' : ''}>{money.format(report.balance)}</strong>
          {report.carriedOver !== 0 && (
            <span>{report.carriedOver > 0 ? '+' : '−'}{money.format(Math.abs(report.carriedOver))} carried over from earlier months</span>
          )}
        </div>

        <dl className="money-report-totals">
          <div><dt>Income</dt><dd>{money.format(report.income)}</dd></div>
          <div><dt>Spent</dt><dd>{money.format(report.spent)}</dd></div>
        </dl>
        <p className={`money-report-change${change > 0 ? ' is-up' : change < 0 ? ' is-down' : ''}`}>
          {change === null
            ? 'Nothing was spent in the same days last month, so there is nothing to compare yet.'
            : change === 0
              ? 'Spending matches the same days last month.'
              : `Spending is ${Math.abs(change)}% ${change > 0 ? 'higher' : 'lower'} than the same days last month (${money.format(report.spentBefore)}).`}
        </p>

        {report.categories.length ? (
          <section aria-labelledby="money-report-categories">
            <h3 id="money-report-categories">Where it went</h3>
            <ul className="money-report-categories">
              {report.categories.slice(0, 5).map((category) => (
                <li key={category.name}>
                  <span className="money-report-row">
                    <span>{category.name}</span>
                    <strong>{money.format(category.amount)}</strong>
                  </span>
                  <span className="money-report-bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(3, category.share * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="money-report-empty">No expenses recorded this month yet.</p>
        )}

        <p className="core-footnote">
          These figures are computed on this device. Asking NEXUS sends this month’s summary to Gemini,
          and only if Finance is shared.
        </p>
        <div className="money-report-actions">
          <button
            className="primary-button"
            disabled={disabled}
            onClick={() => onAsk(
              'Review my money this month: where most of it went, whether my spending is on track compared with the same days last month, and one practical change I could make.',
              { focus: 'finance' },
            )}
            type="button"
          >
            <Sparkles size={15} /> Ask NEXUS
          </button>
          <Link className="secondary-button money-report-link" onClick={onClose} to="/finance">Open Finance</Link>
        </div>
      </div>
    </BottomSheet>
  )
}
