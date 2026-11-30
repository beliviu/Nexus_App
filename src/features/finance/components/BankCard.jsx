import { Sparkle, Wifi } from 'lucide-react'

// A decorative card face for the running balance at the end of the month.
// It is not a real card and shows no account details.
export default function BankCard({ balance, carriedOver = 0, carriedFrom, monthLabel, holder, monthKey, money }) {
  const [year, month] = monthKey.split('-')
  return (
    <div className="bank-card" role="img" aria-label={`Balance for ${monthLabel}: ${money.format(balance)}`}>
      <div className="bank-card-top">
        <span className="bank-card-brand"><Sparkle size={16} strokeWidth={1.8} /> NEXUS</span>
        <Wifi className="bank-card-contactless" size={20} strokeWidth={1.8} />
      </div>
      <span className="bank-card-chip" aria-hidden="true" />
      <div className="bank-card-balance">
        <small>Balance · {monthLabel}</small>
        <strong className={balance < 0 ? 'is-negative' : ''}>{money.format(balance)}</strong>
        {carriedOver !== 0 && (
          <span className="bank-card-carry">
            {carriedOver > 0 ? '+' : '−'}{money.format(Math.abs(carriedOver))} carried over from {carriedFrom}
          </span>
        )}
      </div>
      <div className="bank-card-bottom">
        <span>{holder}</span>
        <span>{month}/{year.slice(2)}</span>
      </div>
    </div>
  )
}
