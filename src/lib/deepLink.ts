/**
 * deepLink.ts — Opens an exercise or example named in the address, such as
 * /?aufgabe=dfa-01 or /?beispiel=dea (English: /?exercise and /?example), or an automaton shared by link.
 */

import router from '../router'
import { EXAMPLES } from '../site/examples'
import type { Lang } from '../site/examples'
import { importProject, projects, setCurrentProject, testCases } from './automatonStore'
import { AUTOMATON_TYPES } from './automatonTypes'
import type { AutomatonType } from './automatonTypes'
import { EXERCISES } from './exercises'
import { enterExerciseMode, exitExerciseMode, startExercise } from './exerciseStore'
import { setLanguage } from './i18n'
import { readShareLink, shareText } from './shareLink'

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

/** Throws a message for the user if the link is damaged. */
export async function openSharedAutomaton() {
  const { hash } = window.location
  try {
    const shared = await readShareLink(hash)
    if (!shared) return
    const text = shareText(shared.project, shared.testCases)
    // Opening the link again leads to the copy, as long as it is unchanged.
    const existing = projects.value.find(
      (p) => shareText(p, testCases.value.filter((t) => t.projectId === p.id)) === text,
    )
    exitExerciseMode()
    setCurrentProject((existing ?? importProject(text)).id)
  } finally {
    if (hash.startsWith('#automat=')) await router.replace({ path: '/', query: {}, hash: '' })
  }
}

export async function openFromAddress() {
  const params = new URLSearchParams(window.location.search)
  const exercise = params.get('aufgabe') ?? params.get('exercise')
  const examples: [Lang, string | null][] = [
    ['de', params.get('beispiel')],
    ['en', params.get('example')],
  ]
  // The pages for search engines exist in both languages; the editor follows the one the visitor came from.
  if (params.get('lang') === 'en' || params.has('exercise') || params.has('example')) setLanguage('en')
  else if (params.get('lang') === 'de' || params.has('aufgabe') || params.has('beispiel')) setLanguage('de')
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
  if (exercise || params.has('lang') || examples.some(([, key]) => key)) await router.replace({ path: '/', query: {} })
}
