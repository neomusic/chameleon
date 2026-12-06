import { LocalizedError } from '@shared/message'
import { MARKER_BEGIN, MARKER_END } from './paths'

export interface SpliceResult {
  content: string
  replaced: boolean
}

// OpenSSH applies the first value it finds, so a new region goes before the
// first `Host *` block if one exists, not appended at the end.
export const spliceManagedRegion = (original: string, block: string): SpliceResult => {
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
    throw new LocalizedError(
      { id: 'error.managedRegion.unbalanced' },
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
  head: string
  tail: string
  hadRegion: boolean
}

// Absorption must only look at the parts of the file the user owns; running
// it across the managed region too drifted blank lines on every second apply.
export const splitAroundRegion = (original: string): RegionSplit => {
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

export const assembleAroundRegion = (head: string, block: string, tail: string): string => {
  const region = `${MARKER_BEGIN}\n${block.trimEnd()}\n${MARKER_END}`
  const top = head.trimEnd()
  const bottom = tail.replace(/^\s*\n/, '').trimEnd()

  const parts = [top, region, bottom].filter((part) => part !== '')
  return `${parts.join('\n\n')}\n`
}

const findCatchAllHost = (content: string): number => {
  const lines = content.split('\n')
  let offset = 0
  for (const line of lines) {
    if (/^\s*Host\s+(.*\s)?\*(\s|$)/i.test(line)) return offset
    offset += line.length + 1
  }
  return -1
}
