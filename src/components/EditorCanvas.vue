<!--
  EditorCanvas.vue — Graph editor for automata, rendered with Cytoscape.js.

  Interaction:
   - Double-click the canvas to add a state, double-click a state to toggle
     its final flag.
   - Drag from the rim of a state to another state (or back) to create a
     transition; right-click or the toolbar button followed by a click works too.
   - Drag a line to bend it, a loop to resize / rotate it, the start arrow to
     move it around its state.
   - Labels are edited in the field next to the selected element.
   - Multi-select via Shift+drag or Shift+click, moves as a group.
   - Locked with highlighted states while a simulation is running.
-->

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import cytoscape from 'cytoscape'
import type { Core, EdgeSingular, EventObject } from 'cytoscape'
import {
  CircleDot,
  Maximize,
  Minus,
  MoveRight,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Spline,
  Trash2,
  Undo2,
  WandSparkles,
} from 'lucide-vue-next'
import { currentProject, validationResult } from '@/lib/automatonStore'
import type { State, Transition } from '@/lib/automaton'
import type { Move } from '@/lib/run'
import {
  alongPath,
  angleBetween,
  bendCurve,
  defaultCurve,
  defaultLoop,
  dragLoop,
  loopSweep,
  NODE_RADIUS,
  normalizeAngle,
  pointAt,
  samplePath,
  snapAngle,
  START_ANGLE,
} from '@/lib/edgeGeometry'
import type { Point } from '@/lib/edgeGeometry'
import {
  canRedo,
  canUndo,
  endGroup,
  record,
  redo,
  replaceAll,
  resetHistory,
  undo,
} from '@/lib/history'
import { applyTMAction, canvasLabel, parsePDA, parseTM, toNotation } from '@/lib/transitionNotation'
import type { PDAFields } from '@/lib/transitionNotation'
import { isDark } from '@/lib/darkMode'
import { tidyUp } from '@/lib/layout'
import PDATransitionEditor from './PDATransitionEditor.vue'
import TMTransitionEditor from './TMTransitionEditor.vue'
import { tr } from '@/lib/i18n'

const props = defineProps<{
  /** State(s) highlighted during a simulation. */
  currentSimulationState?: string[] | null
  /** Whether those states decide the result, once it is known. */
  outcome?: 'accepted' | 'rejected' | null
  /** Transitions just taken or being taken. */
  moves?: Move[]
  /** How far the tokens have travelled along `moves` (0 to 1); null while resting. */
  progress?: number | null
  /** When true the canvas is locked (no editing, no dragging). */
  isSimulating?: boolean
  /** States an explanation refers to. */
  highlightedStates?: string[]
}>()

const isLocked = computed(() => props.isSimulating ?? false)
const type = computed(() => currentProject.value.type)

const START_PREFIX = '__start_'
const START_EDGE_PREFIX = '__start_edge_'
const START_ARROW_LENGTH = 48
/** Distance band around a state's border from which a transition can be pulled. */
const RIM_INNER = NODE_RADIUS - 5
const RIM_OUTER = NODE_RADIUS + 13
const GRID = 24

// ---------------------------------------------------------------------------
// Local state
// ---------------------------------------------------------------------------

const wrapper = ref<HTMLElement | null>(null)
const cyContainer = ref<HTMLElement | null>(null)
let cy: Core | null = null

const selectedNodeIds = ref<Set<string>>(new Set())
const selectedEdgeId = ref<string | null>(null)

/** Active while a transition is being created; `source` is null until picked. */
const connection = ref<{ source: string | null; target: string | null; cursor: Point | null } | null>(
  null,
)
/** Hides the floating bar while something is being dragged. */
const isDragging = ref(false)
const viewport = ref({ zoom: 1, x: 0, y: 0 })

const selectedState = computed<State | null>(() => {
  if (selectedNodeIds.value.size !== 1) return null
  const [id] = selectedNodeIds.value
  return currentProject.value.states.find((s) => s.id === id) ?? null
})
const selectedStates = computed(() =>
  currentProject.value.states.filter((s) => selectedNodeIds.value.has(s.id)),
)
const selectedTransition = computed<Transition | null>(
  () => currentProject.value.transitions.find((t) => t.id === selectedEdgeId.value) ?? null,
)
const hasCustomShape = computed(
  () => !!(selectedTransition.value?.curve || selectedTransition.value?.loop),
)

