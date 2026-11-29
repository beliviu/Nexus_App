import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Save, Trash2, Wallet } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import Card from '../../../components/ui/Card.jsx'
import { formatDate, getLocalDateKey } from '../../../lib/dateUtils.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'

// Amounts are stored as plain numbers; this sets how they are displayed.
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const defaultCategories = {
  expense: ['Food', 'Transport', 'Bills', 'Shopping', 'Books', 'Health', 'Fun', 'Other'],
  income: ['Salary', 'Allowance', 'Freelance', 'Gift', 'Other'],
}

function shiftMonth(monthKey, amount) {
  const [year, month] = monthKey.split('-').map(Number)
  const date = new Date(year, month - 1 + amount, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function emptyForm(kind = 'expense') {
  return { kind, amount: '', category: '', note: '', occurred_on: getLocalDateKey() }
}

export default function FinancePage() {
  const { transactions, loading, saving, createTransaction, updateTransaction, removeTransaction } = useProductivity()
  const location = useLocation()
  const [month, setMonth] = useState(() => getLocalDateKey().slice(0, 7))
  const [form, setForm] = useState(() => emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const amountRef = useRef(null)

  useEffect(() => {
    if (new URLSearchParams(location.search).get('new')) amountRef.current?.focus()
  }, [location.key, loading])

  const monthTransactions = useMemo(() => transactions
    .filter((item) => item.occurred_on.startsWith(month))
    .sort((left, right) => right.occurred_on.localeCompare(left.occurred_on)
      || new Date(right.created_at ?? 0) - new Date(left.created_at ?? 0)), [transactions, month])

  const income = monthTransactions.filter((item) => item.kind === 'income').reduce((sum, item) => sum + Number(item.amount), 0)
  const spent = monthTransactions.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + Number(item.amount), 0)
  const byCategory = Object.entries(monthTransactions
    .filter((item) => item.kind === 'expense')
    .reduce((totals, item) => ({ ...totals, [item.category]: (totals[item.category] ?? 0) + Number(item.amount) }), {}))
    .sort((left, right) => right[1] - left[1])
  const usedCategories = [...new Set(transactions.filter((item) => item.kind === form.kind).map((item) => item.category))]
  const categoryOptions = [...new Set([...usedCategories, ...defaultCategories[form.kind]])]
  const days = monthTransactions.reduce((groups, item) => {
    const group = groups.find((entry) => entry.date === item.occurred_on)
    if (group) group.items.push(item)
    else groups.push({ date: item.occurred_on, items: [item] })
    return groups
  }, [])

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function startEdit(item) {
    setEditingId(item.id)
    setForm({ kind: item.kind, amount: String(item.amount), category: item.category, note: item.note, occurred_on: item.occurred_on })
    setError('')
    amountRef.current?.focus()
  }

  function resetForm() {
    setEditingId(null)
    setForm((current) => emptyForm(current.kind))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    try {
      if (editingId) await updateTransaction(editingId, form)
      else await createTransaction(form)
      setMonth(form.occurred_on.slice(0, 7))
      resetForm()
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete this ${item.kind} of ${money.format(item.amount)}?`)) return
    setError('')
    try {
      await removeTransaction(item.id)
      if (editingId === item.id) resetForm()
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  if (loading) return <div className="page-loading" role="status">Loading your finances…</div>

  return (
    <div className="module-page">
      <div className="module-heading">
        <div>
          <span className="eyebrow"><Wallet size={14} /> Finance</span>
          <h1>Money, made simple</h1>
          <p>See where it comes from and where it goes.</p>
        </div>
        <div className="month-switcher">
          <button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} type="button" aria-label="Previous month"><ChevronLeft size={17} /></button>
          <strong>{monthLabel.format(new Date(`${month}-01T12:00:00`))}</strong>
          <button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} type="button" aria-label="Next month"><ChevronRight size={17} /></button>
        </div>
      </div>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}

      <div className="module-grid">
        <div className="module-column">
          <Card className="module-card finance-summary">
            <span className="eyebrow">Balance this month</span>
            <strong className={`finance-balance${income - spent < 0 ? ' is-negative' : ''}`}>{money.format(income - spent)}</strong>
            <div className="finance-split">
              <div><span className="legend-dot is-sage" />Income<strong>{money.format(income)}</strong></div>
              <div><span className="legend-dot is-accent" />Spent<strong>{money.format(spent)}</strong></div>
            </div>
          </Card>

          <Card className="module-card">
            <div className="card-heading"><h2>Transactions</h2><span className="muted-label">{monthTransactions.length} this month</span></div>
            {days.length === 0 ? (
              <p className="empty-copy">Nothing recorded for this month yet.</p>
            ) : days.map((day) => (
              <div className="tx-day" key={day.date}>
                <h3>{formatDate(day.date, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>
                <ul className="tx-list">
                  {day.items.map((item) => (
                    <li className={`tx-row${editingId === item.id ? ' is-editing' : ''}`} key={item.id}>
                      <span className={`tx-kind is-${item.kind}`} aria-hidden="true">{item.category.slice(0, 1).toUpperCase()}</span>
                      <span className="tx-copy">
                        <strong>{item.category}</strong>
                        {item.note && <small>{item.note}</small>}
                      </span>
                      <span className={`tx-amount is-${item.kind}`}>
                        {item.kind === 'income' ? '+' : '−'}{money.format(item.amount)}
                      </span>
                      <button className="row-icon-button" onClick={() => startEdit(item)} type="button" aria-label={`Edit ${item.category} ${item.kind}`}><Pencil size={14} /></button>
                      <button className="row-icon-button" onClick={() => handleDelete(item)} type="button" aria-label={`Delete ${item.category} ${item.kind}`}><Trash2 size={14} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        </div>

        <div className="module-column">
          <Card className="module-card">
            <div className="card-heading"><h2>{editingId ? 'Edit transaction' : 'Add transaction'}</h2></div>
            <form className="productivity-form" onSubmit={handleSubmit}>
              <div className="segmented field-wide" role="radiogroup" aria-label="Type">
                {['expense', 'income'].map((kind) => (
                  <button aria-checked={form.kind === kind} key={kind} onClick={() => update('kind', kind)} role="radio" type="button">
                    {kind === 'expense' ? 'Expense' : 'Income'}
                  </button>
                ))}
              </div>
              <label className="field-wide">
                <span>Amount</span>
                <input inputMode="decimal" min="0.01" onChange={(event) => update('amount', event.target.value)} placeholder="0" ref={amountRef} required step="any" type="number" value={form.amount} />
              </label>
              <label>
                <span>Category</span>
                <input list="finance-categories" maxLength={40} onChange={(event) => update('category', event.target.value)} placeholder={defaultCategories[form.kind][0]} required value={form.category} />
                <datalist id="finance-categories">
                  {categoryOptions.map((category) => <option key={category} value={category} />)}
                </datalist>
              </label>
              <label>
                <span>Date</span>
                <input onChange={(event) => update('occurred_on', event.target.value)} required type="date" value={form.occurred_on} />
              </label>
              <label className="field-wide">
                <span>Note (optional)</span>
                <input maxLength={500} onChange={(event) => update('note', event.target.value)} placeholder="What was it for?" value={form.note} />
              </label>
              <button className="primary-button" disabled={saving} type="submit">
                {editingId ? <><Save size={15} /> Save changes</> : <><Plus size={15} /> Add {form.kind}</>}
              </button>
              {editingId && <button className="secondary-button" onClick={resetForm} type="button">Cancel</button>}
            </form>
          </Card>

          <Card className="module-card">
            <div className="card-heading"><h2>Spending by category</h2></div>
            {byCategory.length === 0 ? (
              <p className="empty-copy">No spending this month.</p>
            ) : byCategory.map(([category, total]) => (
              <div className="meter-row" key={category}>
                <div className="meter-copy">
                  <strong>{category}</strong>
                  <span>{money.format(total)} · {Math.round((total / spent) * 100)}%</span>
                </div>
                <div className="meter-track" aria-hidden="true"><span style={{ width: `${(total / byCategory[0][1]) * 100}%` }} /></div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}
