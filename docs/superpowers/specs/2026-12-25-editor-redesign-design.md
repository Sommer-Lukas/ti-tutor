# Editor redesign and freely shapeable transitions

Status: approved 2026-12-25

## Goal

Keep every existing feature, make the editor obvious to use, and let users shape
transitions by dragging the line itself, with no visible control points.

## Approaches considered

- **Keep Cytoscape, store a shape per edge (chosen).** Curves and loops are
  adjustable through its styles; simulation and validation stay untouched.
- Vue Flow: already installed, but the whole canvas would need a rewrite.
- Custom SVG: full control, but zoom, selection and hit-testing would be rebuilt.

## Transitions

- `Transition.curve { distance, weight }` and `Transition.loop { angle, size }` are
  optional. Without them the shape is computed: parallel edges are spread, edges
  avoid other states, loops pick a free side. Old projects load unchanged.
- Drag a line: it follows the cursor and snaps to straight when nearly straight.
- Drag a loop: outward resizes it, sideways rotates it around the state.
- Drag from a state's rim to a state (or back to itself) to create a transition.
  Right-click and the toolbar button work too.
- `State.startAngle` lets the start arrow be rotated the same way.

## Interface

- Toolbar for global actions; actions for the selection float next to it.
- Labels are edited in a field at the transition.
- One accent colour. Green, amber and red only carry meaning. Light and dark mode.
- German throughout.
- Undo/redo, zoom, fit to view.

## Bugs fixed along the way

- Shift+F5 did not stop a simulation.
- The PDA start stack symbol field had no effect.
- Box selection selected nothing.
- Deletions in exercise mode were not written back to the exercise.
- The exercise description did not open when an exercise was started.

## Simulation views

- One continuous position in `src/lib/playback.ts` drives the token, the canvas, the tape, the stack and the slider.
- `src/lib/run.ts` adds the transitions taken and the identity of stack symbols to the simulator's steps.
- NFA paths that meet in the same state at the same step are drawn as one. A real tree could double with every symbol.
- Test results disappear when the automaton changes, because they no longer describe it.

## AI explanations

- The simulator computes the run, the reason and the hints. The language model only words explanations, because small models are unreliable at running automata.
- Hints come from trying every single change of a DFA or NFA. Several changes can pass all tests, so they are offered as candidates; exercises only name the state, and only if all candidates agree.
- `src/lib/ai/verify.ts` compares clear statements in an answer (final states, transitions, verdicts) with the simulator. Wrong answers are written again with the correct facts, at most twice. The model does not check itself, because it overlooks its own mistakes. General theory is not covered.
- `src/lib/ai/worker.ts` runs WebLLM on the graphics card. Where the browser offers none (Chrome on Linux by default), it runs wllama on the processor, which needs the COOP/COEP headers in `public/staticwebapp.config.json` to use several cores.
- Ministral 3 3B always runs in wllama: its WebLLM version answered the same German questions far worse. wllama uses the graphics card if it supports 16-bit numbers, otherwise the processor.
- `engine.ts` picks the 16-bit or 32-bit model file by GPU support before downloading.
- Default model: Qwen3.5 2B. The 0.8B model repeated and contradicted itself in a comparison of seven German questions.
- Nothing is downloaded without a click. The feature can be switched off, which is saved in `ai-settings`.
