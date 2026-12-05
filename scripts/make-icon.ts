/**
 * Turns new_logo.svg into the app icon, and into the mark the README shows.
 *
 * The exported file carries a C2PA metadata blob larger than the artwork
 * itself, and its canvas is wider than it is tall — an icon needs a square.
 *
 * The geometry is read off the markup rather than hard-coded. An earlier
 * version matched literal attribute strings, and when the logo was redrawn
 * with different ones the replacements silently did nothing. Here a missing
 * <svg>, viewBox or backdrop is an error, not a no-op.
 *
 * The icon is rounded here, by us. An older note in this file claimed macOS
 * would apply its own mask; it does not. A bundle carrying a plain .icns gets
 * its artwork drawn exactly as given, so a square PNG shows up in the Dock as
 * a square — which is what it did. Everything the system expects is therefore
 * baked in below, following Apple's macOS icon grid:
 *
 *   - a 1024 canvas with the tile 824 across, centred. The 100 of margin on
 *     each side is why a Mac icon never touches its neighbour, and why ours
 *     looked oversized next to them.
 *   - corners that are continuous rather than circular. A plain rx rounded
 *     rect reads as subtly wrong beside the Dock; the curve below is the one
 *     Figma calls 60% smoothing, which is the shape Apple draws.
 *   - a drop shadow, inside that margin, and the faint top-to-bottom shading
 *     every system icon has. Flat fills are the giveaway of a bundled web app.
 *
 * The mark is then placed at a share of the tile instead of bleeding to the
 * edge. Its size comes from measuring, not guessing: the drawing is rendered
 * on its own and the bounds of what actually inked are read back from the
 * pixels, so a redrawn logo re-centres itself.
 *
 *   npm run icon
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync, inflateSync } from 'node:zlib'

/** Apple's grid: the icon is 1024 across, the tile inside it 824. */
const CANVAS = 1024
const TILE = 824
const CORNER = 185.4
const SMOOTHING = 0.6

/** How much of the tile the mark is allowed to fill. */
const MARK_SHARE = 0.66

/** Resolution the mark's bounds are read at, before they are scaled down. */
const MEASURE = 1024

const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"'

const round = (value: number) => Number(value.toFixed(3))

// ---------------------------------------------------------------- the source

const source = readFileSync('new_logo.svg', 'utf8')

const open = /<svg\b[^>]*>/.exec(source)?.[0]
if (!open) throw new Error('new_logo.svg: no <svg> element')

const box = /viewBox="([^"]+)"/.exec(open)?.[1]
if (!box) throw new Error('new_logo.svg: the <svg> element has no viewBox')

const numbers = box.trim().split(/[\s,]+/).map(Number)
if (numbers.length !== 4 || numbers.some((value) => !Number.isFinite(value))) {
  throw new Error(`new_logo.svg: viewBox is not four numbers ("${box}")`)
}
const [boxX, boxY, boxWidth, boxHeight] = numbers as [number, number, number, number]

const body = source
  .slice(source.indexOf(open) + open.length, source.lastIndexOf('</svg>'))
  .replace(/<metadata>[\s\S]*?<\/metadata>/g, '')
  .replace(/<title>[\s\S]*?<\/title>/g, '')

/**
 * The backdrop is whichever rect covers the whole canvas. Taking it by shape
 * rather than by its literal attributes means a recoloured logo still works,
 * and a logo drawn without one stops the build instead of producing a tile
 * with nothing behind the mark.
 */
const covers = (tag: string) => {
  const read = (name: string, fallback: number) => {
    const found = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
    return found === undefined ? fallback : Number(found)
  }
  const same = (a: number, b: number) => Math.abs(a - b) <= 0.5
  return (
    same(read('x', 0), boxX) &&
    same(read('y', 0), boxY) &&
    same(read('width', NaN), boxWidth) &&
    same(read('height', NaN), boxHeight)
  )
}

const backdrop = [...body.matchAll(/<rect\b[^>]*?\/>/g)].map(([tag]) => tag).find(covers)
if (!backdrop) {
  throw new Error('new_logo.svg: no rect covering the canvas — the icon has no backdrop colour')
}