const findState = (id: string) => currentProject.value.states.find((s) => s.id === id)
const touch = () => {
  currentProject.value.updatedAt = new Date()
}
/** Records an undo step, applies the change and redraws. */
const change = (mutate: () => void, group: string | null = null) => {
  record(currentProject.value, group)
  mutate()
  touch()
  syncToCytoscape()
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

const clearSelection = () => {
  selectedNodeIds.value = new Set()
  selectedEdgeId.value = null
  connection.value = null
  endGroup()
  refresh()
}

const selectNodes = (ids: string[]) => {
  selectedNodeIds.value = new Set(ids)
  selectedEdgeId.value = null
  endGroup()
  refresh()
}

const selectEdge = (id: string) => {
  selectedNodeIds.value = new Set()
  selectedEdgeId.value = id
  endGroup()
  refresh()
  focusLabelField()
}

const toggleNode = (id: string) => {
  const ids = new Set(selectedNodeIds.value)
  if (!ids.delete(id)) ids.add(id)
  selectNodes([...ids])
}

// ---------------------------------------------------------------------------
// Editing actions
// ---------------------------------------------------------------------------

const nextNumber = (ids: string[], pattern: RegExp): number =>
  Math.max(-1, ...ids.map((id) => parseInt(id.match(pattern)?.[1] ?? '-1', 10))) + 1

const addState = (position: Point) => {
  const { states } = currentProject.value
  const id = `q${nextNumber(
    states.map((s) => s.id),
    /^q(\d+)$/,
  )}`
  change(() =>
    states.push({ id, label: id, isStart: states.length === 0, isFinal: false, position }),
  )
  selectNodes([id])
}

/** Toolbar variant: places the state on a free spot near the visible centre. */
const addStateInView = () => {
  if (!cy || isLocked.value) return
  const { x1, y1, w, h } = cy.extent()
  const center = { x: x1 + w / 2, y: y1 + h / 2 }
  const isFree = (p: Point) =>
    currentProject.value.states.every(
      (s) => Math.hypot(s.position.x - p.x, s.position.y - p.y) > NODE_RADIUS * 3,
    )
  let position = center
  for (let i = 0; !isFree(position) && i < 200; i++) {
    position = pointAt(center, i * 40, 40 + i * 8)
  }
  addState({ x: Math.round(position.x), y: Math.round(position.y) })
}

const addTransition = (from: string, to: string) => {
  const { transitions } = currentProject.value
  const id = `e${nextNumber(
    transitions.map((t) => t.id),
    /^e(\d+)$/,
  )}`
  change(() =>
    transitions.push({
      id,
      from,
      to,
      symbol: '',
      pdaInput: '',
      pdaStackTop: '',
      pdaStackPush: '',
    }),
  )
  connection.value = null
  selectEdge(id)
}

const toggleFinal = () => {
  if (isLocked.value || !selectedStates.value.length) return
  change(() => selectedStates.value.forEach((s) => (s.isFinal = !s.isFinal)))
}

const toggleStart = () => {
  if (isLocked.value || !selectedStates.value.length) return
  change(() => selectedStates.value.forEach((s) => (s.isStart = !s.isStart)))
}

const deleteSelected = () => {
  if (isLocked.value || (!selectedNodeIds.value.size && !selectedEdgeId.value)) return
  const nodes = selectedNodeIds.value
  const edge = selectedEdgeId.value
  const { states, transitions } = currentProject.value
  // Edited in place: in exercise mode the project object is only a view.
  change(() => {
    replaceAll(
      transitions,
      transitions.filter((t) => t.id !== edge && !nodes.has(t.from) && !nodes.has(t.to)),
    )
    replaceAll(
      states,
      states.filter((s) => !nodes.has(s.id)),
    )
  })
  clearSelection()
}

const resetShape = () => {
  const transition = selectedTransition.value
  if (!transition) return
  change(() => {
    delete transition.curve
    delete transition.loop
  })
}

const arrangeStates = () => {
  const { type, states, transitions } = currentProject.value
  if (isLocked.value || states.length < 2) return
  change(() => tidyUp(type, states, transitions))
  clearSelection()
  fitView()
}

const runHistory = (action: typeof undo) => {
  if (isLocked.value) return
  action(currentProject.value)
  touch()
  selectedNodeIds.value = new Set([...selectedNodeIds.value].filter(findState))
  if (!selectedTransition.value) selectedEdgeId.value = null
  connection.value = null
  syncToCytoscape()
  loadDraft()
}

// ---------------------------------------------------------------------------
// Label field (floating bar)
// ---------------------------------------------------------------------------

const labelField = ref<HTMLInputElement | null>(null)
const nameField = ref<HTMLInputElement | null>(null)
/** Text in the transition field; may be incomplete while typing (TM). */
const draft = ref('')
const labelNote = ref('')

const labelPlaceholder = computed(() => ({ DFA: 'a', NFA: 'a', PDA: 'a,$/aa', TM: 'a/R' })[type.value])
const labelFormat = computed(() => {
  if (type.value === 'PDA') return tr('Eingabe,Kellerspitze/Push', 'input,stack top/push')
  if (type.value === 'TM') return tr('Lesen/Schreiben, L oder R', 'read/write, L or R')
  return ''
})

const loadDraft = () => {
  labelNote.value = ''
  draft.value = selectedTransition.value ? toNotation(selectedTransition.value, type.value) : ''
}
watch(selectedEdgeId, loadDraft)

const focusLabelField = async () => {
  await nextTick()
  labelField.value?.focus({ preventScroll: true })
  labelField.value?.select()
}

const onLabelInput = async (event: Event) => {
  const field = event.target as HTMLInputElement
  const transition = selectedTransition.value
  if (!transition || (event as InputEvent).isComposing) return

  const text = field.value.replace(/\s/g, '')
  const group = `label:${transition.id}`
  labelNote.value = ''

  if (type.value === 'PDA') {
    draft.value = text
    change(() => Object.assign(transition, parsePDA(text)), group)
  } else if (type.value === 'TM') {
    const parsed = parseTM(text)
    draft.value = parsed ? `${parsed.read}/${parsed.action}` : text
    if (parsed) change(() => applyTMAction(transition, parsed.read, parsed.action), group)
    else if (!text) change(() => clearTM(transition), group)
    if (parsed) await selectField(field)
  } else {
    const symbol = text.slice(-1)
    if (symbol === 'ε' && type.value === 'NFA') {
      labelNote.value = tr('Im NEA sind keine ε-Übergänge erlaubt.', 'NFAs cannot have ε-transitions here.')
    } else {
      draft.value = symbol
      change(() => (transition.symbol = symbol), group)
    }
    await selectField(field)
  }
  field.value = draft.value
}

const clearTM = (transition: Transition) => {
  transition.symbol = ''
  transition.tmWrite = undefined
  transition.tmMove = undefined
}

/** Keeps the finished label selected so that typing again replaces it. */
const selectField = async (field: HTMLInputElement) => {
  await nextTick()
  field.value = draft.value
  field.select()
}

const insertEpsilon = () => {
  const field = labelField.value
  const transition = selectedTransition.value
  if (!field || !transition) return
  field.setRangeText('ε', field.selectionStart ?? 0, field.selectionEnd ?? 0, 'end')
  field.dispatchEvent(new Event('input'))
  field.focus()
}

const onRename = (event: Event) => {
  const state = selectedState.value
  if (!state) return
  const { value } = event.target as HTMLInputElement
  change(() => (state.label = value), `name:${state.id}`)
}

/** A state always keeps a visible name. */
const finishRename = () => {
  const state = selectedState.value
  if (state && !state.label.trim()) change(() => (state.label = state.id), `name:${state.id}`)
  endGroup()
}

const onFieldKeydown = (e: KeyboardEvent) => {
  e.stopPropagation()
  const key = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
    e.preventDefault()
    runHistory(key === 'y' || e.shiftKey ? redo : undo)
  } else if (e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault()
    ;(e.target as HTMLElement).blur()
    clearSelection()
  } else if (e.key === 'Delete' && selectedEdgeId.value) {
    e.preventDefault()
    deleteSelected()
  }
}

// ---------------------------------------------------------------------------
// Dialog editors (PDA / TM)
// ---------------------------------------------------------------------------

const editingTransition = ref<Transition | null>(null)
const hasDialogEditor = computed(() => type.value === 'PDA' || type.value === 'TM')

