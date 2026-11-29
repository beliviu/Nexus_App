import {
  BookOpen,
  Bus,
  Gamepad2,
  HeartPulse,
  Receipt,
  ShoppingBag,
  Utensils,
  Wallet,
} from 'lucide-react'

const icons = [
  [/food|eat|meal|grocer|coffee|snack|makan|jajan|kopi/i, Utensils],
  [/transport|bus|fuel|gas|taxi|ojek|bensin|travel|parkir/i, Bus],
  [/bill|rent|internet|phone|electric|utilit|tagihan|kos|listrik|pulsa/i, Receipt],
  [/shop|cloth|belanja|baju/i, ShoppingBag],
  [/book|course|school|study|buku|kuliah|kursus/i, BookOpen],
  [/health|doctor|medic|gym|sehat|obat/i, HeartPulse],
  [/fun|game|movie|hobby|entertain|hiburan|nonton/i, Gamepad2],
]

function iconFor(category) {
  return icons.find(([pattern]) => pattern.test(category))?.[1] ?? Wallet
}

export default function Pockets({ categories, spent, money }) {
  if (categories.length === 0) return <p className="empty-copy">No spending this month.</p>
  const largest = categories[0][1]
  return (
    <div className="pockets">
      {categories.map(([category, total]) => {
        const Icon = iconFor(category)
        const share = Math.round((total / spent) * 100)
        return (
          <div className="pocket" key={category}>
            <span className="pocket-flap" aria-hidden="true" />
            <span className="pocket-icon"><Icon size={17} strokeWidth={1.8} /></span>
            <strong>{category}</strong>
            <span className="pocket-amount">{money.format(total)}</span>
            <span className="pocket-share">{share}% of spending</span>
            <span className="pocket-fill" aria-hidden="true"><span style={{ width: `${(total / largest) * 100}%` }} /></span>
          </div>
        )
      })}
    </div>
  )
}
