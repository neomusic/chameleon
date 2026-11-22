import { MARKER_BEGIN, MARKER_END } from './paths'

export interface SpliceResult {
  content: string
  /** true when the file already had a managed region that we replaced. */
  replaced: boolean
}

/**
 * Puts `block` inside the managed markers of `original`, leaving every other
 * byte of the file untouched.
 *
 * Append position matters for ~/.ssh/config: OpenSSH applies the *first*
 * value it finds for most keywords, and the OrbStack include must stay at the
 * very top. So a brand new region is inserted before the first `Host *` block
 * if there is one -- otherwise the catch-all would shadow our aliases -- and
 * appended at the end when there is not.
 */
export function spliceManagedRegion(original: string, block: string): SpliceResult {
  const body = block.trimEnd()
  const region = `${MARKER_BEGIN}\n${body}\n${MARKER_END}`

  const begin = original.indexOf(MARKER_BEGIN)
  const end = original.indexOf(MARKER_END)

  if (begin !== -1 && end !== -1 && end > begin) {
    const before = original.slice(0, begin)
    const after = original.slice(end + MARKER_END.length)
    return { content: `${before}${region}${after}`, replaced: true }
  }

  if (begin !== -1 || end !== -1) {
    throw new Error(
      'the managed markers in this file are unbalanced: fix or remove them before continuing'
    )
  }

  const anchor = findCatchAllHost(original)
  if (anchor !== -1) {
    const before = original.slice(0, anchor).trimEnd()
    const after = original.slice(anchor)
    return { content: `${before}\n\n${region}\n\n${after}`, replaced: false }
  }

  const base = original.trimEnd()
  return { content: base ? `${base}\n\n${region}\n` : `${region}\n`, replaced: false }
}

export interface RegionSplit {
  /** Everything before the begin marker. */
  head: string
  /** Everything after the end marker. */
  tail: string
  hadRegion: boolean
}

/**
 * Splits a file around its managed region.
 *
 * Needed because absorption must only ever look at the parts of the file the
 * user owns. Running it across the managed region as well is what made a
 * second apply keep nudging blank lines around: the generated blocks were
 * being absorbed and re-emitted, and the whitespace around them drifted each
 * time.
 */
export function splitAroundRegion(original: string): RegionSplit {
  const begin = original.indexOf(MARKER_BEGIN)
  const end = original.indexOf(MARKER_END)
  if (begin === -1 || end === -1 || end < begin) {
    return { head: original, tail: '', hadRegion: false }
  }
  return {
    head: original.slice(0, begin),
    tail: original.slice(end + MARKER_END.length),
    hadRegion: true
  }
}

/** Reassembles head + region + tail with exactly one blank line between them. */
export function assembleAroundRegion(head: string, block: string, tail: string): string {
  const region = `${MARKER_BEGIN}\n${block.trimEnd()}\n${MARKER_END}`
  const top = head.trimEnd()
  const bottom = tail.replace(/^\s*\n/, '').trimEnd()

  const parts = [top, region, bottom].filter((part) => part !== '')
  return `${parts.join('\n\n')}\n`
}

/** Index of the line starting the `Host *` block, or -1. */
function findCatchAllHost(content: string): number {
  const lines = content.split('\n')
  let offset = 0
  for (const line of lines) {
    if (/^\s*Host\s+(.*\s)?\*(\s|$)/i.test(line)) return offset
    offset += line.length + 1
  }
  return -1
}
