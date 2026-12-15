import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calculator, Delete, X } from 'lucide-react'
import { calculate, formatExpression } from '../utils/numbers.js'

// The expression is plain text the person can type, paste and edit. Numbers
// may come grouped ("1.500.000") or not; evaluate() reads both, and the
// working is grouped (formatExpression) only when it is inserted.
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

// Typed * / x - become the calculator's own signs. One character for one, so
// the caret stays where it was.
const signs = { '*': '×', x: '×', X: '×', '/': '÷', '-': '−' }
const normalize = (text) => text.replace(/[*xX/-]/g, (char) => signs[char])

const lastNumber = (expression) => /\d+(?:[.,]\d*)*$/.exec(expression)?.[0] ?? ''

function equals(calc) {
  if (calc.done) return calc
  const result = calculate(calc.expression)
  if (result === null) return calc
  return { expression: normalize(result), done: { expression: calc.expression, result } }
}

// A keypad press with the caret at the end: returns the next state.
export function press(calc, key) {
  let { expression } = calc
  const { done } = calc
  const last = expression.at(-1) ?? ''

  if (key === 'C') return emptyCalculation
  if (key === 'back') return { expression: done ? '' : expression.slice(0, -1), done: null }
  if (key === '=') return equals(calc)

  // After "=", a digit starts afresh; an operator carries the answer on.
  if (done && /^[\d,(]/.test(key)) expression = ''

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
    return { expression: expression.replace(/[.,]$/, '') + key, done: null }
  }

  if (key === '%') {
    if (!/[\d)]$/.test(expression)) return calc
    return { expression: `${expression.replace(/[.,]$/, '')}%`, done: null }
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

// How far the on-screen keyboard pushes up from the bottom of the layout.
function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)))
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}

const keepFocus = (event) => event.preventDefault()

// A pocket calculator docked in the corner. It is not modal: the note stays
// readable and editable beside it. Keypad taps never move focus, so they do
// not raise the phone's keyboard; tapping the field does.
export default function CalculatorPanel({ calc, onChange, onInsert, onClose }) {
  const inputRef = useRef(null)
  const caret = useRef(null)
  const [typing, setTyping] = useState(false)
  const inset = useKeyboardInset()

  // A coarse pointer means a phone: there, focusing the field would raise the keyboard.
  useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) inputRef.current?.focus()
  }, [])

  useLayoutEffect(() => {
    const input = inputRef.current
    if (caret.current === null || !input || document.activeElement !== input) return
    input.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [calc])

  function handleInput(event) {
    caret.current = event.target.selectionStart
    onChange({ expression: normalize(event.target.value), done: null })
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault()
      onChange(equals(calc))
    }
  }

  function tap(key) {
    const input = inputRef.current
    const { expression } = calc
    const start = input?.selectionStart ?? expression.length
    const end = input?.selectionEnd ?? expression.length
    const midway = document.activeElement === input && (start !== end || end !== expression.length)
    if (!midway || key === 'C' || key === '=') {
      caret.current = null
      onChange(press(calc, key))
      return
    }
    // The caret sits inside the text: edit right there.
    if (key === 'back') {
      const from = start === end ? Math.max(0, start - 1) : start
      caret.current = from
      onChange({ expression: expression.slice(0, from) + expression.slice(end), done: null })
      return
    }
    caret.current = start + key.length
    onChange({ expression: expression.slice(0, start) + key + expression.slice(end), done: null })
  }

  const { expression, done } = calc
  const result = done ? done.result : calculate(expression)
  const working = done ? done.expression : expression
  const showPreview = !done && result !== null && /[+−×÷%(]/.test(expression)
  const ready = result !== null && expression.trim() !== ''
  const keyboardUp = inset > 80

  const panel = (
    <section
      aria-label="Calculator"
      className={`study-calc-panel${keyboardUp ? ' is-keyboard' : ''}${keyboardUp && typing ? ' is-typing' : ''}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose(true)
        }
      }}
      role="dialog"
      style={{ '--calc-keyboard': `${inset}px` }}
    >
      <div className="study-calc-head">
        <span><Calculator size={15} /> Calculator</span>
        <button aria-label="Close calculator" className="study-calc-close" onClick={() => onClose(false)} onMouseDown={keepFocus} type="button">
          <X size={16} />
        </button>
      </div>

      <div className="study-calc-screen">
        <span aria-live="polite" className={`study-calc-working${done ? '' : ' is-hidden'}`}>
          {done ? `${formatExpression(done.expression)} =` : ' '}
        </span>
        <div className="study-calc-field">
          <input
            aria-label="Expression"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="study-calc-input"
            enterKeyHint="done"
            inputMode="decimal"
            onBlur={() => setTyping(false)}
            onChange={handleInput}
            onFocus={() => setTyping(true)}
            onKeyDown={handleKeyDown}
            placeholder="0"
            ref={inputRef}
            spellCheck={false}
            type="text"
            value={expression}
          />
          <button aria-label="Backspace" className="study-calc-back" onClick={() => tap('back')} onMouseDown={keepFocus} type="button">
            <Delete size={19} strokeWidth={1.9} />
          </button>
        </div>
        <span aria-live="polite" className={`study-calc-preview${showPreview ? '' : ' is-hidden'}`}>= {showPreview ? result : ''}</span>
      </div>

      <div className="study-calc-keys">
        {keys.flat().map((key) => (
          <button
            aria-label={keyLabels[key]}
            className={`study-calc-key${isOperator(key) ? ' is-operator' : ''}${key === 'C' ? ' is-clear' : ''}`}
            key={key}
            onClick={() => tap(key)}
            onMouseDown={keepFocus}
            type="button"
          >
            {key}
          </button>
        ))}
      </div>

      <div className="study-calc-actions">
        <button aria-label="Equals" className="study-calc-key is-equals" onClick={() => tap('=')} onMouseDown={keepFocus} type="button">=</button>
        <button className="secondary-button" disabled={!ready} onClick={() => onInsert(`${formatExpression(working)} = ${result}`)} type="button">
          Insert with working
        </button>
        <button className="primary-button" disabled={!ready} onClick={() => onInsert(result)} type="button">
          Insert result
        </button>
      </div>
    </section>
  )

  // On <body>, so no transformed or blurred ancestor traps the fixed position.
  return createPortal(panel, document.body)
}
