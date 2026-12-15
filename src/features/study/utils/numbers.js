// Numbers the Indonesian way (1.500.000,5) and the arithmetic behind typing
// "=", the calculator and the table's Total. Pure functions only.

const output = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 })

export function formatNumber(value) {
  return output.format(Object.is(value, -0) ? 0 : value)
}

const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

// A word that was just typed: "200000" → "200.000". null means leave it.
// Years, phone numbers and codes with letters are not amounts.
export function formatTyped(word) {
  const match = /^((?:Rp\.?|[(=\-−])*)([1-9]\d{3,14})(,\d+)?([)%]*)$/i.exec(word)
  if (!match) return null
  const [, prefix, whole, decimals = '', suffix] = match
  const year = Number(whole) >= 1900 && Number(whole) <= 2099
  if (year && !decimals && !/rp/i.test(prefix)) return null
  return `${prefix}${group(whole)}${decimals}${suffix}`
}

// "1.500.000,5", "2,5" and "2.5" all read as numbers.
export function parseNumber(text) {
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text)) return Number(text.replaceAll('.', '').replace(',', '.'))
  if (/^\d+([.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'))
  return null
}

const numberPattern = /\d+(?:[.,]\d+)*/g
const operators = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', x: '*', X: '*', '/': '/', '÷': '/', '%': '%', '(': '(', ')': ')' }

function tokenize(text) {
  const source = text.replace(/Rp\.?/gi, ' ')
  const tokens = []
  let index = 0
  while (index < source.length) {
    const char = source[index]
    if (/\s/.test(char)) {
      index += 1
    } else if (/\d/.test(char)) {
      const [word] = /^\d+(?:[.,]\d+)*/.exec(source.slice(index))
      const value = parseNumber(word)
      if (value === null) return null
      tokens.push(value)
      index += word.length
    } else if (operators[char]) {
      tokens.push(operators[char])
      index += 1
    } else {
      return null
    }
  }
  return tokens
}

// + − × ÷ with brackets. "%" works like a phone calculator: 1000+11% is 1110,
// 1000*11% is 110. Returns null for anything unfinished or impossible.
export function evaluate(text) {
  const tokens = tokenize(text)
  if (!tokens?.length) return null
  let position = 0
  let failed = false
  const next = () => tokens[position]
  const take = () => tokens[position++]

  function factor() {
    if (next() === '-') {
      take()
      const inner = factor()
      return { value: -inner.value, percent: inner.percent }
    }
    let value
    const token = take()
    if (typeof token === 'number') {
      value = token
    } else if (token === '(') {
      value = sum()
      if (take() !== ')') failed = true
    } else {
      failed = true
      value = 0
    }
    if (next() !== '%') return { value, percent: false }
    take()
    return { value: value / 100, percent: true }
  }

  function product() {
    let result = factor()
    while (next() === '*' || next() === '/') {
      const operator = take()
      const right = factor().value
      result = { value: operator === '*' ? result.value * right : result.value / right, percent: false }
    }
    return result
  }

  function sum() {
    let { value } = product()
    while (next() === '+' || next() === '-') {
      const sign = take() === '+' ? 1 : -1
      const right = product()
      value += sign * (right.percent ? value * right.value : right.value)
    }
    return value
  }

  const value = sum()
  return failed || position !== tokens.length || !Number.isFinite(value) ? null : value
}

export function calculate(text) {
  const value = evaluate(text)
  return value === null ? null : formatNumber(value)
}

export function formatExpression(text) {
  return text.replace(numberPattern, (word) => {
    const match = /^([1-9]\d{3,14})(,\d+)?$/.exec(word)
    return match ? `${group(match[1])}${match[2] ?? ''}` : word
  })
}

const hasOperation = (text) => /[\d%)]\s*[+\-−*×xX/÷]/.test(text)

// The longest calculation that ends the line, given the text before a typed "=".
export function findCalculation(line) {
  for (let from = 0; from < line.length; from += 1) {
    if (/\s/.test(line[from])) continue
    // Never start inside a word, or halfway through a longer sum such as "x - 2*3".
    if (/[\p{L}\d.,]/u.test(line[from - 1] ?? '')) continue
    if (/[+\-−*×÷/%(]$/.test(line.slice(0, from).trimEnd())) continue
    const candidate = line.slice(from).trimEnd()
    if (!hasOperation(candidate)) continue
    const value = evaluate(candidate)
    if (value === null) continue
    const currency = /rp/i.test(line) ? 'Rp' : ''
    const result = value < 0 ? `-${currency}${formatNumber(-value)}` : `${currency}${formatNumber(value)}`
    return { from, expression: formatExpression(candidate), result }
  }
  return null
}

export function columnTotal(texts) {
  let total = 0
  let count = 0
  let currency = ''
  for (const text of texts) {
    const match = /^([-−])?\s*(Rp\.?\s*)?([-−])?(\d+(?:[.,]\d+)*)$/i.exec(text.trim())
    const value = match ? parseNumber(match[4]) : null
    if (value === null) continue
    total += match[1] || match[3] ? -value : value
    count += 1
    if (match[2]) currency = 'Rp'
  }
  if (!count) return null
  return { text: `${total < 0 ? '-' : ''}${currency}${formatNumber(Math.abs(total))}`, count }
}

export function isNumberText(text) {
  return /^[-−(]?\s*(Rp\.?\s*)?[-−]?\d+([.,]\d+)*\s*%?\)?$/i.test(text.trim())
}
