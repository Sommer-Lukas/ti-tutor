# Stateflow

A visual automata workbench for building, simulating, and testing DFA, NFA, PDA, and Turing Machines in the browser. Built as a focused tool for theoretical CS practice and as a portfolio artifact.

## Live demo

Deployed on Azure Static Web Apps: https://www.stateflow.top

## Highlights

- Interactive canvas editor for states and transitions
- Animated simulation with playback and timeline: all paths of an NFA, the PDA stack as a pile, and the tape history of a TM
- Batch test runner with expected accept/reject, plus TM output and head position checks
- Rule-based validator for structural mistakes and unreachable states
- Tidy up: one click arranges the states with few crossings
- PDA simulation follows all paths, so nondeterministic PDAs work too
- Editor, exercises and AI in German and English
- Works offline after the first visit and can be installed as an app
- Local persistence in browser storage
- Optional exercise mode for guided tasks
- Export as PNG, SVG, PDF, LaTeX (TikZ) or JSON, and import of JSON files
- Sharing by link: the automaton is stored in the address itself, nothing is uploaded
- Optional AI chat and explanations for test results, running entirely in the browser (WebLLM on the graphics card, wllama on the processor)
- Optional: build a DFA from a description such as "ends in ab and contains at least two b" (common phrasings need no model)
- Step-by-step hints for exercises; DFA and NFA solutions are compared exactly with the wanted language, PDA and TM solutions on many words
- Answers are checked against the simulator and corrected in a loop; four models to choose from

## Tech stack

- Vue 3 + TypeScript + Vite
- Tailwind CSS for UI styling
- Pinia + Vue Router for app state and routing
- Vitest for unit testing, ESLint and Prettier for code quality

## Architecture at a glance

```
UI (Vue components)
  -> Stores (project, tests, exercise state)
  -> Simulator + Validator (core logic)
  -> Results rendered in panels
```

Key modules:

- src/lib/automatonSimulator.ts: simulation engine for DFA, NFA, PDA, TM
- src/lib/automatonValidator.ts: rule checks and reachability analysis
- src/lib/ai/: simulator facts, single-change search, definitions, prompt, answer check and the worker behind the AI chat
- src/lib/language.ts, phrases.ts, solutions.ts: languages as conditions, reading them from a sentence, and the wanted language of every exercise
- src/components/TestPanel.vue: test management and pass/fail summaries
- src/lib/run.ts, src/lib/playback.ts: simulation prepared for display and its timeline
- src/components/simulation/: views of a run, one per automaton type
- src/lib/i18n.ts: German and English texts side by side, `tr('Deutsch', 'English')`
- src/lib/layout.ts: arranges the states of an automaton
- src/site/serviceWorker.js: offline use; the build adds the version and the file list
- src/site/: static pages in German and English (overview, one page per automaton type, one per exercise), sitemap and robots.txt, generated during the build

## Getting started

Node version:

- Node ^20.19.0 or >=22.12.0

Install and run:

```sh
npm install
npm run dev
```

Other scripts:

```sh
npm run test:unit
npm run lint
npm run format
npm run build
npm run preview
```

## Portfolio notes

- Built an algorithmic simulation core with deterministic and nondeterministic models
- Designed clear visualizations for stack and tape based machines
- Implemented validation rules to catch structural errors early
- Wrote unit tests for the simulator and stores
