// Amounts are stored as plain numbers; this sets how they are displayed.
export const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