const openEditor = (id: string) => {
  if (!hasDialogEditor.value) return
  editingTransition.value = currentProject.value.transitions.find((t) => t.id === id) ?? null
}

const closeEditor = () => {
  editingTransition.value = null
}

const savePDATransition = (data: PDAFields) => {
  const transition = editingTransition.value
  if (transition) change(() => Object.assign(transition, data))
  loadDraft()
}

const saveTMTransition = (data: { tmRead: string; action: string }) => {
  const transition = editingTransition.value
  if (transition) change(() => applyTMAction(transition, data.tmRead, data.action))
  loadDraft()
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

/** Colours come from the CSS tokens so canvas and interface always match. */
const token = (name: string): string => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  return `hsl(${value.split(/\s+/).join(', ')})`
}

const buildStyle = () => {
  const font = getComputedStyle(document.body).fontFamily
  const ink = token('foreground')
  const accent = token('primary')
  return [
    {
      selector: 'node',
      style: {
        width: NODE_RADIUS * 2,
        height: NODE_RADIUS * 2,
        'background-color': token('card'),
        'border-width': 1.75,
        'border-color': ink,
        label: 'data(label)',
        color: ink,
        'font-family': font,
        'font-size': 15,
        'font-weight': 500,
        'text-valign': 'center',
        'text-halign': 'center',
        'text-wrap': 'ellipsis',
        'text-max-width': '46px',
        'overlay-opacity': 0,
        'underlay-color': accent,
        'underlay-shape': 'ellipse',
        'underlay-padding': RIM_OUTER - NODE_RADIUS,
        'underlay-opacity': 0,
      },
    },
    { selector: 'node.final', style: { 'border-width': 6, 'border-style': 'double' } },
    {
      selector: 'node[?isStartMarker]',
      style: {
        width: 1,
        height: 1,
        label: '',
        'border-width': 0,
        'background-opacity': 0,
        events: 'no',
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.75,
        'line-color': ink,
        'target-arrow-color': ink,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 1.1,
        'curve-style': 'unbundled-bezier',
        'edge-distances': 'node-position',
        label: 'data(label)',
        color: ink,
        'font-family': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        'font-size': 15,
        'text-background-color': token('background'),
        'text-background-opacity': 1,
        'text-background-padding': '4px',
        'text-background-shape': 'roundrectangle',
        'text-events': 'yes',
        'overlay-opacity': 0,
      },
    },
    { selector: 'edge[?isStartEdge]', style: { 'curve-style': 'straight', label: '' } },
    { selector: 'node.warning', style: { 'border-color': token('warning') } },
    { selector: 'node.error', style: { 'border-color': token('destructive') } },
    {
      selector: 'edge.error',
      style: {
        'line-color': token('destructive'),
        'target-arrow-color': token('destructive'),
        color: token('destructive'),
      },
    },
    { selector: 'node.hover', style: { 'underlay-opacity': 0.14 } },
    { selector: 'edge.hover', style: { width: 3 } },
    {
      selector: 'node.selected',
      style: { 'border-color': accent, 'background-color': token('accent') },
    },
    {
      selector: 'edge.selected',
      style: {
        width: 2.5,
        'line-color': accent,
        'target-arrow-color': accent,
        color: accent,
        'z-index': 10,
      },
    },
    // Solid muted colours: with transparency lines would show through labels.
    {
      selector: 'node.dimmed',
      style: { 'border-color': token('input'), color: token('muted-foreground') },
    },
    {
      selector: 'edge.dimmed',
      style: {
        'line-color': token('input'),
        'target-arrow-color': token('input'),
        color: token('muted-foreground'),
      },
    },
    { selector: 'node.active', style: { 'border-color': accent, 'underlay-opacity': 0.2 } },
    ...(['success', 'destructive'] as const).map((name) => ({
      selector: `node.${name === 'success' ? 'accepted' : 'rejected'}`,
      style: { 'border-color': token(name), 'underlay-color': token(name) },
    })),
    {
      selector: 'edge.taken',
      style: { width: 2.5, 'line-color': accent, 'target-arrow-color': accent, color: accent, 'z-index': 10 },
    },
    { selector: 'node.referenced', style: { 'border-color': accent, 'underlay-opacity': 0.24 } },
  ] as unknown as cytoscape.StylesheetJson
}

/** States with the positions currently on screen (they lead the model mid-drag). */
const liveStates = (): State[] =>
  currentProject.value.states.map((s) => {
    const node = cy?.$id(s.id)
    return node?.length ? { ...s, position: { ...node.position() } } : s
  })

const isLoop = (t: Transition) => t.from === t.to

const applyShapes = () => {
  if (!cy) return
  const states = liveStates()
  const { transitions } = currentProject.value

  for (const [index, t] of transitions.entries()) {
    const edge = cy.$id(t.id)
    if (!edge.length) continue
    if (isLoop(t)) {
      const { angle, size } = t.loop ?? defaultLoop(t, states, transitions)
      const sweep = loopSweep(size)
      // Cytoscape puts the loop's control points at 1.4 × distance; the far
      // end of the loop is the midpoint between them.
      const reach = size / (1.4 * Math.cos((sweep / 2) * (Math.PI / 180)))
      edge.style({
        // Loops with an identical direction get enlarged by Cytoscape; the
        // invisible offset keeps every loop at exactly its own size.
        'loop-direction': `${normalizeAngle(angle + 90) + index * 0.001}deg`,
        'loop-sweep': `${sweep}deg`,
        'control-point-step-size': reach,
      })
    } else {
      const curve = t.curve ?? defaultCurve(t, states, transitions)
      edge.style({
        'control-point-distances': curve.distance,
        'control-point-weights': curve.weight,
      })
    }
  }

  for (const s of states) {
    if (!s.isStart) continue
    cy.$id(START_PREFIX + s.id).position(
      pointAt(s.position, s.startAngle ?? START_ANGLE, NODE_RADIUS + START_ARROW_LENGTH),
    )
  }
}

