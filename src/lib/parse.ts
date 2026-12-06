export interface GitConfigEntry {
  section: string
  key: string
  value: string
}

export const parseGitConfig = (content: string): GitConfigEntry[] => {
  const entries: GitConfigEntry[] = []
  let section = ''

  for (const raw of content.split('\n')) {
    const line = stripComment(raw).trim()
    if (!line) continue

    const header = /^\[([^\]]+)\]$/.exec(line)
    if (header?.[1]) {
      section = parseSectionHeader(header[1])
      continue
    }

    const index = line.indexOf('=')
    if (index === -1) continue
    const key = line.slice(0, index).trim().toLowerCase()
    const value = line.slice(index + 1).trim()
    if (key) entries.push({ section, key, value })
  }

  return entries
}

const parseSectionHeader = (header: string): string => {
  const quoted = /^(\S+)\s+"(.*)"$/.exec(header.trim())
  if (quoted?.[1] !== undefined && quoted[2] !== undefined) {
    return `${quoted[1]}.${quoted[2]}`
  }
  return header.trim().toLowerCase()
}

export interface SshHostBlock {
  patterns: string[]
  options: Record<string, string>
}

export const parseSshConfig = (content: string): SshHostBlock[] => {
  const blocks: SshHostBlock[] = []
  let current: SshHostBlock | undefined

  for (const raw of content.split('\n')) {
    const line = stripComment(raw).trim()
    if (!line) continue

    const match = /^(\S+)\s+(.*)$/.exec(line)
    if (!match?.[1] || match[2] === undefined) continue
    const keyword = match[1].toLowerCase()
    const value = match[2].trim()

    if (keyword === 'host') {
      current = { patterns: value.split(/\s+/).filter(Boolean), options: {} }
      blocks.push(current)
      continue
    }
    if (!current) continue
    if (!(keyword in current.options)) {
      current.options[keyword] = unquote(value)
    }
  }

  return blocks
}

const stripComment = (line: string): string => {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}

const unquote = (value: string): string => {
  return value.replace(/^"(.*)"$/, '$1')
}
