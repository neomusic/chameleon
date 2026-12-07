import { tryit, unique } from 'radash'
import type { Msg } from '@models/message'
import { KeySource, type ImportedKey, type Profile } from '@models/manifest'
import type { AgentKey } from '@models/keys'
import type { ImportResult } from '@models/import'
import type { GitConfigEntry, SshHostBlock } from '@models/git'
import { io } from './io'
import { listAgentKeys } from './onepassword'
import { parseGitConfig, parseSshConfig } from './parse'
import { contractHome, expandHome, paths } from './paths'
import { basename } from './pathutil'
import { readPublicKeyBlob } from './publicKey'

export const importFromSystem = async (): Promise<ImportResult> => {
  const notes: Msg[] = []
  const sshBlocks = parseSshConfig(await read(paths.sshConfig))
  const agentKeys = await listAgentKeys()

  const rules = readIncludeRules(await read(paths.gitconfig))
  if (rules.length === 0) {
    notes.push({ id: 'import.note.noIncludeIf', values: { path: contractHome(paths.gitconfig) } })
  }

  const groups: { id: string; file: string; folders: string[] }[] = []
  for (const rule of rules) {
    const id = /^ident-(.+)\.gitconfig$/.exec(basename(rule.path))?.[1]
    if (!id) {
      notes.push({ id: 'import.note.unexpectedInclude', values: { path: rule.path } })
      continue
    }
    const existing = groups.find((group) => group.id === id)
    if (existing) existing.folders.push(rule.folder)
    else groups.push({ id, file: rule.path, folders: [rule.folder] })
  }

  const keys: ImportedKey[] = []
  const profiles: Profile[] = []

  for (const group of groups) {
    const content = await read(expandHome(group.file))
    if (!content) {
      notes.push({ id: 'import.note.unreadableIdentFile', values: { file: group.file } })
      continue
    }

    const entries = parseGitConfig(content)
    const get = (section: string, key: string): string | undefined =>
      entries.find((entry) => entry.section === section && entry.key === key)?.value

    const aliasFromUrl = entries
      .map((entry) => /^url\.git@([^:]+):$/.exec(entry.section)?.[1])
      .find((alias): alias is string => alias !== undefined)

    const block = findHostBlock(sshBlocks, aliasFromUrl, get('user', 'signingkey'))
    if (!block) notes.push({ id: 'import.note.noHostBlock', values: { id: group.id } })

    const host = block?.options['hostname'] ?? hostFromInsteadOf(entries) ?? ''
    if (!host) notes.push({ id: 'import.note.noHost', values: { id: group.id } })

    const key = await importKey(block, agentKeys, keys)
    if (!key) notes.push({ id: 'import.note.noKey', values: { id: group.id } })

    const email = get('user', 'email') ?? ''
    if (!email) notes.push({ id: 'import.note.noEmail', values: { id: group.id } })

    profiles.push({
      id: group.id,
      name: get('user', 'name') ?? '',
      email,
      folders: group.folders,
      host,
      alias: aliasFromUrl ?? block?.patterns[0] ?? group.id,
      key: key?.label ?? null,
      signing: get('commit', 'gpgsign') === 'true',
      rewriteRemotes: aliasFromUrl !== undefined
    })
  }

  const aliases = new Set(profiles.map((profile) => profile.alias))
  return {
    manifest: { version: 1, keys, profiles, lockedHosts: findLockedHosts(sshBlocks, aliases) },
    notes
  }
}

interface IncludeRule {
  folder: string
  path: string
}

const readIncludeRules = (gitconfig: string): IncludeRule[] => {
  return parseGitConfig(gitconfig)
    .filter((entry) => entry.section.startsWith('includeIf.') && entry.key === 'path')
    .map((entry) => ({
      folder: entry.section.slice('includeIf.'.length).replace(/^gitdir(\/i)?:/, ''),
      path: entry.value
    }))
}

const findHostBlock = (
  blocks: SshHostBlock[],
  alias: string | undefined,
  signingKey: string | undefined
): SshHostBlock | undefined => {
  const byAlias = alias ? blocks.find((block) => block.patterns.includes(alias)) : undefined
  if (byAlias) return byAlias
  if (!signingKey) return undefined

  const wanted = contractHome(signingKey)
  return blocks.find((block) => {
    const file = block.options['identityfile']
    if (!file || file === 'none') return false
    return contractHome(file) === wanted || `${contractHome(file)}.pub` === wanted
  })
}

const hostFromInsteadOf = (entries: GitConfigEntry[]): string | undefined => {
  const value = entries.find((entry) => entry.key === 'insteadof')?.value
  return value ? /^(?:git@|ssh:\/\/git@)([^:/]+)/.exec(value)?.[1] : undefined
}

const importKey = async (
  block: SshHostBlock | undefined,
  agentKeys: AgentKey[],
  keys: ImportedKey[]
): Promise<ImportedKey | undefined> => {
  const file = block?.options['identityfile']
  if (!file || file === 'none') return undefined

  const existing = keys.find(
    (key) => key.publicKeyFile === contractHome(file) || key.privateKeyFile === contractHome(file)
  )
  if (existing) return existing

  const agentBacked = file.endsWith('.pub')
  const blob = await readPublicKeyBlob(agentBacked ? file : `${file}.pub`)
  const match = blob ? agentKeys.find((candidate) => candidate.blob === blob) : undefined

  const key: ImportedKey = agentBacked
    ? {
        label: match?.comment ?? basename(file).replace(/^id_|\.pub$/g, ''),
        source: KeySource.OnePassword,
        publicKeyFile: contractHome(file),
        ...(match ? { fingerprint: match.fingerprint } : {})
      }
    : {
        label: basename(file),
        source: KeySource.File,
        publicKeyFile: contractHome(`${file}.pub`),
        privateKeyFile: contractHome(file)
      }

  keys.push(key)
  return key
}

const findLockedHosts = (blocks: SshHostBlock[], aliases: Set<string>): string[] => {
  const locked = blocks
    .filter((block) => block.options['identityfile'] === 'none')
    .flatMap((block) => block.patterns)
    .filter((pattern) => !/[*?]/.test(pattern) && !aliases.has(pattern))
  return unique(locked)
}

const read = async (path: string): Promise<string> => {
  const [, content] = await tryit(() => io().readText(path))()
  return content ?? ''
}
