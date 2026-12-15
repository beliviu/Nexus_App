import { useEffect, useRef } from 'react'
import { Calculator, Delete } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { calculate, evaluate, formatExpression } from '../utils/numbers.js'

// The raw expression never holds grouping dots: "1500000×12%". The comma is
// the decimal mark, and the dots only appear on screen (formatExpression).
export const emptyCalculation = { expression: '', done: null }

const operators = ['+', '−', '×', '÷']
const isOperator = (char) => operators.includes(char)

const keys = [
  ['C', '(', ')', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['%', '0', '000', ','],
]

const keyLabels = { C: 'Clear', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus', '%': 'Percent', ',': 'Decimal comma' }

// A result written back as raw input, e.g. 180000 or 2,5.
function rawNumber(value) {
  const text = String(Number(value.toFixed(6))).replace('.', ',')
  return /e/i.test(text) ? null : text.replace('-', '−')
}

const lastNumber = (expression) => /\d+(?:,\d*)?$/.exec(expression)?.[0] ?? ''

// One key press: returns the next calculation state.
export function press(calc, key) {
  let { expression } = calc
  const { done } = calc
  const last = expression.at(-1) ?? ''

  if (key === 'C') return emptyCalculation
  if (key === 'back') return { expression: done ? '' : expression.slice(0, -1), done: null }

  if (key === '=') {
    const value = evaluate(expression)
    const raw = value === null ? null : rawNumber(value)
    if (raw === null || done) return calc
    return { expression: raw, done: { expression, result: calculate(expression) } }
  }

  // After "=", a digit starts afresh; an operator carries the answer on.
  if (done && /^[\d,(]|000$/.test(key)) expression = ''

  if (/^\d$/.test(key)) {
    if (last === ')' || last === '%') return { expression: `${expression}×${key}`, done: null }
    if (lastNumber(expression) === '0') return { expression: expression.slice(0, -1) + key, done: null }
    return { expression: expression + key, done: null }
  }

  if (key === '000') {
    const number = lastNumber(expression)
    if (!number || number === '0') return { expression, done: null }
    return { expression: expression + key, done: null }
  }

  if (key === ',') {
    const number = lastNumber(expression)
    if (number.includes(',')) return { expression, done: null }
    if (!number) return { expression: `${expression}${/[)%]$/.test(expression) ? '×' : ''}0,`, done: null }
    return { expression: `${expression},`, done: null }
  }

  if (isOperator(key)) {
    if (!expression) return key === '−' ? { expression: '−', done: null } : calc
    if (last === '(') return key === '−' ? { expression: expression + key, done: null } : calc
    if (isOperator(last)) {
      // "×−" is allowed for a negative number; otherwise the new operator wins.
      if (key === '−' && (last === '×' || last === '÷')) return { expression: expression + key, done: null }
      const trimmed = expression.replace(/[+−×÷]+$/, '')
      return trimmed ? { expression: trimmed + key, done: null } : calc
    }
    return { expression: expression.replace(/,$/, '') + key, done: null }
  }

  if (key === '%') {
    if (!/[\d)]$/.test(expression)) return calc
    return { expression: `${expression.replace(/,$/, '')}%`, done: null }
  }

  if (key === '(') {
    const joiner = /[\d)%]$/.test(expression) ? '×' : ''
    return { expression: `${expression}${joiner}(`, done: null }
  }

  if (key === ')') {
    const open = (expression.match(/\(/g) ?? []).length - (expression.match(/\)/g) ?? []).length
    if (open <= 0 || !/[\d)%]$/.test(expression)) return calc
    return { expression: `${expression})`, done: null }
  }

  return calc
}

const keyboard = {
  '+': '+', '-': '−', '−': '−', '*': '×', '×': '×', x: '×', X: '×', '/': '÷', '÷': '÷',
  '%': '%', '(': '(', ')': ')', ',': ',', '.': ',', '=': '=', Enter: '=', Backspace: 'back', Delete: 'C', c: 'C', C: 'C',
}

// A pocket calculator in a sheet. Its buttons never focus a text field, so the
// phone's keyboard stays down; a physical keyboard works as well.
export default function CalculatorSheet({ calc, onChange, onInsert, onClose }) {
  const live = useRef(null)
  live.current = { calc, onChange }

  // The display takes focus on open (not a field, so no phone keyboard), which
  // also keeps Enter from pressing the close button.
  useEffect(() => {
    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      // Enter on an action button (Insert, Close) keeps its own meaning.
      if (event.key === 'Enter' && event.target instanceof Element && event.target.closest('.study-calc-actions, .sheet-heading')) return
      const key = /^\d$/.test(event.key) ? event.key : keyboard[event.key]
      if (!key) return
      event.preventDefault()
      const { calc: current, onChange: change } = live.current
      change(press(current, key))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const { expression, done } = calc
  const result = done ? done.result : calculate(expression)
  const working = done ? done.expression : expression
  const showPreview = !done && result !== null && /[+−×÷%(]/.test(expression)
  const ready = result !== null && (done || expression)

  const tap = (key) => onChange(press(calc, key))

  return (
    <BottomSheet icon={<Calculator size={17} />} onClose={onClose} title="Calculator">
      <div className="study-calc">
        <output aria-live="polite" className={`study-calc-display${done ? ' is-done' : ''}`} data-autofocus tabIndex={-1}>
          {done ? (
            <>
              <span className="study-calc-working">{formatExpression(done.expression)} =</span>
              <span className="study-calc-main">{done.result}</span>
            </>
          ) : (
            <>
              <span className="study-calc-main">{expression ? formatExpression(expression) : '0'}</span>
              <span className={`study-calc-preview${showPreview ? '' : ' is-hidden'}`}>= {showPreview ? result : ''}</span>
            </>
          )}
        </output>

        <div className="study-calc-keys">
          {keys.flat().map((key) => (
            <button
              aria-label={keyLabels[key]}
              className={`study-calc-key${isOperator(key) ? ' is-operator' : ''}${key === 'C' ? ' is-clear' : ''}`}
              key={key}
              onClick={() => tap(key)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {key}
            </button>
          ))}
          <button aria-label="Backspace" className="study-calc-key is-soft" onClick={() => tap('back')} onMouseDown={(event) => event.preventDefault()} type="button">
            <Delete size={22} strokeWidth={1.9} />
          </button>
          <button className="study-calc-key is-equals" onClick={() => tap('=')} onMouseDown={(event) => event.preventDefault()} type="button">=</button>
        </div>

        <div className="study-calc-actions">
          <button className="secondary-button" disabled={!ready} onClick={() => onInsert(`${formatExpression(working)} = ${result}`)} type="button">
            Insert with working
          </button>
          <button className="primary-button" disabled={!ready} onClick={() => onInsert(result)} type="button">
            Insert result
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