const colour = /\bfill="([^"]*)"/.exec(backdrop)?.[1]
if (!colour) throw new Error(`new_logo.svg: the backdrop rect has no fill (${backdrop})`)

const mark = body.replace(backdrop, '')

// ------------------------------------------------- rasterising and measuring

const work = mkdtempSync(join(tmpdir(), 'chameleon-icon-'))

type Bitmap = { width: number; height: number; pixels: Buffer }

/**
 * `noUncheckedIndexedAccess` types every byte as possibly missing. The loops
 * below walk buffers they sized themselves, so each read is in bounds by
 * construction — said once here rather than at every subscript.
 */
const byte = (data: Buffer, at: number) => data[at] as number

/**
 * Enough of a PNG reader for what qlmanage writes: 8-bit RGBA, uninterlaced.
 * Anything else is refused rather than misread.
 */
const decode = (file: string): Bitmap => {
  const png = readFileSync(file)
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error(`${file}: not a PNG`)

  let width = 0
  let height = 0
  const parts: Buffer[] = []

  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at)
    const type = png.toString('ascii', at + 4, at + 8)
    const chunk = png.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0)
      height = chunk.readUInt32BE(4)
      if (chunk[8] !== 8 || chunk[9] !== 6 || chunk[12] !== 0) {
        throw new Error(`${file}: expected an uninterlaced 8-bit RGBA PNG`)
      }
    } else if (type === 'IDAT') {
      parts.push(chunk)
    }
    at += length + 12
  }

  const raw = inflateSync(Buffer.concat(parts))
  const stride = width * 4
  const pixels = Buffer.alloc(height * stride)

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]
    const from = y * (stride + 1) + 1
    const to = y * stride
    for (let i = 0; i < stride; i += 1) {
      const left = i >= 4 ? byte(pixels, to + i - 4) : 0
      const above = y > 0 ? byte(pixels, to - stride + i) : 0
      const corner = i >= 4 && y > 0 ? byte(pixels, to - stride + i - 4) : 0
      let value = byte(raw, from + i)
      if (filter === 1) value += left
      else if (filter === 2) value += above
      else if (filter === 3) value += (left + above) >> 1
      else if (filter === 4) {
        const guess = left + above - corner
        const dl = Math.abs(guess - left)
        const da = Math.abs(guess - above)
        const dc = Math.abs(guess - corner)
        value += dl <= da && dl <= dc ? left : da <= dc ? above : corner
      } else if (filter !== 0) {
        throw new Error(`${file}: row ${y} uses unknown filter ${filter}`)
      }
      pixels[to + i] = value & 0xff
    }
  }

  return { width, height, pixels }
}

const encode = ({ width, height, pixels }: Bitmap) => {
  const stride = width * 4
  const raw = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0 // no filtering; deflate carries the flat areas
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride)
  }

  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4)
    head.writeUInt32BE(data.length)
    const tagged = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const check = Buffer.alloc(4)
    check.writeUInt32BE(crc32(tagged) >>> 0)
    return Buffer.concat([head, tagged, check])
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bits per channel
  header[9] = 6 // RGBA

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

/**
 * qlmanage is the only SVG rasteriser guaranteed to be on a Mac, and it has
 * no transparency: every thumbnail comes back flattened onto white. An icon
 * without an alpha channel is no icon at all — the rounded corners would be
 * white squares — so the drawing goes through twice, once over white and once
 * over black, and the two are subtracted.
 *
 * Compositing is linear, so a pixel reads `c·a + bg·(1 - a)`. Over black that
 * leaves `c·a`; over white it leaves `c·a + 255 - 255a`. The difference is
 * `255(1 - a)`, which gives the coverage, and dividing the black pass by it
 * gives the colour back. Edges and the shadow recover exactly, not by
 * guessing a key colour out of the artwork.
 */
