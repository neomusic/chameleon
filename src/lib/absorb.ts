/**
 * One-time migration from hand-written config to managed config.
 *
 * The first apply cannot simply append its region: OpenSSH applies the *first*
 * matching `Host` block, so a hand-written `Host github-personal` left above
 * the managed region would win and the generated one would be dead config --
 * with the file now carrying two blocks for the same alias. Same story for
 * duplicated `[includeIf]` sections in ~/.gitconfig, where instead the *last*
 * match wins, so a stale one below the region would silently take over.
 *
 * So blocks the app owns are removed from outside the region before the region
 * is written. Only blocks that are entirely ours are touched, and the result
 * is always shown as a diff before anything is written.
 *
 * Comments a human wrote are never removed. A comment run trailing a block is
 * kept when it leads into the next block, because that is what it documents;
 * one sitting between options belongs to the block and goes with it. Deleting
 * a line a human wrote is not a thing this app gets to do, so when in doubt the
 * line stays and the file ends up with a stale comment rather than a lost one.
 */

export interface AbsorbResult {
  content: string
  /** Human-readable list of what was removed, for the UI. */
  absorbed: string[]
}

/** Removes `Host` blocks whose patterns are all owned by the manifest. */
export function absorbSshBlocks(content: string, owned: Set<string>): AbsorbResult {
  const lines = content.split('\n')
  const kept: string[] = []
  const absorbed: string[] = []

  const isBoundary = (line: string): boolean => /^\s*(Host|Match)\s+/i.test(stripComment(line))

  let index = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''
    const hostMatch = /^\s*Host\s+(.+?)\s*$/i.exec(stripComment(line))

    if (!hostMatch?.[1]) {
      kept.push(line)
      index += 1
      continue
    }

    const patterns = hostMatch[1].split(/\s+/).filter(Boolean)
    if (patterns.length === 0 || !patterns.every((pattern) => owned.has(pattern))) {
      kept.push(line)
      index += 1
      continue
    }

    absorbed.push(`Host ${patterns.join(' ')}`)
    const { end, trailing } = consumeBody(lines, index + 1, isBoundary)
    index = end
    if (kept.length > 0 && (kept[kept.length - 1] ?? '').trim() !== '') kept.push('')
    kept.push(...trailing)
  }

  return { content: collapseBlankRuns(kept).join('\n'), absorbed }
}

/** Removes `[includeIf "gitdir…"]` sections pointing at an ident-*.gitconfig. */
export function absorbIncludeIfSections(content: string): AbsorbResult {
  const lines = content.split('\n')
  const kept: string[] = []
  const absorbed: string[] = []

  const isBoundary = (line: string): boolean => /^\s*\[/.test(stripComment(line))

  let index = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''
    const header = /^\s*\[includeIf\s+"(gitdir(?:\/i)?:[^"]*)"\]\s*$/i.exec(stripComment(line))

    if (!header?.[1]) {
      kept.push(line)
      index += 1
      continue
    }

    const { end, trailing, body } = consumeBody(lines, index + 1, isBoundary)
    const isOurs = body.some((row) => /ident-[^/\\]*\.gitconfig\s*$/.test(stripComment(row).trim()))

    if (!isOurs) {
      kept.push(line)
      index += 1
      continue
    }

    absorbed.push(`[includeIf "${header[1]}"]`)
    index = end
    if (kept.length > 0 && (kept[kept.length - 1] ?? '').trim() !== '') kept.push('')
    kept.push(...trailing)
  }

  return { content: collapseBlankRuns(kept).join('\n'), absorbed }
}

interface ConsumedBody {
  /** Index of the first line after the block. */
  end: number
  /** Lines that belong to the block and are dropped with it. */
  body: string[]
  /** Trailing comment run that documents whatever comes next: kept. */
  trailing: string[]
}

/**
 * Walks a block's body up to the next boundary, then hands back the trailing
 * comment run separately: a comment run immediately before the next boundary
 * (or before end of file) documents what follows, not what precedes it.
 */
function consumeBody(
  lines: string[],
  start: number,
  isBoundary: (line: string) => boolean
): ConsumedBody {
  const body: string[] = []
  let index = start

  while (index < lines.length && !isBoundary(lines[index] ?? '')) {
    body.push(lines[index] ?? '')
    index += 1
  }

  // Peel off the trailing run of column-0 comments and blank lines.
  let cut = body.length
  while (cut > 0) {
    const candidate = body[cut - 1] ?? ''
    const isTopLevelComment = candidate.startsWith('#')
    if (isTopLevelComment || candidate.trim() === '') cut -= 1
    else break
  }

  const trailing = body
    .slice(cut)
    .filter((row) => row.startsWith('#') || row.trim() === '')
    .filter((row) => row.trim() !== '' || false)

  return { end: index, body: body.slice(0, cut), trailing }
}

function stripComment(line: string): string {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}

function collapseBlankRuns(lines: string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    if (line.trim() === '' && out.length > 0 && (out[out.length - 1] ?? '').trim() === '') continue
    out.push(line)
  }
  return out
}
