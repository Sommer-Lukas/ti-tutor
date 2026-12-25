/**
 * history.ts — Undo / redo for the automaton on the canvas.
 *
 * Call `record()` right before a change. Consecutive changes that share a
 * `group` (e.g. typing one label) are undone in a single step.
 */

import { computed, ref } from 'vue'
import type { AutomatonProject } from './automaton'

type Graph = Pick<AutomatonProject, 'states' | 'transitions'>

const LIMIT = 100

const past = ref<string[]>([])
const future = ref<string[]>([])
let lastGroup: string | null = null

export const canUndo = computed(() => past.value.length > 0)
export const canRedo = computed(() => future.value.length > 0)

const snapshot = (graph: Graph): string =>
  JSON.stringify({ states: graph.states, transitions: graph.transitions })

/** Replaces an array's content in place, which also works for the exercise workspace. */
export const replaceAll = <T>(target: T[], items: T[]) => {
  target.splice(0, target.length, ...items)
}

const restore = (graph: Graph, data: string) => {
  const parsed = JSON.parse(data) as Graph
  replaceAll(graph.states, parsed.states)
  replaceAll(graph.transitions, parsed.transitions)
}

export const record = (graph: Graph, group: string | null = null) => {
  if (group !== null && group === lastGroup) return
  lastGroup = group
  past.value.push(snapshot(graph))
  if (past.value.length > LIMIT) past.value.shift()
  future.value = []
}

/** Ends the current group, so the next change is recorded separately. */
export const endGroup = () => {
  lastGroup = null
}

export const undo = (graph: Graph) => {
  const data = past.value.pop()
  if (data === undefined) return
  future.value.push(snapshot(graph))
  restore(graph, data)
  endGroup()
}

export const redo = (graph: Graph) => {
  const data = future.value.pop()
  if (data === undefined) return
  past.value.push(snapshot(graph))
  restore(graph, data)
  endGroup()
}

export const resetHistory = () => {
  past.value = []
  future.value = []
  endGroup()
}