const applyClasses = () => {
  if (!cy) return
  const { errors, warnings } = validationResult.value
  const errorIds = new Set(errors.flatMap((e) => e.affectedElements))
  const warningIds = new Set(warnings.flatMap((w) => w.affectedElements))
  const active = new Set(props.currentSimulationState ?? [])
  const taken = new Set((props.moves ?? []).map((m) => m.transitionId))

  for (const s of currentProject.value.states) {
    const isActive = isLocked.value && active.has(s.id)
    cy.$id(s.id)
      .toggleClass('final', s.isFinal)
      .toggleClass('error', errorIds.has(s.id))
      .toggleClass('warning', !errorIds.has(s.id) && warningIds.has(s.id))
      .toggleClass(
        'selected',
        selectedNodeIds.value.has(s.id) ||
          connection.value?.source === s.id ||
          connection.value?.target === s.id,
      )
      .toggleClass('active', isActive)
      .toggleClass('accepted', isActive && props.outcome === 'accepted')
      .toggleClass('rejected', isActive && props.outcome === 'rejected')
      .toggleClass('referenced', !isLocked.value && !!props.highlightedStates?.includes(s.id))
      .toggleClass('dimmed', isLocked.value && !isActive)
    cy.$id(START_EDGE_PREFIX + s.id).toggleClass('dimmed', isLocked.value)
  }
  for (const t of currentProject.value.transitions) {
    cy.$id(t.id)
      .toggleClass('error', errorIds.has(t.id))
      .toggleClass('selected', selectedEdgeId.value === t.id)
      .toggleClass('taken', isLocked.value && taken.has(t.id))
      .toggleClass('dimmed', isLocked.value && !taken.has(t.id))
  }
}

/** Tokens carrying the symbol being read along the transitions. */
const tokenPaths = computed(() => {
  if (!cy || props.progress == null) return []
  return (props.moves ?? []).flatMap((move) => {
    const edge = cy!.$id(move.transitionId) as EdgeSingular
    if (!edge.length) return []
    const path = samplePath(edge.sourceEndpoint(), edge.controlPoints() ?? [], edge.targetEndpoint())
    return [{ move, path }]
  })
})
const tokens = computed(() =>
  tokenPaths.value.map(({ move, path }) => ({
    id: move.transitionId,
    symbol: move.symbol,
    ...alongPath(path, props.progress ?? 0),
  })),
)

const refresh = () => {
  applyClasses()
  void placeBar()
}

/** Pushes the project model into Cytoscape, adding, updating and removing elements. */
const syncToCytoscape = () => {
  if (!cy) return
  const { states, transitions } = currentProject.value

  cy.batch(() => {
    const wanted = new Set([
      ...states.map((s) => s.id),
      ...states
        .filter((s) => s.isStart)
        .flatMap((s) => [START_PREFIX + s.id, START_EDGE_PREFIX + s.id]),
      ...transitions.map((t) => t.id),
    ])
    cy!.elements().forEach((el) => {
      if (!wanted.has(el.id())) el.remove()
    })

    for (const s of states) {
      const node = cy!.$id(s.id)
      if (node.length) {
        node.data('label', s.label)
        node.position({ ...s.position })
      } else {
        cy!.add({ data: { id: s.id, label: s.label }, position: { ...s.position } })
      }
      if (s.isStart && !cy!.$id(START_PREFIX + s.id).length) {
        cy!.add([
          { data: { id: START_PREFIX + s.id, isStartMarker: true }, grabbable: false },
          {
            data: {
              id: START_EDGE_PREFIX + s.id,
              source: START_PREFIX + s.id,
              target: s.id,
              isStartEdge: true,
            },
          },
        ])
      }
    }

    for (const t of transitions) {
      const edge = cy!.$id(t.id)
      const label = canvasLabel(t, type.value)
      if (edge.length) edge.data('label', label)
      else cy!.add({ data: { id: t.id, source: t.from, target: t.to, label } })
    }
  })

  applyShapes()
  if (isLocked.value) lockNodes(true)
  refresh()
}

const lockNodes = (locked: boolean) => {
  cy?.nodes('[!isStartMarker]').forEach((node) => {
    if (locked) node.ungrabify()
    else node.grabify()
  })
  cy?.boxSelectionEnabled(!locked)
}

// ---------------------------------------------------------------------------
// Viewport and floating bar
// ---------------------------------------------------------------------------

const bar = ref<HTMLElement | null>(null)
const barPosition = ref({ x: 0, y: 0 })
const hasSelection = computed(() => selectedStates.value.length > 0 || !!selectedTransition.value)
const showBar = computed(() => hasSelection.value && !isLocked.value && !isDragging.value)

/** Places the bar next to the selection and keeps it inside the canvas. */
const placeBar = async () => {
  if (!cy || !hasSelection.value) return
  await nextTick()
  if (!cy || !wrapper.value || !bar.value) return

  let box: { x: number; top: number; bottom: number }
  let preferAbove = false
  if (selectedEdgeId.value) {
    const edge = cy.$id(selectedEdgeId.value)
    if (!edge.length) return
    const mid = (edge as unknown as EdgeSingular).renderedMidpoint()
    const half = 14 * cy.zoom()
    // Sit on the outer side of a curve, where there is usually nothing else.
    const chordY =
      (edge.source().renderedPosition().y + edge.target().renderedPosition().y) / 2
    preferAbove = mid.y < chordY - 4
    box = { x: mid.x, top: mid.y - half, bottom: mid.y + half }
  } else {
    const nodes = cy.nodes().filter((n) => selectedNodeIds.value.has(n.id()))
    if (!nodes.length) return
    const bounds = nodes.renderedBoundingBox({ includeLabels: false, includeUnderlays: false })
    box = { x: (bounds.x1 + bounds.x2) / 2, top: bounds.y1, bottom: bounds.y2 }
  }

  const { clientWidth, clientHeight } = wrapper.value
  const { offsetWidth, offsetHeight } = bar.value
  const margin = 12
  const below = box.bottom + margin
  const above = box.top - margin - offsetHeight
  const fitsBelow = below + offsetHeight + margin <= clientHeight
  const y = (preferAbove && above >= margin) || !fitsBelow ? above : below
  barPosition.value = {
    x: Math.min(Math.max(box.x - offsetWidth / 2, margin), clientWidth - offsetWidth - margin),
    y: Math.min(Math.max(y, margin), clientHeight - offsetHeight - margin),
  }
}
watch(showBar, () => void placeBar())
watch(labelNote, () => void placeBar())

const onViewport = () => {
  if (!cy) return
  viewport.value = { zoom: cy.zoom(), ...cy.pan() }
  void placeBar()
}

const zoomBy = (factor: number) => {
  if (!cy) return
  cy.zoom({
    level: cy.zoom() * factor,
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  })
}

/** Shows the whole automaton without magnifying small ones. */
const fitView = () => {
  if (!cy || !cy.elements().length || !cy.width()) return
  cy.fit(undefined, Math.min(90, cy.width() * 0.08))
  if (cy.zoom() > 1) {
    cy.zoom(1)
    cy.center()
  }
}