const render = (content: string, viewBox: string, size: number, name: string): Bitmap => {
  const [x, y, width, height] = viewBox.split(' ').map(Number)

  const pass = (backdrop: string, label: string) => {
    const path = join(work, `${name}-${label}.svg`)
    writeFileSync(
      path,
      `<svg ${NS} viewBox="${viewBox}" width="${size}" height="${size}">${backdrop}${content}</svg>`
    )
    execFileSync('qlmanage', ['-t', '-s', String(size), '-o', work, path], { stdio: 'ignore' })
    return decode(`${path}.png`)
  }

  const white = pass('', 'white')
  const black = pass(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#000"/>`, 'black')

  if (white.width !== black.width || white.height !== black.height) {
    throw new Error(`${name}: the two passes came back different sizes`)
  }

  const pixels = Buffer.alloc(white.pixels.length)
  for (let at = 0; at < pixels.length; at += 4) {
    let lost = 0
    for (let channel = 0; channel < 3; channel += 1) {
      lost += byte(white.pixels, at + channel) - byte(black.pixels, at + channel)
    }
    const alpha = Math.max(0, Math.min(255, Math.round(255 - lost / 3)))
    pixels[at + 3] = alpha
    if (alpha === 0) continue
    for (let channel = 0; channel < 3; channel += 1) {
      pixels[at + channel] = Math.min(
        255,
        Math.round((byte(black.pixels, at + channel) * 255) / alpha)
      )
    }
  }

  return { width: white.width, height: white.height, pixels }
}

/** The bounds of everything that inked. */
const inked = ({ width, height, pixels }: Bitmap) => {
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (byte(pixels, (y * width + x) * 4 + 3) <= 8) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) throw new Error('the mark rendered empty')
  return { left, top, right, bottom }
}

/* Measured on a square canvas so one scale converts both axes back. */
const span = Math.max(boxWidth, boxHeight)
const spanX = boxX + (boxWidth - span) / 2
const spanY = boxY + (boxHeight - span) / 2

const bounds = inked(render(mark, `${spanX} ${spanY} ${span} ${span}`, MEASURE, 'measure'))

const perPixel = span / MEASURE
const markWidth = (bounds.right + 1 - bounds.left) * perPixel
const markHeight = (bounds.bottom + 1 - bounds.top) * perPixel
const markSide = Math.max(markWidth, markHeight)
const markBox = [
  round(spanX + bounds.left * perPixel - (markSide - markWidth) / 2),
  round(spanY + bounds.top * perPixel - (markSide - markHeight) / 2),
  round(markSide),
  round(markSide)
].join(' ')

// ------------------------------------------------------------- the icon tile

/**
 * The tile outline, with corners that ease into the straight edges instead of
 * meeting them at a circular arc. Each corner is a bezier, a shortened arc and
 * a second bezier; the smoothing decides how much of the quarter-turn is left
 * to the arc. At smoothing 0 the beziers collapse and this is an ordinary
 * rounded rect, which is the check that the arithmetic is right.
 */
const squircle = (side: number, radius: number, smoothing: number) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180

  const reach = Math.min((1 + smoothing) * radius, side / 2)
  const arc = 90 * (1 - smoothing)
  const chord = Math.sin(radians(arc / 2)) * radius * Math.SQRT2

  const c = radius * Math.tan(radians((90 - arc) / 4)) * Math.cos(radians(45 * smoothing))
  const d = c * Math.tan(radians(45 * smoothing))
  const b = (reach - chord - c - d) / 3
  const a = 2 * b

  const long = a + b + c
  const edge = side - reach * 2

  /* Clockwise from the top edge: corner, side, corner, side, and so on. */
  const n = round
  return [
    `M ${n(side - reach)} 0`,
    `c ${n(a)} 0 ${n(a + b)} 0 ${n(long)} ${n(d)}`,
    `a ${n(radius)} ${n(radius)} 0 0 1 ${n(chord)} ${n(chord)}`,
    `c ${n(d)} ${n(c)} ${n(d)} ${n(b + c)} ${n(d)} ${n(long)}`,
    `l 0 ${n(edge)}`,
    `c 0 ${n(a)} 0 ${n(a + b)} ${n(-d)} ${n(long)}`,
    `a ${n(radius)} ${n(radius)} 0 0 1 ${n(-chord)} ${n(chord)}`,
    `c ${n(-c)} ${n(d)} ${n(-(b + c))} ${n(d)} ${n(-long)} ${n(d)}`,
    `l ${n(-edge)} 0`,
    `c ${n(-a)} 0 ${n(-(a + b))} 0 ${n(-long)} ${n(-d)}`,
    `a ${n(radius)} ${n(radius)} 0 0 1 ${n(-chord)} ${n(-chord)}`,
    `c ${n(-d)} ${n(-c)} ${n(-d)} ${n(-(b + c))} ${n(-d)} ${n(-long)}`,
    `l 0 ${n(-edge)}`,
    `c 0 ${n(-a)} 0 ${n(-(a + b))} ${n(d)} ${n(-long)}`,
    `a ${n(radius)} ${n(radius)} 0 0 1 ${n(chord)} ${n(-chord)}`,
    `c ${n(c)} ${n(-d)} ${n(b + c)} ${n(-d)} ${n(long)} ${n(-d)}`,
    'Z'
  ].join(' ')
}

