/**
 * Turns new_logo.svg into the app icon, and into the mark the README shows.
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
 * The icon itself is left square: macOS rounds it with its own mask, and
 * rounding it here too would round it twice. The README has no such mask, so
 * that copy is cut to the same shape by hand.
 *
 *   npm run icon
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

/**
 * The same mark with the corners cut, for anywhere the system is not going to
 * do it for us. The radius is the one macOS uses, 22.37% of the side, so the
 * README and the Dock show the same shape.
 */
const rounded = svgText.replace(
  resized,
  `${resized}<defs><clipPath id="logo-rounded"><rect x="${x + (width - side) / 2}" y="${
    y + (height - side) / 2
  }" width="${side}" height="${side}" rx="${(side * 0.2237).toFixed(2)}"/></clipPath></defs>` +
    '<g clip-path="url(#logo-rounded)">'
)

writeFileSync('docs/logo.svg', rounded.replace(/<\/svg>\s*$/, '</g></svg>'))

const work = mkdtempSync(join(tmpdir(), 'chameleon-icon-'))
const svg = join(work, 'logo.svg')
writeFileSync(svg, svgText)

// qlmanage is the only SVG rasteriser guaranteed to be on a Mac.
execFileSync('qlmanage', ['-t', '-s', String(SIZE), '-o', work, svg], { stdio: 'ignore' })
copyFileSync(join(work, 'logo.svg.png'), 'src-tauri/icons/source.png')

execFileSync('node_modules/.bin/tauri', ['icon', 'src-tauri/icons/source.png'], {
  stdio: 'ignore'
})

/* `tauri icon` writes every platform it knows and has no way to ask for
   fewer. This app is desktop only, so the phone sets go straight back out. */
for (const mobile of ['android', 'ios']) {
  rmSync(join('src-tauri/icons', mobile), { recursive: true, force: true })
}

console.log(`src-tauri/icons — from new_logo.svg, viewBox ${square}`)
console.log('docs/logo.svg — same mark, corners cut for the README')
