// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { AUTOMATON_TYPES } from '../lib/automatonTypes'
import type { AutomatonType } from '../lib/automatonTypes'
import { readShareLink, toShareLink } from '../lib/shareLink'
import { EXAMPLES } from '../site/examples'

const ORIGIN = 'https://example.org'
const hashOf = (link: string) => new URL(link).hash

describe('share links', () => {
  it.each(Object.keys(AUTOMATON_TYPES) as AutomatonType[])('carry a whole %s', async (type) => {
    const { states, transitions } = EXAMPLES[type]
    const curved = transitions.map((t, i) => (i || t.from === t.to ? t : { ...t, curve: { distance: 40.123456, weight: 0.5 } }))
    const project = { name: 'Größe „ε“', type, states, transitions: curved, ...(type === 'PDA' && { pdaConfig: { startStackSymbol: 'Z' } }) }
    const tests = [
      { input: 'ab', expectedAccepted: true, ...(type === 'TM' && { expectedOutput: 'x', tmHeadEnd: 'end' as const }) },
      { input: '', expectedAccepted: false, ...(type === 'TM' && { expectedOutput: '', tmHeadEnd: 'any' as const }) },
    ]
    const link = await toShareLink(ORIGIN, project, tests)
    expect(link).toMatch(/^https:\/\/example\.org\/#automat=1[\w-]+$/)
    expect(link.length).toBeLessThan(1200)

    const shared = (await readShareLink(hashOf(link)))!
    expect(shared.testCases).toEqual(tests)
    expect(shared.project).toMatchObject({ name: project.name, type, ...(type === 'PDA' && { pdaConfig: { startStackSymbol: 'Z' } }) })
    expect(shared.project.states).toEqual(states)
    expect(shared.project.transitions.map((t) => [t.from, t.to, t.symbol, t.pdaInput || '', t.tmMove, t.curve?.distance])).toEqual(
      curved.map((t) => [t.from, t.to, t.symbol, t.pdaInput || '', t.tmMove, 'curve' in t && t.curve ? 40.123 : undefined]),
    )
  })

  it('ignore other addresses and refuse damaged ones', async () => {
    const { states, transitions } = EXAMPLES.DFA
    const hash = hashOf(await toShareLink(ORIGIN, { name: 'x', type: 'DFA', states, transitions }, []))
    expect(await readShareLink('')).toBeNull()
    expect(await readShareLink('#other')).toBeNull()
    for (const bad of [hash.slice(0, -20), '#automat=', '#automat=1%%%', `#automat=0${btoa('{"a":1}')}`]) {
      await expect(readShareLink(bad)).rejects.toThrow('beschädigt')
    }
  })

  it('refuse data that unpacks to something huge', async () => {
    const packed = new Blob([new Uint8Array(20_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    const bytes = new Uint8Array(await new Response(packed).arrayBuffer())
    await expect(readShareLink(`#automat=1${btoa(String.fromCharCode(...bytes))}`)).rejects.toThrow('beschädigt')
  })
})
