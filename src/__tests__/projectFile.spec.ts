import { beforeEach, describe, expect, it } from 'vitest'
import {
  createProject,
  currentProjectId,
  importProject,
  projects,
  testCases,
  addTestCase,
} from '../lib/automatonStore'
import { fileName } from '../lib/projectFile'
import { shareText } from '../lib/shareLink'

const state = (id: string) => ({
  id,
  label: id,
  isStart: id === 'q0',
  isFinal: false,
  position: { x: 1, y: 2 },
})
const file = (project: object, testCases?: unknown) =>
  JSON.stringify({
    project: { name: 'P', type: 'DFA', states: [state('q0'), state('q1')], transitions: [], ...project },
    testCases,
  })

describe('project files', () => {
  beforeEach(() => {
    projects.value = []
    testCases.value = []
    currentProjectId.value = null
  })

  it('restores an exported project with shapes and test cases under a new id', () => {
    const original = createProject('Kopie', 'PDA')
    original.pdaConfig!.startStackSymbol = 'Z'
    original.states[0]!.startAngle = 90
    original.states.push({ ...state('q1') })
    original.transitions.push(
      { id: 'e0', from: 'q0', to: 'q1', symbol: '', pdaInput: 'a', pdaStackTop: '', pdaStackPush: 'aZ', curve: { distance: 40, weight: 0.3 } },
      { id: 'e1', from: 'q0', to: 'q0', symbol: '', pdaInput: 'b', loop: { angle: 45, size: 120 } },
    )
    addTestCase('ab', true)

    const copy = importProject(shareText(original, testCases.value.filter((t) => t.projectId === original.id)))

    expect(copy.id).not.toBe(original.id)
    expect(copy.name).toBe('Kopie')
    expect(copy.states).toEqual(original.states)
    expect(copy.transitions).toEqual(original.transitions)
    expect(copy.pdaConfig).toEqual({ startStackSymbol: 'Z' })
    const tests = testCases.value.filter((t) => t.projectId === copy.id)
    expect(tests).toHaveLength(1)
    expect(tests[0]).toMatchObject({ input: 'ab', expectedAccepted: true })
    expect(tests[0]!.id).not.toBe(testCases.value[0]!.id)
  })

  it.each([
    ['text that is not JSON', 'hello'],
    ['JSON null', 'null'],
    ['JSON without a project', '{}'],
    ['an unknown type', file({ type: 'XYZ' })],
    ['a missing name', file({ name: '' })],
    ['states that are not a list', file({ states: {} })],
    ['a state without a position', file({ states: [{ id: 'q0', label: 'q0' }] })],
    ['duplicate ids', file({ states: [state('q0'), state('q0')] })],
    ['a transition to a missing state', file({ transitions: [{ id: 'e0', from: 'q0', to: 'q9', symbol: 'a' }] })],
    ['a transition without a symbol', file({ transitions: [{ id: 'e0', from: 'q0', to: 'q1' }] })],
    ['broken test cases', file({}, [{ input: 5 }])],
  ])('rejects %s and leaves the store unchanged', (_, text) => {
    expect(() => importProject(text)).toThrow()
    expect(projects.value).toHaveLength(0)
    expect(testCases.value).toHaveLength(0)
  })

  it('accepts files without test cases', () => {
    expect(importProject(file({})).states).toHaveLength(2)
  })

  it('drops an unusable shape but keeps the transition', () => {
    const { transitions } = importProject(
      file({ transitions: [{ id: 'e0', from: 'q0', to: 'q1', symbol: 'a', curve: { distance: 'x' } }] }),
    )
    expect(transitions).toHaveLength(1)
    expect(transitions[0]!.curve).toBeUndefined()
  })

  it('builds a file name that is valid on every system', () => {
    expect(fileName('a/b: "c"?', 'json')).toBe('a-b- -c--.json')
    expect(fileName('Wörter mit ab', 'json')).toBe('Wörter mit ab.json')
  })
})
