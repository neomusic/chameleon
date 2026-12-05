/**
 * Turns new_logo.svg into the app icon.
 *
 * Two things have to happen first. The exported file carries a C2PA metadata
 * blob that is larger than the artwork itself, and its canvas is wider than it
 * is tall — an icon needs a square. The square taken here is the largest the
 * canvas holds, centred, which is right while the drawing is centred too.
 *
 * The geometry is read off the markup rather than hard-coded. The previous
 * version matched literal attribute strings, and when the logo was redrawn
 * with different ones the replacements silently did nothing: the canvas stayed
 * landscape around a square viewBox, so the artwork was letterboxed and the
 * icon shipped with a white band through it. Here a missing <svg> or viewBox
 * is an error, not a no-op.
 *
 *   npm run icon
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SIZE = 1024

const source = readFileSync('new_logo.svg', 'utf8')
const clean = source.replace(/<metadata>[\s\S]*?<\/metadata>/, '')

const open = /<svg\b[^>]*>/.exec(clean)?.[0]
if (!open) throw new Error('new_logo.svg: no <svg> element')

const box = /viewBox="([^"]+)"/.exec(open)?.[1]
if (!box) throw new Error('new_logo.svg: the <svg> element has no viewBox')

const numbers = box.trim().split(/[\s,]+/).map(Number)
if (numbers.length !== 4 || numbers.some((value) => !Number.isFinite(value))) {
  throw new Error(`new_logo.svg: viewBox is not four numbers ("${box}")`)
}
const [x, y, width, height] = numbers as [number, number, number, number]

const side = Math.min(width, height)
const square = `${x + (width - side) / 2} ${y + (height - side) / 2} ${side} ${side}`

const resized = open
  .replace(/\s(?:width|height)="[^"]*"/g, '')
  .replace(/viewBox="[^"]*"/, `viewBox="${square}" width="${SIZE}" height="${SIZE}"`)

const svgText = clean.replace(open, resized)

writeFileSync('src/app/logo.svg', svgText)

const work = mkdtempSync(join(tmpdir(), 'chameleon-icon-'))
const svg = join(work, 'logo.svg')
writeFileSync(svg, svgText)

// qlmanage is the only SVG rasteriser guaranteed to be on a Mac.
execFileSync('qlmanage', ['-t', '-s', String(SIZE), '-o', work, svg], { stdio: 'ignore' })
copyFileSync(join(work, 'logo.svg.png'), 'src-tauri/icons/source.png')

console.log(`src-tauri/icons/source.png — ${SIZE}×${SIZE}, viewBox ${square}`)
console.log('now run: npx tauri icon src-tauri/icons/source.png')
