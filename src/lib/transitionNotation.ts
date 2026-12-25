/**
 * transitionNotation.ts — Compact text notation for transition labels.
 *
 *  - DEA / NEA: `a`
 *  - PDA:       `input,stackTop/stackPush` (empty or ε = epsilon)
 *  - TM:        `read/action`, action is L, R or the symbol to write
 */

import type { Transition } from './automaton'
import { formatTransitionLabel } from './automatonTypes'
import type { AutomatonType } from './automatonTypes'

export interface PDAFields {
  pdaInput: string
  pdaStackTop: string
  pdaStackPush: string
}

const stripEpsilon = (value: string) => value.replace(/ε/g, '')

/** Input and stack top hold one symbol; the push part may hold several. */
export const parsePDA = (text: string): PDAFields => {
  const [left = '', push = ''] = text.replace(/\s/g, '').split('/')
  const [input = '', stackTop = ''] = left.split(',')
  return {
    pdaInput: stripEpsilon(input).charAt(0),
    pdaStackTop: stripEpsilon(stackTop).charAt(0),
    pdaStackPush: stripEpsilon(push),
  }
}

export const formatPDA = (t: Partial<PDAFields>): string =>
  `${t.pdaInput || 'ε'},${t.pdaStackTop || 'ε'}/${t.pdaStackPush || 'ε'}`

/** Returns null while the notation is incomplete. The slash may be omitted. */
export const parseTM = (text: string): { read: string; action: string } | null => {
  const compact = text.replace(/\s/g, '')
  const read = compact.charAt(0)
  const rest = compact.slice(1)
  const action = (rest.startsWith('/') ? rest.slice(1) : rest).charAt(0)
  return read && action ? { read, action } : null
}

export const applyTMAction = (t: Transition, read: string, action: string) => {
  t.symbol = read
  const isMove = action === 'L' || action === 'R'
  t.tmMove = isMove ? (action as 'L' | 'R') : undefined
  t.tmWrite = isMove ? undefined : action
}

/** Text shown in the inline label field when a transition is selected. */
export const toNotation = (t: Transition, type: AutomatonType): string => {
  if (type === 'PDA') return t.pdaInput || t.pdaStackTop || t.pdaStackPush ? formatPDA(t) : ''
  if (type === 'TM') {
    const action = t.tmWrite ?? t.tmMove
    return t.symbol && action ? `${t.symbol}/${action}` : ''
  }
  return t.symbol
}

/** Label drawn on the line; `?` marks what is still missing. */
export const canvasLabel = (t: Transition, type: AutomatonType): string => {
  if (type === 'TM') return `${t.symbol || '?'}/${t.tmWrite ?? t.tmMove ?? '?'}`
  if (type !== 'PDA' && !t.symbol) return '?'
  return formatTransitionLabel(type, {
    symbol: t.symbol,
    input: t.pdaInput,
    stackTop: t.pdaStackTop,
    stackPush: t.pdaStackPush,
  })
}
