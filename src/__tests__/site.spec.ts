import { beforeEach, describe, expect, it } from 'vitest'
import { AutomatonSimulator } from '../lib/automatonSimulator'
import { currentProject, currentTestCases, projects } from '../lib/automatonStore'
import type { AutomatonType } from '../lib/automatonTypes'
import { openFromAddress } from '../lib/deepLink'
import { activeExerciseId, exitExerciseMode } from '../lib/exerciseStore'
import { EXERCISES } from '../lib/exercises'
import { EXAMPLES } from '../site/examples'
import { EXERCISE_PAGES } from '../site/exercisePages'
import { ORIGIN, buildPages, buildSitemap } from '../site/pages'

const pages = buildPages()
const byPath = new Map(pages.map((p) => [p.path, p]))

describe('static pages', () => {
  it('has two languages for the overview, every type, the list and every exercise', () => {
    expect(Object.keys(EXERCISE_PAGES).sort()).toEqual(EXERCISES.map((e) => e.id).sort())
    expect(byPath.size).toBe(2 * (1 + 4 + 1 + EXERCISES.length))
  })

  it('uses unique titles and descriptions of a length search engines show', () => {
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length)
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length)
    expect(pages.filter((p) => p.title.length > 75 || p.description.length > 175).map((p) => p.path)).toEqual([])
  })

  it('connects both languages in both directions', () => {
    for (const p of pages) {
      const other = byPath.get(p.other)!
      expect(other.other).toBe(p.path)
      expect(other.lang).not.toBe(p.lang)
    }
  })

  it('links only to pages that exist', () => {
    const broken = pages.flatMap((p) =>
      [...p.html.matchAll(/ href="\/([^"?]*)"/g)]
        .map((m) => m[1]!)
        .filter((l) => l && !l.includes('.') && !byPath.has(l)),
    )
    expect(broken).toEqual([])
  })

  it('contains valid structured data and one main heading', () => {
    for (const p of pages) {
      expect(p.html.match(/<h1>/g)).toHaveLength(1)
      const data = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(p.html)![1]!
      expect(JSON.parse(data)['@graph'][0].url).toBe(`${ORIGIN}/${p.path}`)
    }
  })

  it('lists every page in the sitemap', () => {
    expect(buildSitemap(pages).match(/<loc>/g)).toHaveLength(pages.length + 1)
  })
})

describe('examples', () => {
  it.each(Object.keys(EXAMPLES) as AutomatonType[])('%s behaves as described', (type) => {
    const { states, transitions, words } = EXAMPLES[type]
    const simulator = new AutomatonSimulator(states, transitions, type, { startStackSymbol: '$' })
    const results = simulator.runTests(
      words.map(([input, expected]) =>
        typeof expected === 'string'
          ? { input, expected: true, expectedOutput: expected, tmHeadEnd: 'end' as const }
          : { input, expected },
      ),
    )
    expect(results.filter((r) => !r.passed)).toEqual([])
  })
})

describe('links into the editor', () => {
  const open = (search: string) => {
    window.history.replaceState(null, '', `/${search}`)
    return openFromAddress()
  }
  beforeEach(() => {
    exitExerciseMode()
    projects.value = []
  })

  it('opens an example once, with its test words', async () => {
    await open('?beispiel=dea')
    await open('?beispiel=dea')
    expect(projects.value).toHaveLength(1)
    expect(currentProject.value.name).toBe(EXAMPLES.DFA.name.de)
    expect(currentTestCases.value).toHaveLength(EXAMPLES.DFA.words.length)
    expect(window.location.search).toBe('')
  })

  it('opens an exercise and ignores unknown values', async () => {
    await open('?aufgabe=pda-01')
    expect(activeExerciseId.value).toBe('pda-01')
    exitExerciseMode()
    await open('?aufgabe=nope')
    await open('?example=nope')
    expect(activeExerciseId.value).toBeNull()
    expect(projects.value).toHaveLength(0)
  })
})
