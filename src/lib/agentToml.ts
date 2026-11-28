import { io } from './io'
import { paths } from './paths'

/**
 * `~/.config/1Password/ssh/agent.toml` decides which vaults the SSH agent is
 * willing to serve. A key that seems missing is almost always a vault that was
 * never switched on — which is exactly what happened with the "work" vault
 * here, and is invisible from anywhere else.
 *
 * The file belongs to 1Password and ships with a long explanatory header, so
 * this does the smallest possible surgery: it appends or removes one
 * `[[ssh-keys]]` block and leaves every other byte alone. No markers, no
 * regeneration.
 */

export interface SshKeysEntry {
  vault?: string
  item?: string
}

export async function readAgentToml(): Promise<string> {
  try {
    return await io().readText(paths.agentToml)
  } catch {
    return ''
  }
}

/** The `[[ssh-keys]]` blocks, in file order. */
function parseEntries(content: string): SshKeysEntry[] {
  const entries: SshKeysEntry[] = []
  let current: SshKeysEntry | undefined

  for (const raw of content.split('\n')) {
    const line = stripComment(raw).trim()
    if (line === '') continue

    if (/^\[\[\s*ssh-keys\s*\]\]$/.test(line)) {
      current = {}
      entries.push(current)
      continue
    }
    if (/^\[/.test(line)) {
      current = undefined
      continue
    }
    if (!current) continue

    const match = /^(vault|item)\s*=\s*"(.*)"$/.exec(line)
    if (match?.[1] === 'vault') current.vault = match[2]
    if (match?.[1] === 'item') current.item = match[2]
  }

  return entries
}

export function enabledVaults(content: string): string[] {
  return [
    ...new Set(
      parseEntries(content)
        .map((entry) => entry.vault)
        .filter((vault): vault is string => vault !== undefined)
    )
  ]
}

/** Appends a vault block. Returns the content unchanged if already present. */
export function addVault(content: string, vault: string): string {
  if (enabledVaults(content).includes(vault)) return content
  const base = content.trimEnd()
  const block = [
    '',
    '',
    `# Added by Chameleon so the agent serves the keys in "${vault}".`,
    '[[ssh-keys]]',
    `vault = "${vault}"`
  ].join('\n')
  return `${base}${block}\n`
}

/**
 * Removes the block enabling a vault, along with a comment run directly above
 * it only when that comment is one we wrote — the same rule as everywhere
 * else: do not delete lines a human typed.
 */
export function removeVault(content: string, vault: string): string {
  const lines = content.split('\n')
  const kept: string[] = []

  let index = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''
    if (!/^\[\[\s*ssh-keys\s*\]\]$/.test(stripComment(line).trim())) {
      kept.push(line)
      index += 1
      continue
    }

    // Collect the block to find out whether it is the one being removed.
    const body: string[] = []
    let cursor = index + 1
    while (cursor < lines.length && !/^\s*\[/.test(stripComment(lines[cursor] ?? '').trim())) {
      body.push(lines[cursor] ?? '')
      cursor += 1
    }

    const names = body
      .map((row) => /^vault\s*=\s*"(.*)"$/.exec(stripComment(row).trim())?.[1])
      .filter((name): name is string => name !== undefined)

    if (!names.includes(vault)) {
      kept.push(line)
      index += 1
      continue
    }

    while (kept.length > 0 && (kept[kept.length - 1] ?? '').startsWith('# Added by Chameleon')) {
      kept.pop()
    }
    while (kept.length > 0 && (kept[kept.length - 1] ?? '').trim() === '') kept.pop()

    index = cursor
    kept.push('')
  }

  return `${kept.join('\n').trimEnd()}\n`
}

function stripComment(line: string): string {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}
