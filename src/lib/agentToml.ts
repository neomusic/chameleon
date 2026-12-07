import { tryit, unique } from 'radash'
import type { SshKeysEntry } from '@models/onepassword'
import { io } from './io'
import { paths } from './paths'

export const readAgentToml = async (): Promise<string> => {
  const [, content] = await tryit(() => io().readText(paths.agentToml))()
  return content ?? ''
}

const parseEntries = (content: string): SshKeysEntry[] => {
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

export const enabledVaults = (content: string): string[] => {
  return unique(
    parseEntries(content)
      .map((entry) => entry.vault)
      .filter((vault): vault is string => vault !== undefined)
  )
}

export const addVault = (content: string, vault: string): string => {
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

export const removeVault = (content: string, vault: string): string => {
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

const stripComment = (line: string): string => {
  const index = line.indexOf('#')
  return index === -1 ? line : line.slice(0, index)
}
