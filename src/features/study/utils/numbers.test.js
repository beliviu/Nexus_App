// Run with: node --test src/features/study/utils/numbers.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculate, columnTotal, evaluate, findCalculation, formatExpression, formatNumber, formatTyped, isNumberText, parseNumber,
} from './numbers.js'

test('a typed number gets Indonesian separators', () => {
  assert.equal(formatTyped('200000'), '200.000')
  assert.equal(formatTyped('1500000'), '1.500.000')
  assert.equal(formatTyped('12500,5'), '12.500,5')
  assert.equal(formatTyped('Rp200000'), 'Rp200.000')
  assert.equal(formatTyped('Rp2000'), 'Rp2.000')
  assert.equal(formatTyped('(250000'), '(250.000')
  assert.equal(formatTyped('-75000'), '-75.000')
})

test('things that only look like amounts are left alone', () => {
  for (const word of ['500', '2026', '1998', '081234567890', '0001', 'INV-20260001', 'ID1234567', '200.000', '200,000', '12.5', 'v2', '1234567890123456789', '']) {
    assert.equal(formatTyped(word), null, word)
  }
})

test('parseNumber reads both grouped and plain writing', () => {
  assert.equal(parseNumber('1.500.000'), 1500000)
  assert.equal(parseNumber('12.500,5'), 12500.5)
  assert.equal(parseNumber('2.5'), 2.5)
  assert.equal(parseNumber('2,5'), 2.5)
  assert.equal(parseNumber('200000'), 200000)
  assert.equal(parseNumber('1.2.3'), null)
})

test('formatNumber hides floating point noise', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0,3')
  assert.equal(formatNumber(-1500000), '-1.500.000')
  assert.equal(formatNumber(2000), '2.000')
  assert.equal(formatNumber(10 / 3), '3,333333')
})

test('evaluate follows the usual order and reads percent like a phone calculator', () => {
  assert.equal(evaluate('2+3*4'), 14)
  assert.equal(evaluate('(2+3)×4'), 20)
  assert.equal(evaluate('10÷4'), 2.5)
  assert.equal(evaluate('2 x 3'), 6)
  assert.equal(evaluate('5−8'), -3)
  assert.equal(evaluate('1.500.000*12%'), 180000)
  assert.equal(evaluate('1000+11%'), 1110)
  assert.equal(evaluate('1000-10%'), 900)
  assert.equal(evaluate('-5+2'), -3)
  for (const bad of ['', '2+', '(2+3', '2 3', 'abc', '5/0', '2**3']) assert.equal(evaluate(bad), null, bad)
})

test('calculate gives the result already formatted', () => {
  assert.equal(calculate('200000+50000'), '250.000')
  assert.equal(calculate('2+'), null)
})

test('formatExpression groups every number inside a calculation', () => {
  assert.equal(formatExpression('2000*1500000+12,5'), '2.000*1.500.000+12,5')
})

test('typing "=" finds the calculation at the end of the line', () => {
  assert.deepEqual(findCalculation('200000+50000'), { from: 0, expression: '200.000+50.000', result: '250.000' })
  assert.deepEqual(findCalculation('Total: 2 + 3 '), { from: 7, expression: '2 + 3', result: '5' })
  assert.deepEqual(findCalculation('Soal 1. 2*3'), { from: 8, expression: '2*3', result: '6' })
  assert.deepEqual(findCalculation('1) 5*5'), { from: 3, expression: '5*5', result: '25' })
  assert.deepEqual(findCalculation('PPN = 1000+11%'), { from: 6, expression: '1.000+11%', result: '1.110' })
  assert.deepEqual(findCalculation('Rp200000+50000'), { from: 0, expression: 'Rp200.000+50.000', result: 'Rp250.000' })
})

test('algebra and plain sentences are not calculated', () => {
  for (const text of ['x', 'y = 2x+3', 'a+5', 'x-2*3', 'harga 5000', '50%', 'f(x)', '']) {
    assert.equal(findCalculation(text), null, text)
  }
})

test('a column total adds the numbers and skips words', () => {
  assert.deepEqual(columnTotal(['200.000', '50.000', 'Perlengkapan', '']), { text: '250.000', count: 2 })
  assert.deepEqual(columnTotal(['Rp200000', '-50.000']), { text: 'Rp150.000', count: 2 })
  assert.equal(columnTotal(['Kas', '10 unit']), null)
})

test('isNumberText marks cells that should sit on the right', () => {
  for (const yes of ['200.000', 'Rp 1.500', '-12,5', '10%', '500']) assert.equal(isNumberText(yes), true, yes)
  for (const no of ['Kas', '10 unit', '', '2+3']) assert.equal(isNumberText(no), false, no)
})
