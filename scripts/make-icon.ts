/**
 * Turns new_logo.svg into the app icon.
 *
 * Two things have to happen first. The exported file carries a C2PA metadata
 * blob that is larger than the artwork itself, and its canvas is 680×552 with
 * the drawing sitting off-centre — an icon needs a square crop around the
 * artwork, not around the canvas. The crop below was measured from a render
 * rather than read off the markup, because the shapes are inside transformed
 * groups and their own coordinates say nothing about where they land.
 *
 *   npm run icon
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Measured bounds of the drawing: 460×460 at (110, 46), plus 10% breathing room. */
const SQUARE_VIEWBOX = '87 23 505 505'

const source = readFileSync('new_logo.svg', 'utf8')

const clean = source
  .replace(/<metadata>[\s\S]*?<\/metadata>/, '')
  .replace('viewBox="0 0 680 552"', `viewBox="${SQUARE_VIEWBOX}"`)
  .replace('width="100%"', 'width="1024" height="1024"')

writeFileSync('src/app/logo.svg', clean)

const work = mkdtempSync(join(tmpdir(), 'chameleon-icon-'))
const svg = join(work, 'logo.svg')
writeFileSync(svg, clean)

// qlmanage is the only SVG rasteriser guaranteed to be on a Mac.
execFileSync('qlmanage', ['-t', '-s', '1024', '-o', work, svg], { stdio: 'ignore' })
copyFileSync(join(work, 'logo.svg.png'), 'src-tauri/icons/source.png')

console.log('src-tauri/icons/source.png — 1024×1024 from new_logo.svg')
console.log('now run: npx tauri icon src-tauri/icons/source.png')
