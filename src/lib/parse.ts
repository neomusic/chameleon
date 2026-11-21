/**
 * Minimal parsers for the two config dialects involved. Deliberately small:
 * they only need to read back what this app and its CLI write, plus whatever a
 * human put there by hand.
 */

export interface GitConfigEntry {
  /** "user", "gpg.ssh", 'url.git@github-personal:', 'includeIf.gitdir/i:~/' */
  section: string
  key: string
  value: string
}

/**
 * Parses git config syntax: `[section "subsection"]` headers and `key = value`
 * lines. Comments are stripped, but note that git itself treats a `#` inside a
 * value as a comment too, so this matches its behaviour closely enough for the
 * keys we care about.
 */
export function parseGitConfig(content: string): GitConfigEntry[] {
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

/** `url "git@x:"` -> `url.git@x:` ; `includeIf "gitdir/i:~/"` -> `includeIf.gitdir/i:~/` */
function parseSectionHeader(header: string): string {
  const quoted = /^(\S+)\s+"(.*)"$/.exec(header.trim())
  if (quoted?.[1] !== undefined && quoted[2] !== undefined) {
    return `${quoted[1]}.${quoted[2]}`
  }
  return header.trim().toLowerCase()
}

export interface SshHostBlock {
  /** Patterns on the `Host` line, e.g. ["github.com", "gitlab.com"]. */
  patterns: string[]
  /** Lowercased keyword -> value, first occurrence wins as in OpenSSH. */
  options: Record<string, string>
}

/** Parses ssh_config into Host blocks. `Include` directives are not followed. */
export function parseSshConfig(content: string): SshHostBlock[] {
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

function stripComment(line: string): string {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}

function unquote(value: string): string {
  return value.replace(/^"(.*)"$/, '$1')
}
