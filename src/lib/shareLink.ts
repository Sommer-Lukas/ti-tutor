/**
 * shareLink.ts — An automaton stored in a link.
 *
 * The data follows the # of the address. Browsers never send that part to the
 * server, so nothing is uploaded and its length is not limited by the server.
 */

import type { AutomatonProject } from './automaton'
import { parseProjectFile } from './projectFile'
import type { ProjectFile } from './projectFile'
import { tr } from './i18n'

const KEY = 'automat='
/** First character of the data, so that the format can change later. */
const [PLAIN, DEFLATED] = ['0', '1']
/** Unpacked size at which a link cannot be a real automaton. */
const MAX_BYTES = 2_000_000

export type Shared = ProjectFile
type Source = Pick<AutomatonProject, 'name' | 'type' | 'states' | 'transitions' | 'pdaConfig'>

/** Everything another person needs, without empty fields and needless digits. */
export function shareText(project: Source, testCases: Shared['testCases']): string {
  const { name, type, states, transitions, pdaConfig } = project
  return JSON.stringify(
    {
      project: { name, type, states, transitions, ...(type === 'PDA' && { pdaConfig }) },
      testCases: testCases.map(({ input, expectedAccepted, expectedOutput, tmHeadEnd }) => ({
        input,
        expectedAccepted,
        ...(type === 'TM' && { expectedOutput, tmHeadEnd }),
      })),
    },
    (key, value: unknown) => {
      if (typeof value === 'number') return Math.round(value * 1000) / 1000
      const isOptional = (key.startsWith('pda') && type !== 'PDA') || key === 'isStart' || key === 'isFinal'
      return isOptional && !value ? undefined : value
    },
  )
}

const pipe = (bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) =>
  new Blob([bytes]).stream().pipeThrough(through).getReader()

async function readAll(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > MAX_BYTES) {
      await reader.cancel()
      throw new Error('too large')
    }
    parts.push(value)
  }
  const all = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    all.set(part, offset)
    offset += part.length
  }
  return all
}

const toBase64 = (bytes: Uint8Array) => {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function toShareLink(origin: string, project: Source, testCases: Shared['testCases']): Promise<string> {
  const bytes = new TextEncoder().encode(shareText(project, testCases))
  const data =
    typeof CompressionStream === 'undefined'
      ? PLAIN + toBase64(bytes)
      : DEFLATED + toBase64(await readAll(pipe(bytes, new CompressionStream('deflate-raw'))))
  return `${origin}/#${KEY}${data}`
}

/** Null if the address holds no automaton. Throws a message for the user if it is damaged. */
export async function readShareLink(hash: string): Promise<Shared | null> {
  if (!hash.startsWith(`#${KEY}`)) return null
  const data = hash.slice(KEY.length + 1)
  try {
    const bytes = fromBase64(data.slice(1))
    const unpacked = data[0] === DEFLATED ? await readAll(pipe(bytes, new DecompressionStream('deflate-raw'))) : bytes
    return parseProjectFile(new TextDecoder('utf-8', { fatal: true }).decode(unpacked))
  } catch {
    throw new Error(tr('Der Link ist unvollständig oder beschädigt. Lass ihn dir noch einmal schicken und achte darauf, dass er ganz kopiert wird.', 'The link is incomplete or damaged. Ask for it again and make sure that all of it is copied.'))
  }
}