/** The brand colour, nudged towards white or black for the tile's shading. */
const shade = (hex: string, towards: number, amount: number) => {
  const digits = hex.replace('#', '')
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`new_logo.svg: backdrop fill "${hex}" is not a hex colour`)
  const channels = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16))
  return `#${channels
    .map((value) => Math.round(value + (towards - value) * amount).toString(16).padStart(2, '0'))
    .join('')}`
}

const inset = round((CANVAS - TILE) / 2)
const markSize = round(TILE * MARK_SHARE)
const markAt = round((CANVAS - TILE * MARK_SHARE) / 2)

const artwork =
  '<defs>' +
  '<linearGradient id="tile-face" x1="0" y1="0" x2="0" y2="1">' +
  `<stop offset="0" stop-color="${shade(colour, 255, 0.12)}"/>` +
  `<stop offset="1" stop-color="${shade(colour, 0, 0.1)}"/>` +
  '</linearGradient>' +
  '<filter id="tile-shadow" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">' +
  '<feDropShadow dx="0" dy="14" stdDeviation="15" flood-color="#0a1200" flood-opacity="0.2"/>' +
  '<feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0a1200" flood-opacity="0.12"/>' +
  '</filter>' +
  '</defs>' +
  `<path d="${squircle(TILE, CORNER, SMOOTHING)}" transform="translate(${inset} ${inset})" ` +
  'fill="url(#tile-face)" filter="url(#tile-shadow)"/>' +
  `<svg x="${markAt}" y="${markAt}" width="${markSize}" height="${markSize}" ` +
  `viewBox="${markBox}" overflow="visible">${mark}</svg>`

const canvasBox = `0 0 ${CANVAS} ${CANVAS}`
const icon = `<svg ${NS} viewBox="${canvasBox}" width="${CANVAS}" height="${CANVAS}">${artwork}</svg>`

// --------------------------------------------------------------- the outputs

/* The square mark, for anywhere that wants to cut its own shape. */
const square = Math.min(boxWidth, boxHeight)
const squareBox = `${boxX + (boxWidth - square) / 2} ${boxY + (boxHeight - square) / 2} ${square} ${square}`
writeFileSync(
  'src/app/logo.svg',
  `<svg ${NS} viewBox="${squareBox}" width="${CANVAS}" height="${CANVAS}">${body}</svg>\n`
)

/* The README gets the icon itself, so the page and the Dock agree. */
writeFileSync('docs/logo.svg', `${icon}\n`)

writeFileSync('src-tauri/icons/source.png', encode(render(artwork, canvasBox, CANVAS, 'icon')))

execFileSync('node_modules/.bin/tauri', ['icon', 'src-tauri/icons/source.png'], {
  stdio: 'ignore'
})

/* `tauri icon` writes every platform it knows and has no way to ask for
   fewer. This app is desktop only, so the phone sets go straight back out. */
for (const mobile of ['android', 'ios']) {
  rmSync(join('src-tauri/icons', mobile), { recursive: true, force: true })
}

rmSync(work, { recursive: true, force: true })

console.log(`src-tauri/icons — ${CANVAS} canvas, ${TILE} tile, mark measured to ${markBox}`)
console.log('docs/logo.svg — the same icon, for the README')
console.log('src/app/logo.svg — the square mark, unrounded')