const gridStyle = computed(() => {
  const { zoom, x, y } = viewport.value
  const size = GRID * zoom * (zoom < 0.6 ? 2 : 1)
  return { backgroundSize: `${size}px ${size}px`, backgroundPosition: `${x}px ${y}px` }
})

// ---------------------------------------------------------------------------
// Creating transitions
// ---------------------------------------------------------------------------

const toModel = (client: { clientX: number; clientY: number }): Point => {
  const rect = cyContainer.value!.getBoundingClientRect()
  const { zoom, x, y } = viewport.value
  return { x: (client.clientX - rect.left - x) / zoom, y: (client.clientY - rect.top - y) / zoom }
}

const nearestState = (p: Point): { id: string; distance: number; center: Point } | null => {
  let best: { id: string; distance: number; center: Point } | null = null
  for (const s of currentProject.value.states) {
    const d = Math.hypot(s.position.x - p.x, s.position.y - p.y)
    if (!best || d < best.distance) best = { id: s.id, distance: d, center: s.position }
  }
  return best
}

const stateNear = (p: Point): string | null => {
  const near = nearestState(p)
  return near && near.distance <= RIM_OUTER ? near.id : null
}

const rimAt = (p: Point): string | null => {
  const near = nearestState(p)
  return near && near.distance >= RIM_INNER && near.distance <= RIM_OUTER ? near.id : null
}

const startConnecting = (source: string | null) => {
  if (isLocked.value) return
  selectedNodeIds.value = new Set()
  selectedEdgeId.value = null
  connection.value = { source, target: null, cursor: null }
  refresh()
}

const toggleConnecting = () => {
  if (connection.value) clearSelection()
  else startConnecting(selectedState.value?.id ?? null)
}

const moveConnection = (p: Point) => {
  if (!connection.value) return
  const target = stateNear(p)
  const changed = connection.value.target !== target
  connection.value = { ...connection.value, cursor: p, target }
  if (changed) applyClasses()
}

/** Click on a state: finishes a pending transition or changes the selection. */
const onStateTap = (id: string, additive: boolean) => {
  if (connection.value) {
    if (connection.value.source) addTransition(connection.value.source, id)
    else startConnecting(id)
    return
  }
  if (additive) toggleNode(id)
  else selectNodes([id])
}

const toggleFinalOf = (id: string) => {
  const state = findState(id)
  if (state) change(() => (state.isFinal = !state.isFinal))
}

/** Preview line shown while a transition is being created. */
const previewPath = computed(() => {
  const c = connection.value
  const source = c?.source ? findState(c.source) : null
  if (!c || !source || !c.cursor) return ''
  const from = source.position

  if (c.target === source.id) {
    const end = pointAt(from, -90, 100)
    const a = pointAt(from, -126, NODE_RADIUS)
    const b = pointAt(from, -54, NODE_RADIUS)
    return `M${a.x},${a.y} C${end.x - 52},${end.y - 4} ${end.x + 52},${end.y - 4} ${b.x},${b.y}`
  }
  const target = c.target ? findState(c.target)!.position : null
  const to = target ? pointAt(target, angleBetween(target, from), NODE_RADIUS) : c.cursor
  if (Math.hypot(to.x - from.x, to.y - from.y) < NODE_RADIUS) return ''
  const start = pointAt(from, angleBetween(from, to), NODE_RADIUS)
  return `M${start.x},${start.y} L${to.x},${to.y}`
})

let rimPress: { id: string; origin: Point; reach: number; moved: boolean; shift: boolean } | null =
  null
let lastRimTap = { id: '', time: 0 }

const pointOf = (e: MouseEvent | TouchEvent) =>
  'touches' in e ? (e.touches[0] ?? e.changedTouches[0]!) : e

/**
 * Runs before Cytoscape sees the event. Presses on a state's rim start a
 * transition; everything else is left to Cytoscape.
 */
const onPress = (e: MouseEvent | TouchEvent) => {
  if (isLocked.value || !cy) return
  if ('button' in e && e.button !== 0) return
  if ('touches' in e && e.touches.length !== 1) return

  const p = toModel(pointOf(e))
  const id = rimAt(p)
  if (!id) return

  e.preventDefault()
  e.stopPropagation()
  ;(document.activeElement as HTMLElement | null)?.blur()
  rimPress = { id, origin: p, reach: 0, moved: false, shift: e.shiftKey }
  window.addEventListener('mousemove', onRimMove)
  window.addEventListener('mouseup', onRimRelease)
  window.addEventListener('touchmove', onRimMove, { passive: false })
  window.addEventListener('touchend', onRimRelease)
  window.addEventListener('touchcancel', stopRimPress)
}

const onRimMove = (e: MouseEvent | TouchEvent) => {
  if (!rimPress) return
  if ('touches' in e) e.preventDefault()
  const p = toModel(pointOf(e))
  if (!rimPress.moved) {
    if (connection.value || Math.hypot(p.x - rimPress.origin.x, p.y - rimPress.origin.y) < 6) return
    rimPress.moved = true
    startConnecting(rimPress.id)
  }
  const center = findState(rimPress.id)!.position
  rimPress.reach = Math.max(rimPress.reach, Math.hypot(p.x - center.x, p.y - center.y))
  moveConnection(p)
}

const stopRimPress = () => {
  rimPress = null
  window.removeEventListener('mousemove', onRimMove)
  window.removeEventListener('mouseup', onRimRelease)
  window.removeEventListener('touchmove', onRimMove)
  window.removeEventListener('touchend', onRimRelease)
  window.removeEventListener('touchcancel', stopRimPress)
}

const onRimRelease = (e: MouseEvent | TouchEvent) => {
  const press = rimPress
  stopRimPress()
  if (!press) return

  if (!press.moved) {
    const now = Date.now()
    const isDouble = lastRimTap.id === press.id && now - lastRimTap.time < 300
    lastRimTap = { id: press.id, time: isDouble ? 0 : now }
    if (isDouble && !connection.value && !selectedEdgeId.value) toggleFinalOf(press.id)
    else onStateTap(press.id, press.shift)
    return
  }

  const target = stateNear(toModel(pointOf(e)))
  // Back onto the same state is a loop, but only after a deliberate move out.
  if (target && (target !== press.id || press.reach > RIM_OUTER + 10)) addTransition(press.id, target)
  else clearSelection()
}

