/**
 * simulationDisplay.ts — Shared helpers for showing simulation steps.
 */

import { currentProject } from './automatonStore'

/** Steps reference states by ID; users know them by their label. */
export const stateLabel = (id: string): string =>
  currentProject.value.states.find((s) => s.id === id)?.label ?? id

export const stateLabels = (state: string | string[] | null | undefined): string => {
  if (Array.isArray(state)) return `{${state.map(stateLabel).join(', ')}}`
  return state ? stateLabel(state) : '–'
}

/** The blank symbol of a Turing machine is shown as '#'. */
export const tapeSymbol = (symbol: string): string => (symbol === '□' ? '#' : symbol)
