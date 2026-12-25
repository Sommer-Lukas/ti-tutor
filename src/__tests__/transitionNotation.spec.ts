import { describe, expect, it } from 'vitest'
import { applyTMAction, formatPDA, parsePDA, parseTM, toNotation } from '@/lib/transitionNotation'

const base = { id: 'e0', from: 'q0', to: 'q1', symbol: '' }

describe('PDA notation', () => {
  it('parses input, stack top and push', () => {
    expect(parsePDA('a,$/aa')).toEqual({ pdaInput: 'a', pdaStackTop: '$', pdaStackPush: 'aa' })
  })
  it('stores epsilon as empty', () => {
    expect(parsePDA('ε,a/ε')).toEqual({ pdaInput: '', pdaStackTop: 'a', pdaStackPush: '' })
  })
  it('accepts partial input while typing', () => {
    expect(parsePDA('a')).toEqual({ pdaInput: 'a', pdaStackTop: '', pdaStackPush: '' })
  })
  it('round-trips', () => {
    expect(formatPDA(parsePDA('b,$/ba$'))).toBe('b,$/ba$')
  })
})

describe('TM notation', () => {
  it.each([
    ['c/L', { read: 'c', action: 'L' }],
    ['cL', { read: 'c', action: 'L' }],
    ['a//', { read: 'a', action: '/' }],
    ['c/', null],
    ['c', null],
  ])('parses %s', (text, expected) => {
    expect(parseTM(text)).toEqual(expected)
  })
  it('stores L and R as movement and anything else as write', () => {
    const t = { ...base }
    applyTMAction(t, 'a', 'R')
    expect(toNotation(t, 'TM')).toBe('a/R')
    expect(t).toMatchObject({ tmMove: 'R', tmWrite: undefined })
    applyTMAction(t, 'a', 'b')
    expect(t).toMatchObject({ tmMove: undefined, tmWrite: 'b' })
  })
})