// -- Hover feedback --------------------------------------------------------

const cursor = ref('')
let hovered: string | null = null

const setHover = (id: string | null) => {
  if (hovered === id) return
  if (hovered) cy?.$id(hovered).removeClass('hover')
  if (id) cy?.$id(id).addClass('hover')
  hovered = id
}

const onPointerMove = (e: MouseEvent) => {
  if (!cy || isLocked.value || rimPress || shapeDrag || isDragging.value) return
  const p = toModel(e)
  if (connection.value) {
    moveConnection(p)
    cursor.value = 'crosshair'
    return
  }
  if (e.buttons) return
  const near = stateNear(p)
  if (near) {
    setHover(near)
    cursor.value = rimAt(p) ? 'crosshair' : 'move'
  } else if (hovered && findState(hovered)) {
    setHover(null)
    cursor.value = ''
  }
}

// ---------------------------------------------------------------------------
// Shaping lines
// ---------------------------------------------------------------------------

let shapeDrag: { grab: Point; apply: (cursor: Point) => void; id: string; moved: boolean } | null =
  null

const startShapeDrag = (event: EventObject) => {
  if (isLocked.value || connection.value || !cy) return
  const button = (event.originalEvent as MouseEvent | undefined)?.button
  if (button) return
  const id: string = event.target.id()
  const grab = { ...event.position }
  const states = currentProject.value.states
  const { transitions } = currentProject.value

  if (id.startsWith(START_EDGE_PREFIX)) {
    const state = findState(id.slice(START_EDGE_PREFIX.length))
    if (!state) return
    const offset = (state.startAngle ?? START_ANGLE) - angleBetween(state.position, grab)
    shapeDrag = {
      id,
      grab,
      moved: false,
      apply: (p) => {
        state.startAngle = snapAngle(normalizeAngle(angleBetween(state.position, p) + offset))
      },
    }
  } else {
    const transition = transitions.find((t) => t.id === id)
    const source = transition && findState(transition.from)?.position
    const target = transition && findState(transition.to)?.position
    if (!transition || !source || !target) return
    if (isLoop(transition)) {
      const start = { ...(transition.loop ?? defaultLoop(transition, states, transitions)) }
      shapeDrag = {
        id,
        grab,
        moved: false,
        apply: (p) => (transition.loop = dragLoop(source, start, grab, p)),
      }
    } else {
      const start = { ...(transition.curve ?? defaultCurve(transition, states, transitions)) }
      shapeDrag = {
        id,
        grab,
        moved: false,
        apply: (p) => (transition.curve = bendCurve(source, target, start, grab, p)),
      }
    }
  }
  cy.userPanningEnabled(false)
  cy.boxSelectionEnabled(false)
}

const moveShapeDrag = (event: EventObject) => {
  if (!shapeDrag || !cy) return
  const { grab } = shapeDrag
  const p = event.position
  if (!shapeDrag.moved) {
    if (Math.hypot(p.x - grab.x, p.y - grab.y) * cy.zoom() < 4) return
    shapeDrag.moved = true
    isDragging.value = true
    cursor.value = 'grabbing'
    record(currentProject.value)
  }
  shapeDrag.apply({ ...p })
  applyShapes()
}

const endShapeDrag = () => {
  if (!shapeDrag || !cy) return
  const { moved, id } = shapeDrag
  shapeDrag = null
  cy.userPanningEnabled(true)
  cy.boxSelectionEnabled(!isLocked.value)
  if (!moved) return
  isDragging.value = false
  cursor.value = ''
  touch()
  if (id.startsWith(START_EDGE_PREFIX)) clearSelection()
  else selectEdge(id)
}

// ---------------------------------------------------------------------------
// Cytoscape events
// ---------------------------------------------------------------------------

const registerEvents = (core: Core) => {
  const isMarker = (event: EventObject) => event.target.id().startsWith(START_PREFIX)

  // -- Moving states, alone or as a group ---------------------------------
  let origins: Map<string, Point> | null = null
  let recorded = false

  core.on('grab', 'node', (event) => {
    const id: string = event.target.id()
    const ids = selectedNodeIds.value.has(id) ? [...selectedNodeIds.value] : [id]
    origins = new Map(ids.map((i) => [i, { ...core.$id(i).position() }]))
    recorded = false
  })

  core.on('drag', 'node', (event) => {
    const start = origins?.get(event.target.id())
    if (!origins || !start) return
    if (!recorded) {
      record(currentProject.value)
      recorded = true
      isDragging.value = true
      setHover(null)
    }
    const now = event.target.position()
    const dx = now.x - start.x
    const dy = now.y - start.y
    for (const [id, origin] of origins) {
      if (id !== event.target.id()) core.$id(id).position({ x: origin.x + dx, y: origin.y + dy })
    }
    applyShapes()
  })

  core.on('dragfree', 'node', () => {
    if (!origins || !recorded) return
    for (const id of origins.keys()) {
      const state = findState(id)
      if (state) state.position = { ...core.$id(id).position() }
    }
    origins = null
    isDragging.value = false
    touch()
    syncToCytoscape()
  })

  // -- Shaping lines ------------------------------------------------------
  core.on('tapstart', 'edge', startShapeDrag)
  core.on('tapdrag', moveShapeDrag)
  core.on('tapend', endShapeDrag)

  core.on('mouseover', 'edge', (event) => {
    if (isLocked.value || connection.value || shapeDrag || rimPress || isDragging.value) return
    setHover(event.target.id())
    cursor.value = 'grab'
  })
  core.on('mouseout', 'edge', () => {
    if (shapeDrag) return
    setHover(null)
    cursor.value = ''
  })

  // -- Selecting ----------------------------------------------------------
  core.on('tap', 'node', (event) => {
    if (isLocked.value || isMarker(event)) return
    onStateTap(event.target.id(), !!(event.originalEvent as MouseEvent | undefined)?.shiftKey)
  })

  core.on('tap', 'edge', (event) => {
    if (isLocked.value || isMarker(event)) return
    connection.value = null
    selectEdge(event.target.id())
  })

  core.on('tap', (event) => {
    if (!isLocked.value && event.target === core) clearSelection()
  })

  core.on('box', 'node', (event) => {
    if (isLocked.value || isMarker(event)) return
    selectNodes([...selectedNodeIds.value, event.target.id()])
  })

  core.on('cxttap', 'node', (event) => {
    if (isLocked.value || isMarker(event)) return
    startConnecting(event.target.id())
  })

  // -- Double-click -------------------------------------------------------
  core.on('dbltap', (event) => {
    if (isLocked.value || event.target !== core) return
    addState({ ...event.position })
  })
  core.on('dbltap', 'node', (event) => {
    if (isLocked.value || isMarker(event)) return
    toggleFinalOf(event.target.id())
  })
  core.on('dbltap', 'edge', (event) => {
    if (isLocked.value || isMarker(event)) return
    openEditor(event.target.id())
  })

  core.on('viewport', onViewport)
  core.on('resize', () => void placeBar())
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const handleKeyDown = async (e: KeyboardEvent) => {
  if (!cy || isLocked.value || document.querySelector('dialog[open]')) return
  const active = document.activeElement as HTMLElement | null
  if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return

  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' || key === 'y') {
      e.preventDefault()
      runHistory(key === 'y' || e.shiftKey ? redo : undo)
    } else if (key === 'a') {
      e.preventDefault()
      selectNodes(currentProject.value.states.map((s) => s.id))
    }
    return
  }

  if (e.key === 'Escape') {
    clearSelection()
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    deleteSelected()
  } else if (e.key.length === 1 && !e.altKey && e.key !== ' ') {
    // Typing with an element selected edits its label.
    const state = selectedState.value
    if (state) {
      e.preventDefault()
      change(() => (state.label += e.key), `name:${state.id}`)
      await nextTick()
      nameField.value?.focus({ preventScroll: true })
      nameField.value?.setSelectionRange(state.label.length, state.label.length)
    } else if (selectedTransition.value) {
      // Focus moves before the key is processed, so the field receives it.
      labelField.value?.focus({ preventScroll: true })
      labelField.value?.select()
    }
  }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

