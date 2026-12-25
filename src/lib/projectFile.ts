/**
 * projectFile.ts — Reads and checks exported project files.
 *
 * A file can come from anywhere, and whatever is imported is saved to
 * localStorage, so nothing the editor cannot display may get through.
 */

import type { AutomatonProject, State, Transition } from './automaton'
import type { TestCase } from './automatonStore'
import { AUTOMATON_TYPES, type AutomatonType } from './automatonTypes'
import { tr } from './i18n'

type Fields = Record<string, unknown>

export interface ProjectFile {
  project: Pick<AutomatonProject, 'name' | 'type' | 'states' | 'transitions' | 'pdaConfig'>
  testCases: Omit<TestCase, 'id' | 'projectId'>[]
}

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''
const areNumbers = (...values: unknown[]) => values.every(Number.isFinite)

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

const optionalText = (source: Fields, key: string) =>
  typeof source[key] === 'string' ? { [key]: source[key] } : {}

function readState(value: unknown): State {
  check(
    isObject(value) &&
      isText(value.id) &&
      typeof value.label === 'string' &&
      isObject(value.position) &&
      areNumbers(value.position.x, value.position.y),
    tr('Ein Zustand in der Datei ist unvollständig.', 'A state in the file is incomplete.'),
  )
  return {
    id: value.id,
    label: value.label,
    isStart: value.isStart === true,
    isFinal: value.isFinal === true,
    position: { x: value.position.x as number, y: value.position.y as number },
    ...(areNumbers(value.startAngle) && { startAngle: value.startAngle as number }),
  }
}

function readTransition(value: unknown, stateIds: Set<string>): Transition {
  check(
    isObject(value) && isText(value.id) && typeof value.symbol === 'string',
    tr('Ein Übergang in der Datei ist unvollständig.', 'A transition in the file is incomplete.'),
  )
  const { id, from, to, symbol, curve, loop } = value
  check(
    isText(from) && isText(to) && stateIds.has(from) && stateIds.has(to),
    tr('Ein Übergang verweist auf einen Zustand, der in der Datei fehlt.', 'A transition refers to a state that is missing from the file.'),
  )
  return {
    id,
    from,
    to,
    symbol,
    ...optionalText(value, 'pdaInput'),
    ...optionalText(value, 'pdaStackTop'),
    ...optionalText(value, 'pdaStackPush'),
    ...optionalText(value, 'tmWrite'),
    ...((value.tmMove === 'L' || value.tmMove === 'R') && { tmMove: value.tmMove }),
    ...(isObject(curve) &&
      areNumbers(curve.distance, curve.weight) && {
        curve: { distance: curve.distance as number, weight: curve.weight as number },
      }),
    ...(isObject(loop) &&
      areNumbers(loop.angle, loop.size) && {
        loop: { angle: loop.angle as number, size: loop.size as number },
      }),
  }
}

function readTestCase(value: unknown, type: AutomatonType): ProjectFile['testCases'][number] {
  check(
    isObject(value) &&
      typeof value.input === 'string' &&
      typeof value.expectedAccepted === 'boolean',
    tr('Ein Testfall in der Datei ist unvollständig.', 'A test case in the file is incomplete.'),
  )
  const { input, expectedAccepted, expectedOutput, tmHeadEnd } = value
  return {
    input,
    expectedAccepted,
    ...(type === 'TM' && {
      expectedOutput: typeof expectedOutput === 'string' ? expectedOutput : '',
      tmHeadEnd: tmHeadEnd === 'end' || tmHeadEnd === 'any' ? tmHeadEnd : 'start',
    }),
  }
}

/** Parses an exported file. Throws an error with a message for the user if it is unusable. */
export function parseProjectFile(text: string): ProjectFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  check(isObject(data) && isObject(data.project), tr('Die Datei ist kein exportierter Automat.', 'The file is not an exported automaton.'))

  const { name, type, states: rawStates, transitions: rawTransitions, pdaConfig } = data.project
  const rawTests = data.testCases ?? []
  check(
    isText(name) &&
      isText(type) &&
      Object.keys(AUTOMATON_TYPES).includes(type) &&
      Array.isArray(rawStates) &&
      Array.isArray(rawTransitions) &&
      Array.isArray(rawTests),
    tr('Die Datei ist kein exportierter Automat.', 'The file is not an exported automaton.'),
  )
  const automatonType = type as AutomatonType

  const states = rawStates.map(readState)
  const stateIds = new Set(states.map((s) => s.id))
  const transitions = rawTransitions.map((t) => readTransition(t, stateIds))
  // States and transitions share one id space on the canvas.
  const ids = new Set([...stateIds, ...transitions.map((t) => t.id)])
  check(
    ids.size === states.length + transitions.length,
    tr('Die Datei enthält doppelte Zustände oder Übergänge.', 'The file contains duplicate states or transitions.'),
  )

  const stackSymbol = isObject(pdaConfig) ? pdaConfig.startStackSymbol : undefined
  return {
    project: {
      name,
      type: automatonType,
      states,
      transitions,
      ...(automatonType === 'PDA' && {
        pdaConfig: { startStackSymbol: isText(stackSymbol) ? stackSymbol : '$' },
      }),
    },
    testCases: rawTests.map((t) => readTestCase(t, automatonType)),
  }
}

/** File name for an export, without characters that file systems reject. */
export const fileName = (name: string, extension: string) => `${name.replace(/[\\/:*?"<>|]/g, '-')}.${extension}`
