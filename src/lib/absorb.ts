// OpenSSH keeps the first matching Host block, git's [includeIf] keeps the
// last, so a block the app owns has to be removed from outside the managed
// region before that region is written, or the two would disagree silently.
export interface AbsorbResult {
  content: string
  absorbed: string[]
}

export const absorbSshBlocks = (content: string, owned: Set<string>): AbsorbResult => {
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

export const absorbIncludeIfSections = (content: string): AbsorbResult => {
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
  end: number
  body: string[]
  trailing: string[]
}

// A human-written line is never deleted: a trailing comment run documents
// what follows it, not the block being absorbed, so it's kept rather than
// dropped — when in doubt the file keeps a stale comment, not a lost one.
const consumeBody = (
  lines: string[],
  start: number,
  isBoundary: (line: string) => boolean
): ConsumedBody => {
  const body: string[] = []
  let index = start

  while (index < lines.length && !isBoundary(lines[index] ?? '')) {
    body.push(lines[index] ?? '')
    index += 1
  }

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

const stripComment = (line: string): string => {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}

const collapseBlankRuns = (lines: string[]): string[] => {
  const out: string[] = []
  for (const line of lines) {
    if (line.trim() === '' && out.length > 0 && (out[out.length - 1] ?? '').trim() === '') continue
    out.push(line)
  }
  return out
}