onMounted(() => {
  cy = cytoscape({
    container: cyContainer.value,
    style: buildStyle(),
    layout: { name: 'preset' },
    minZoom: 0.25,
    maxZoom: 3,
    boxSelectionEnabled: true,
    autounselectify: true,
  })
  registerEvents(cy)
  resetHistory()
  syncToCytoscape()
  fitView()
  onViewport()

  // Capture phase on the parent: runs before Cytoscape's own listeners.
  wrapper.value?.addEventListener('mousedown', onCanvasPress, true)
  wrapper.value?.addEventListener('touchstart', onCanvasPress, { capture: true, passive: false })
  window.addEventListener('keydown', handleKeyDown)
})

/**
 * Cytoscape caches where the canvas sits on the page. The cache goes stale when
 * a bar above appears or disappears, and clicks would land beside their target.
 */
let lastOrigin = ''
const syncOrigin = () => {
  if (!cy || !cyContainer.value) return
  const { left, top } = cyContainer.value.getBoundingClientRect()
  const origin = `${left},${top}`
  if (origin !== lastOrigin) cy.resize()
  lastOrigin = origin
}

const onCanvasPress = (e: MouseEvent | TouchEvent) => {
  syncOrigin()
  if (cyContainer.value?.contains(e.target as Node)) onPress(e)
}

onUnmounted(() => {
  stopRimPress()
  window.removeEventListener('keydown', handleKeyDown)
  cy?.destroy()
  cy = null
})

watch(
  () => currentProject.value.id,
  () => {
    closeEditor()
    stopRimPress()
    selectedNodeIds.value = new Set()
    selectedEdgeId.value = null
    connection.value = null
    resetHistory()
    cy?.elements().remove()
    syncToCytoscape()
    fitView()
  },
)

watch(type, syncToCytoscape)
watch(isDark, async () => {
  await nextTick()
  cy?.style(buildStyle())
  applyShapes()
})
watch(() => [props.currentSimulationState, props.outcome, props.moves, props.highlightedStates], applyClasses)
watch(isLocked, (locked) => {
  closeEditor()
  setHover(null)
  cursor.value = ''
  lockNodes(locked)
  clearSelection()
})
</script>

