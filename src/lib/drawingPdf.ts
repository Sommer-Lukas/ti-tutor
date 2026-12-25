/**
 * drawingPdf.ts — Writes a drawing as a one-page PDF with real lines and text.
 *
 * The page is exactly as large as the drawing, so it can be placed in other
 * documents. Text uses the fonts every PDF reader has built in; anything those
 * lack is embedded as a picture.
 */

import { FINAL_RADIUS, FONT_SIZE, LINE_WIDTH, charWidth, textWidth } from './drawing'
import type { Drawing } from './drawing'
import { NODE_RADIUS } from './edgeGeometry'
import type { Point } from './edgeGeometry'

/** Grey values, one byte per pixel from the top left. */
export interface Picture {
  width: number
  height: number
  pixels: Uint8Array
}

/** Pixels per point for text that has to be a picture. */
const PICTURE_SCALE = 8

/** Places of Greek letters in the built-in Symbol font. */
const GREEK: Record<string, string> = { ε: 'e', α: 'a', β: 'b', γ: 'g', δ: 'd', λ: 'l', σ: 's', ω: 'w', Γ: 'G', Σ: 'S' }
const BLANK = '□'

const isLatin = (c: string) => (c >= ' ' && c <= '~') || (c >= '\u00a1' && c <= '\u00ff')

/** Draws text the built-in fonts cannot show. */
export function pictureOf(text: string, size: number): Picture {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const font = `${size * PICTURE_SCALE}px Helvetica, Arial, sans-serif`
  context.font = font
  canvas.width = Math.max(1, Math.ceil(context.measureText(text).width))
  canvas.height = Math.ceil(size * PICTURE_SCALE * 1.3)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000'
  context.font = font
  context.textBaseline = 'middle'
  context.fillText(text, 0, canvas.height / 2)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < pixels.length; i++) pixels[i] = (data[4 * i]! + data[4 * i + 1]! + data[4 * i + 2]!) / 3
  return { width: canvas.width, height: canvas.height, pixels }
}

export function toPdf(drawing: Drawing, draw: typeof pictureOf = pictureOf): Uint8Array<ArrayBuffer> {
  const { states, lines, labelBox, bounds } = drawing
  const n = (value: number) => String(Math.round(value * 100) / 100)
  // PDF counts from the bottom left corner.
  const at = (p: Point) => `${n(p.x - bounds.x)} ${n(bounds.y + bounds.height - p.y)}`
  const pictures: Picture[] = []

  const circle = ({ x, y }: Point, r: number) => {
    const k = r * 0.5523
    const p = (dx: number, dy: number) => at({ x: x + dx, y: y + dy })
    return `${p(r, 0)} m ${p(r, k)} ${p(k, r)} ${p(0, r)} c ${p(-k, r)} ${p(-r, k)} ${p(-r, 0)} c ${p(-r, -k)} ${p(-k, -r)} ${p(0, -r)} c ${p(k, -r)} ${p(r, -k)} ${p(r, 0)} c h B`
  }

  const write = (middle: Point, text: string, size: number): string => {
    if (![...text].every((c) => isLatin(c) || c === BLANK || GREEK[c])) {
      const picture = draw(text, size)
      pictures.push(picture)
      const [width, height] = [picture.width / PICTURE_SCALE, picture.height / PICTURE_SCALE]
      const corner = at({ x: middle.x - width / 2, y: middle.y + height / 2 })
      return `q ${n(width)} 0 0 ${n(height)} ${corner} cm /P${pictures.length - 1} Do Q`
    }
    let x = middle.x - textWidth(text, size) / 2
    const y = middle.y + size * 0.35
    return [...text]
      .map((c) => {
        const here = { x, y }
        const width = (charWidth(c) * size) / 1000
        x += width
        if (c === BLANK) {
          const side = size * 0.48
          return `${n(size * 0.06)} w ${at({ x: here.x + (width - side) / 2, y })} ${n(side)} ${n(side)} re S`
        }
        const code = (GREEK[c] ?? c).charCodeAt(0).toString(16).padStart(2, '0')
        return `BT /${GREEK[c] ? 'S' : 'H'} ${n(size)} Tf ${at(here)} Td <${code}> Tj ET`
      })
      .join('\n')
  }

  const content = [
    `${LINE_WIDTH} w 0 G 1 g`,
    ...lines.map(({ shaft: [a, b, c, d] }) => `${at(a)} m ${at(b)} ${at(c)} ${at(d)} c S`),
    ...states.flatMap(({ state }) =>
      [NODE_RADIUS, ...(state.isFinal ? [FINAL_RADIUS] : [])].map((r) => circle(state.position, r)),
    ),
    '0 g',
    ...lines.map(({ arrow: [a, b, c] }) => `${at(a)} m ${at(b)} l ${at(c)} l h f`),
    ...lines
      .filter((l) => l.label)
      .flatMap((line) => {
        const box = labelBox(line)
        const corner = at({ x: box.x, y: box.y + box.height })
        return [`1 g ${corner} ${n(box.width)} ${n(box.height)} re f 0 g`, write(line.middle, line.label, FONT_SIZE)]
      }),
    ...states.map(({ state, fontSize }) => write(state.position, state.label, fontSize)),
  ].join('\n')

  const binary = (bytes: Uint8Array) => {
    let text = ''
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return text
  }
  const stream = (entries: string, data: string) => `<<${entries} /Length ${data.length}>>\nstream\n${data}\nendstream`
  const firstPicture = 7
  const objects = [
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Kids [3 0 R] /Count 1>>',
    `<</Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(bounds.width)} ${n(bounds.height)}] /Contents 4 0 R /Resources <</Font <</H 5 0 R /S 6 0 R>> /XObject <<${pictures.map((_, i) => `/P${i} ${firstPicture + i} 0 R`).join(' ')}>>>>>>`,
    stream('', content),
    '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>',
    '<</Type /Font /Subtype /Type1 /BaseFont /Symbol>>',
    ...pictures.map(({ width, height, pixels }) =>
      stream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8`, binary(pixels)),
    ),
  ]

  let file = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => {
    const offset = file.length
    file += `${i + 1} 0 obj\n${object}\nendobj\n`
    return `${String(offset).padStart(10, '0')} 00000 n \n`
  })
  const table = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<</Size ${objects.length + 1} /Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`
  const bytes = new Uint8Array(file.length)
  for (let i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i)
  return bytes
}
