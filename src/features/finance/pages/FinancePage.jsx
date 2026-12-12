import { useEffect, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus, Save, Trash2, Wallet } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { ScreenHeader, ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useTabsId } from '../../../components/layout/OneScreen.jsx'
import GoalLinkSelect from '../../../components/ui/GoalLinkSelect.jsx'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import BankCard from '../components/BankCard.jsx'
import Pockets from '../components/Pockets.jsx'
import { formatDate, getLocalDateKey } from '../../../lib/dateUtils.js'
import { money } from '../../../lib/format.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'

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
  return { kind, amount: '', category: '', note: '', occurred_on: getLocalDateKey(), goal_id: '' }
}

export default function FinancePage() {
  const { transactions, goals, loading, saving, createTransaction, updateTransaction, removeTransaction } = useProductivity()
  const location = useLocation()
  const { user } = useAuth()
  const holder = (user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Personal wallet').toUpperCase()
  const [month, setMonth] = useState(() => getLocalDateKey().slice(0, 7))
  const [form, setForm] = useState(() => emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  // On phones a whole row opens the edit sheet; wider screens show icons.
  const compact = useMediaQuery('(max-width: 860px)')
  // Adding and editing happen in a sheet, so the page stays one screen.
  const [sheetOpen, setSheetOpen] = useState(false)
  const [panel, setPanel] = useState('transactions')
  const tabsId = useTabsId('finance')

  useEffect(() => {
    if (!new URLSearchParams(location.search).get('new')) return
    resetForm()
    setSheetOpen(true)
  }, [location.key, loading])

  const monthTransactions = useMemo(() => transactions
    .filter((item) => item.occurred_on.startsWith(month))
    .sort((left, right) => right.occurred_on.localeCompare(left.occurred_on)
      || new Date(right.created_at ?? 0) - new Date(left.created_at ?? 0)), [transactions, month])

  const income = monthTransactions.filter((item) => item.kind === 'income').reduce((sum, item) => sum + Number(item.amount), 0)
  const spent = monthTransactions.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + Number(item.amount), 0)
  // What is left from every earlier month rolls into this one, so the card
  // shows a running balance instead of starting from zero each month.
  const carriedOver = transactions
    .filter((item) => item.occurred_on < `${month}-01`)
    .reduce((sum, item) => sum + (item.kind === 'income' ? 1 : -1) * Number(item.amount), 0)
  const previousMonthLabel = monthLabel.format(new Date(`${shiftMonth(month, -1)}-01T12:00:00`)).split(' ')[0]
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
    setForm({ kind: item.kind, amount: String(item.amount), category: item.category, note: item.note, occurred_on: item.occurred_on, goal_id: item.goal_id || '' })
    setError('')
    setSheetOpen(true)
  }

  function resetForm() {
    setEditingId(null)
    setForm((current) => emptyForm(current.kind))
  }

  function openAddSheet() {
    resetForm()
    setError('')
    setSheetOpen(true)
  }

  function closeSheet() {
    setSheetOpen(false)
    resetForm()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    try {
      if (editingId) await updateTransaction(editingId, form)
      else await createTransaction(form)
      setMonth(form.occurred_on.slice(0, 7))
      resetForm()
      setSheetOpen(false)
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete this ${item.kind} of ${money.format(item.amount)}?`)) return
    setError('')
    try {
      await removeTransaction(item.id)
      if (editingId === item.id) closeSheet()
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  if (loading) return <div className="page-loading" role="status">Loading your finances…</div>

  const editingItem = editingId ? transactions.find((item) => item.id === editingId) : null
  const keptShare = income > 0 ? Math.max(0, Math.round(((income - spent) / income) * 100)) : 0
  const currentMonthLabel = monthLabel.format(new Date(`${month}-01T12:00:00`))
  const transactionForm = (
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
        <input data-autofocus={editingId ? undefined : true} inputMode="decimal" min="0.01" onChange={(event) => update('amount', event.target.value)} placeholder="0" required step="any" type="number" value={form.amount} />
        {Number(form.amount) > 0 && <small className="amount-preview">{money.format(Number(form.amount))}</small>}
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
      <GoalLinkSelect goals={goals} onChange={(value) => update('goal_id', value)} value={form.goal_id} />
      <button className="primary-button" disabled={saving} type="submit">
        {editingId ? <><Save size={15} /> Save changes</> : <><Plus size={15} /> Add {form.kind}</>}
      </button>
      <button className="secondary-button" onClick={closeSheet} type="button">Cancel</button>
      {editingItem && (
        <button className="text-button sheet-delete field-wide" disabled={saving} onClick={() => handleDelete(editingItem)} type="button">
          <Trash2 size={15} /> Delete this {editingItem.kind}
        </button>
      )}
    </form>
  )

  return (
    <ScreenPage className="finance-page">
      <ScreenHeader
        actions={(
          <>
            <div className="month-switcher">
              <button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} type="button" aria-label="Previous month"><ChevronLeft size={17} /></button>
              <strong aria-live="polite">{currentMonthLabel}</strong>
              <button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} type="button" aria-label="Next month"><ChevronRight size={17} /></button>
            </div>
            <button className="primary-button" onClick={openAddSheet} type="button"><Plus size={16} /> <span className="wide-only">Add transaction</span><span className="phone-only">Add</span></button>
          </>
        )}
        className="finance-heading"
        eyebrow="Finance"
        icon={<Wallet size={14} />}
        subtitle="See where it comes from and where it goes."
        title="Money, made simple"
      />
      {error && !sheetOpen && <p className="form-message form-message-error" role="alert">{error}</p>}

      <div className="screen-body finance-layout">
        <section className="finance-overview" aria-label={`${currentMonthLabel} overview`}>
          <BankCard
            balance={carriedOver + income - spent}
            carriedOver={carriedOver}
            carriedFrom={previousMonthLabel}
            holder={holder}
            money={money}
            monthKey={month}
            monthLabel={currentMonthLabel}
          />
          <div className="finance-split">
            <div className="flow-tile is-income"><span className="flow-icon"><ArrowDownLeft size={16} /></span>Money in<strong>{money.format(income)}</strong></div>
            <div className="flow-tile is-expense"><span className="flow-icon"><ArrowUpRight size={16} /></span>Money out<strong>{money.format(spent)}</strong></div>
          </div>
          <div className="card savings-tile">
            <div className="savings-jar" aria-hidden="true">
              <span style={{ height: `${income > 0 ? Math.min(100, Math.max(0, ((income - spent) / income) * 100)) : 0}%` }} />
            </div>
            <div className="meter-copy">
              <strong>Kept this month</strong>
              <span>{income > 0 ? `${keptShare}% of income` : 'No income recorded'}</span>
            </div>
          </div>
        </section>

        <section className="screen-card finance-panel" aria-label="Money detail">
          <ScreenTabs
            idBase={tabsId}
            label="Show"
            onChange={setPanel}
            tabs={[
              { id: 'transactions', label: 'Transactions', count: monthTransactions.length },
              { id: 'pockets', label: 'Pockets', count: byCategory.length },
            ]}
            value={panel}
          />
          <ScreenPanel id="transactions" idBase={tabsId} value={panel}>
            <ScrollArea className="finance-scroll is-capped" label={`Transactions in ${currentMonthLabel}`}>
              {days.length === 0 ? (
                <p className="empty-copy finance-empty">Nothing recorded for this month yet.</p>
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
                        {compact ? (
                          // The whole row opens the edit sheet, which also holds Delete.
                          <button className="tx-open" onClick={() => startEdit(item)} type="button" aria-label={`Edit ${item.category} ${item.kind}, ${money.format(item.amount)}`} />
                        ) : (
                          <>
                            <button className="row-icon-button" onClick={() => startEdit(item)} type="button" aria-label={`Edit ${item.category} ${item.kind}`}><Pencil size={14} /></button>
                            <button className="row-icon-button" onClick={() => handleDelete(item)} type="button" aria-label={`Delete ${item.category} ${item.kind}`}><Trash2 size={14} /></button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </ScrollArea>
          </ScreenPanel>
          <ScreenPanel id="pockets" idBase={tabsId} value={panel}>
            <ScrollArea className="finance-scroll is-capped" label="Spending pockets">
              <p className="muted-label pockets-caption">Where your money went in {currentMonthLabel}</p>
              <Pockets categories={byCategory} money={money} spent={spent} />
            </ScrollArea>
          </ScreenPanel>
        </section>
      </div>

      {sheetOpen && (
        <BottomSheet onClose={closeSheet} title={editingId ? 'Edit transaction' : 'Add transaction'}>
          {error && <p className="inline-form-error" role="alert">{error}</p>}
          {transactionForm}
        </BottomSheet>
      )}
    </ScreenPage>
  )
}