<template>
  <div
    ref="wrapper"
    class="canvas relative h-full w-full overflow-hidden"
    :style="{ ...gridStyle, cursor }"
    @mousemove="onPointerMove"
    @contextmenu.prevent
  >
    <div ref="cyContainer" class="absolute inset-0"></div>

    <!-- Preview of the transition being created -->
    <svg
      v-if="previewPath"
      class="pointer-events-none absolute inset-0 h-full w-full text-primary"
      aria-hidden="true"
    >
      <defs>
        <marker id="preview-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="currentColor" />
        </marker>
      </defs>
      <g :transform="`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`">
        <path
          :d="previewPath"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          marker-end="url(#preview-arrow)"
        />
      </g>
    </svg>

    <svg v-if="isLocked && tokens.length" class="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <g :transform="`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`">
        <g v-for="t in tokens" :key="t.id" :transform="`translate(${t.x} ${t.y})`">
          <circle r="13" class="fill-primary" />
          <text y="5" text-anchor="middle" class="fill-primary-foreground font-mono text-[15px] font-semibold">{{ t.symbol }}</text>
        </g>
      </g>
    </svg>

    <!-- Toolbar -->
    <div v-if="!isLocked" class="floating absolute left-1/2 top-3 -translate-x-1/2" role="toolbar" :aria-label="tr('Werkzeuge', 'Tools')">
      <button class="tool" :title="tr('Zustand hinzufügen (Doppelklick auf die Fläche)', 'Add a state (double-click the canvas)')" @click="addStateInView">
        <Plus />
        <span>{{ tr('Zustand', 'State') }}</span>
      </button>
      <button
        class="tool"
        :class="{ 'is-on': connection }"
        :aria-pressed="!!connection"
        :title="tr('Übergang erstellen (oder vom Rand eines Zustands ziehen)', 'Add a transition (or drag from the edge of a state)')"
        @click="toggleConnecting"
      >
        <MoveRight />
        <span>{{ tr('Übergang', 'Transition') }}</span>
      </button>
      <span class="divider"></span>
      <button class="tool" :title="tr('Rückgängig (Strg+Z)', 'Undo (Ctrl+Z)')" :aria-label="tr('Rückgängig', 'Undo')" :disabled="!canUndo" @click="runHistory(undo)">
        <Undo2 />
      </button>
      <button class="tool" :title="tr('Wiederholen (Strg+Umschalt+Z)', 'Redo (Ctrl+Shift+Z)')" :aria-label="tr('Wiederholen', 'Redo')" :disabled="!canRedo" @click="runHistory(redo)">
        <Redo2 />
      </button>
      <button class="tool" :title="tr('Zustände übersichtlich anordnen', 'Arrange the states clearly')" :disabled="currentProject.states.length < 2" @click="arrangeStates">
        <WandSparkles />
        <span class="max-md:sr-only">{{ tr('Aufräumen', 'Tidy up') }}</span>
      </button>
    </div>

    <!-- Zoom -->
    <div class="floating absolute bottom-3 left-3" role="group" :aria-label="tr('Ansicht', 'View')">
      <button class="tool" :title="tr('Verkleinern', 'Zoom out')" :aria-label="tr('Verkleinern', 'Zoom out')" @click="zoomBy(1 / 1.2)"><Minus /></button>
      <span class="w-11 text-center text-xs tabular-nums text-muted-foreground">{{ Math.round(viewport.zoom * 100) }}{{ tr(' %', '%') }}</span>
      <button class="tool" :title="tr('Vergrößern', 'Zoom in')" :aria-label="tr('Vergrößern', 'Zoom in')" @click="zoomBy(1.2)"><Plus /></button>
      <button class="tool" :title="tr('Alles anzeigen', 'Show everything')" :aria-label="tr('Alles anzeigen', 'Show everything')" @click="fitView"><Maximize /></button>
    </div>

    <!-- Hint for the current step -->
    <p v-if="connection && !isLocked" class="hint" role="status">
      {{ connection.source ? tr('Zielzustand wählen, Esc bricht ab', 'Choose the target state, Esc cancels') : tr('Ausgangszustand wählen, Esc bricht ab', 'Choose the first state, Esc cancels') }}
    </p>
    <p v-else-if="!currentProject.states.length && !isLocked" class="hint">
      {{ tr('Doppelklick auf die Fläche legt einen Zustand an', 'Double-click the canvas to add a state') }}
    </p>

    <!-- Actions for the selection -->
    <div
      v-if="showBar"
      ref="bar"
      class="floating absolute z-20 flex-col !items-stretch"
      :style="{ left: `${barPosition.x}px`, top: `${barPosition.y}px` }"
    >
      <div v-if="selectedTransition" class="flex items-center gap-0.5">
        <input
          ref="labelField"
          :value="draft"
          class="field h-8 text-center font-mono"
          :class="hasDialogEditor ? 'w-28' : 'w-12'"
          :placeholder="labelPlaceholder"
          :aria-label="tr('Beschriftung des Übergangs', 'Label of the transition')"
          autocomplete="off"
          spellcheck="false"
          @input="onLabelInput"
          @compositionend="onLabelInput"
          @keydown="onFieldKeydown"
        />
        <button v-if="type === 'PDA'" class="tool font-mono" :title="tr('ε einfügen', 'Insert ε')" @click="insertEpsilon">ε</button>
        <button v-if="hasDialogEditor" class="tool" :title="tr('Im Dialog bearbeiten (Doppelklick)', 'Edit in a dialog (double-click)')" :aria-label="tr('Im Dialog bearbeiten', 'Edit in a dialog')" @click="openEditor(selectedTransition.id)">
          <SlidersHorizontal />
        </button>
        <button v-if="hasCustomShape" class="tool" :title="tr('Form zurücksetzen', 'Reset the shape')" :aria-label="tr('Form zurücksetzen', 'Reset the shape')" @click="resetShape">
          <RotateCcw />
        </button>
        <button class="tool is-danger" :title="tr('Übergang löschen (Entf)', 'Delete transition (Del)')" :aria-label="tr('Übergang löschen', 'Delete transition')" @click="deleteSelected">
          <Trash2 />
        </button>
      </div>

      <div v-else class="flex items-center gap-0.5">
        <input
          v-if="selectedState"
          ref="nameField"
          :value="selectedState.label"
          class="field h-8 w-20 text-center"
          :aria-label="tr('Name des Zustands', 'Name of the state')"
          autocomplete="off"
          spellcheck="false"
          @input="onRename"
          @blur="finishRename"
          @keydown="onFieldKeydown"
        />
        <span v-else class="px-2 text-sm text-muted-foreground">{{ selectedStates.length }} {{ tr('Zustände', 'states') }}</span>
        <button class="tool" :class="{ 'is-on': selectedStates.every((s) => s.isStart) }" :aria-pressed="selectedStates.every((s) => s.isStart)" :title="tr('Startzustand', 'Start state')" @click="toggleStart">
          <MoveRight />
          <span>Start</span>
        </button>
        <button class="tool" :class="{ 'is-on': selectedStates.every((s) => s.isFinal) }" :aria-pressed="selectedStates.every((s) => s.isFinal)" :title="tr('Endzustand (Doppelklick)', 'Final state (double-click)')" @click="toggleFinal">
          <CircleDot />
          <span>{{ tr('Ende', 'Final') }}</span>
        </button>
        <button v-if="selectedState" class="tool" :title="tr('Schleife hinzufügen', 'Add a loop')" @click="addTransition(selectedState.id, selectedState.id)">
          <Spline />
          <span>{{ tr('Schleife', 'Loop') }}</span>
        </button>
        <button class="tool is-danger" :title="tr('Löschen (Entf)', 'Delete (Del)')" :aria-label="tr('Löschen', 'Delete')" @click="deleteSelected">
          <Trash2 />
        </button>
      </div>

      <p v-if="labelNote" class="px-1.5 pb-0.5 pt-1 text-xs text-destructive" role="alert">{{ labelNote }}</p>
      <p v-else-if="selectedTransition && labelFormat" class="px-1.5 pb-0.5 pt-1 text-xs text-muted-foreground">
        {{ labelFormat }}
      </p>
    </div>

    <PDATransitionEditor
      :visible="type === 'PDA' && !!editingTransition"
      :transition="editingTransition"
      @close="closeEditor"
      @save="savePDATransition"
    />
    <TMTransitionEditor
      :visible="type === 'TM' && !!editingTransition"
      :transition="editingTransition"
      @close="closeEditor"
      @save="saveTMTransition"
    />
  </div>
</template>

<style scoped>
.canvas {
  background-color: hsl(var(--background));
  background-image: radial-gradient(circle at center, hsl(var(--grid)) 1px, transparent 1.25px);
}

.hint {
  @apply pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-foreground px-3 py-1.5 text-sm text-background;
}
</style>
