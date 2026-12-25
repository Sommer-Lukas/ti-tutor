/**
 * deepLink.ts — Opens an exercise or example named in the address, such as
 * /?aufgabe=dfa-01 or /?beispiel=dea.
 */

import router from '../router'
import { EXAMPLES } from '../site/examples'
import type { Lang } from '../site/examples'
import { importProject, projects, setCurrentProject } from './automatonStore'
import { AUTOMATON_TYPES } from './automatonTypes'
import type { AutomatonType } from './automatonTypes'
import { EXERCISES } from './exercises'
import { enterExerciseMode, startExercise } from './exerciseStore'

function openExample(type: AutomatonType, lang: Lang) {
  const { name, states, transitions, words } = EXAMPLES[type]
  // Following the link again must not pile up copies or undo changes.
  const existing = projects.value.find((p) => p.name === name[lang] && p.type === type)
  const project =
    existing ??
    importProject(
      JSON.stringify({
        project: { name: name[lang], type, states, transitions },
        testCases: words.map(([input, expected]) =>
          typeof expected === 'string'
            ? { input, expectedAccepted: true, expectedOutput: expected, tmHeadEnd: 'end' }
            : { input, expectedAccepted: expected },
        ),
      }),
    )
  setCurrentProject(project.id)
}

export async function openFromAddress() {
  const params = new URLSearchParams(window.location.search)
  const exercise = params.get('aufgabe')
  const examples: [Lang, string | null][] = [
    ['de', params.get('beispiel')],
    ['en', params.get('example')],
  ]
  if (EXERCISES.some((e) => e.id === exercise)) {
    enterExerciseMode()
    startExercise(exercise!)
  } else {
    for (const [lang, key] of examples) {
      const type = (Object.keys(AUTOMATON_TYPES) as AutomatonType[]).find((t) => EXAMPLES[t].key[lang] === key)
      if (type) openExample(type, lang)
    }
  }
  // Reloading should show the user's own work, not open the link again. The
  // router would undo a change made behind its back.
  if (exercise || examples.some(([, key]) => key)) await router.replace({ path: '/', query: {} })
}
