/**
 * playback.ts — Moves through a simulation like through a video.
 *
 * `position` is continuous: 1.5 is halfway between step 1 and step 2. All views
 * derive from it, so playing, stepping and dragging the slider look the same.
 */

import { computed, onScopeDispose, ref } from 'vue'

/** Part of a step in which the token travels; for the rest it stays at its target. */
export const TRAVEL = 0.75
/** Duration of a step at normal speed and when stepping by hand, in seconds. */
const STEP_DURATION = 1.2
const MANUAL_DURATION = 0.5

export const SPEEDS = [0.5, 1, 2, 4]

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2)

export function usePlayback(lastStep: () => number) {
  const position = ref(0)
  const isPlaying = ref(false)
  const speed = ref(1)
  /** Step that is being approached after a click on next or previous. */
  let goal: number | null = null
  /** Runs ahead of `position` when motion is reduced and steps are shown at once. */
  let clock = 0
  let request = 0
  let lastTime = 0

  /** The step on display. It changes when the token arrives. */
  const index = computed(() => Math.min(lastStep(), Math.floor(position.value + 1 - TRAVEL + 1e-9)))
  /** Start of the movement in progress, or null while everything rests. */
  const movingFrom = computed(() => {
    const step = Math.floor(position.value)
    const part = position.value - step
    return part > 0 && part < TRAVEL ? step : null
  })
  const progress = computed(() =>
    movingFrom.value === null ? 0 : ease((position.value - movingFrom.value) / TRAVEL),
  )
  const isAtEnd = computed(() => index.value === lastStep())

  const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const clamp = (value: number) => Math.min(lastStep(), Math.max(0, value))

  const halt = () => {
    cancelAnimationFrame(request)
    request = 0
    goal = null
    isPlaying.value = false
  }

  const tick = (time: number) => {
    // After a pause in a background tab the run continues where it was.
    const seconds = Math.min(0.1, (time - lastTime) / 1000)
    lastTime = time
    if (goal !== null) {
      const way = goal - position.value
      const distance = seconds / MANUAL_DURATION
      if (Math.abs(way) <= distance) {
        position.value = goal
        return halt()
      }
      position.value += Math.sign(way) * distance
    } else {
      clock = clamp(clock + (seconds * speed.value) / STEP_DURATION)
      position.value = prefersStill() ? Math.floor(clock) : clock
      if (clock >= lastStep()) return halt()
    }
    request = requestAnimationFrame(tick)
  }

  const run = () => {
    if (request) return
    lastTime = performance.now()
    request = requestAnimationFrame(tick)
  }

  const seek = (value: number) => {
    halt()
    position.value = clamp(value)
  }

  const approach = (step: number) => {
    halt()
    const target = clamp(step)
    if (prefersStill()) position.value = target
    else if (target !== position.value) {
      goal = target
      run()
    }
  }

  const play = () => {
    if (lastStep() <= 0) return
    const from = position.value >= lastStep() ? 0 : position.value
    seek(from)
    clock = from
    isPlaying.value = true
    run()
  }

  /** A second click finishes the movement in progress at once. */
  const next = () => {
    if (goal !== null && goal > position.value) position.value = goal
    approach(Math.floor(position.value) + 1)
  }
  const previous = () => {
    if (goal !== null && goal < position.value) position.value = goal
    approach(Math.ceil(position.value) - 1)
  }

  onScopeDispose(halt)

  return {
    position,
    index,
    movingFrom,
    progress,
    isAtEnd,
    isPlaying,
    speed,
    play,
    pause: () => approach(Math.round(position.value)),
    next,
    previous,
    seek,
    /** After dragging the slider: rests on the nearest step. */
    settle: () => approach(Math.round(position.value)),
    reset: () => seek(0),
  }
}
