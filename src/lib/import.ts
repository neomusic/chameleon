import type { ImportedKey, Manifest, Profile } from '@shared/manifest'
import type { AgentKey } from '@shared/types'
import { io } from './io'
import { listAgentKeys } from './onepassword'
import { parseGitConfig, parseSshConfig, type GitConfigEntry, type SshHostBlock } from './parse'
import { contractHome, expandHome, paths } from './paths'
import { basename } from './pathutil'
import { readPublicKeyBlob } from './publicKey'

export interface ImportResult {
  manifest: Manifest
  /** What had to be inferred, or could not be determined. */
  notes: string[]
}

/**
 * Builds a manifest from the config already on disk, so the app opens on the
 * real setup instead of an empty state.
 *
 * Reads the includeIf rules in ~/.gitconfig (folders and their precedence),
 * each ident-*.gitconfig (name, email, signing, alias) and ~/.ssh/config
 * (host, key, locked hosts).
 */
export async function importFromSystem(): Promise<ImportResult> {
  const notes: string[] = []
  const sshBlocks = parseSshConfig(await read(paths.sshConfig))
  const agentKeys = await listAgentKeys()

  const rules = readIncludeRules(await read(paths.gitconfig))
  if (rules.length === 0) notes.push(`no includeIf rules in ${contractHome(paths.gitconfig)}`)

  // Group folders by the ident file they point at, keeping first-seen order:
  // that order is the precedence git uses.
  const groups: { id: string; file: string; folders: string[] }[] = []
  for (const rule of rules) {
    const id = /^ident-(.+)\.gitconfig$/.exec(basename(rule.path))?.[1]
    if (!id) {
      notes.push(`ignored an include with an unexpected name: ${rule.path}`)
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
      notes.push(`${group.file} is referenced by ~/.gitconfig but could not be read`)
      continue
    }

    const entries = parseGitConfig(content)
    const get = (section: string, key: string): string | undefined =>
      entries.find((entry) => entry.section === section && entry.key === key)?.value

    const aliasFromUrl = entries
      .map((entry) => /^url\.git@([^:]+):$/.exec(entry.section)?.[1])
      .find((alias): alias is string => alias !== undefined)

    const block = findHostBlock(sshBlocks, aliasFromUrl, get('user', 'signingkey'))
    if (!block) notes.push(`"${group.id}" has no matching Host block in ~/.ssh/config`)

    const host = block?.options['hostname'] ?? hostFromInsteadOf(entries) ?? ''
    if (!host) notes.push(`"${group.id}" has no hostname yet`)

    const key = await importKey(block, agentKeys, keys)
    if (!key) notes.push(`"${group.id}" has no key: nothing authenticates to it`)

    const email = get('user', 'email') ?? ''
    if (!email) notes.push(`"${group.id}" has no commit email`)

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

function readIncludeRules(gitconfig: string): IncludeRule[] {
  return parseGitConfig(gitconfig)
    .filter((entry) => entry.section.startsWith('includeIf.') && entry.key === 'path')
    .map((entry) => ({
      folder: entry.section.slice('includeIf.'.length).replace(/^gitdir(\/i)?:/, ''),
      path: entry.value
    }))
}

/**
 * Finds the Host block for a profile: by alias when the ident file declares
 * one through insteadOf, otherwise by the key file, which is what ties a
 * hand-written block to its identity.
 */
function findHostBlock(
  blocks: SshHostBlock[],
  alias: string | undefined,
  signingKey: string | undefined
): SshHostBlock | undefined {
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

function hostFromInsteadOf(entries: GitConfigEntry[]): string | undefined {
  const value = entries.find((entry) => entry.key === 'insteadof')?.value
  return value ? /^(?:git@|ssh:\/\/git@)([^:/]+)/.exec(value)?.[1] : undefined
}

/**
 * Records the key a Host block uses, reusing an already-imported one when two
 * profiles share it. A 1Password key is recognised by matching the public key
 * material against the agent, which also recovers the item title.
 */
async function importKey(
  block: SshHostBlock | undefined,
  agentKeys: AgentKey[],
  keys: ImportedKey[]
): Promise<ImportedKey | undefined> {
  const file = block?.options['identityfile']
  if (!file || file === 'none') return undefined

  const existing = keys.find(
    (key) => key.publicKeyFile === contractHome(file) || key.privateKeyFile === contractHome(file)
  )
  if (existing) return existing

  // An IdentityFile pointing at a .pub is by definition agent-backed: a public
  // key alone cannot authenticate. Classifying on that rather than on whether
  // the agent happens to answer keeps the import stable when it does not.
  const agentBacked = file.endsWith('.pub')
  const blob = await readPublicKeyBlob(agentBacked ? file : `${file}.pub`)
  const match = blob ? agentKeys.find((candidate) => candidate.blob === blob) : undefined

  const key: ImportedKey = agentBacked
    ? {
        label: match?.comment ?? basename(file).replace(/^id_|\.pub$/g, ''),
        source: '1password',
        publicKeyFile: contractHome(file),
        ...(match ? { fingerprint: match.fingerprint } : {})
      }
    : {
        label: basename(file),
        source: 'file',
        publicKeyFile: contractHome(`${file}.pub`),
        privateKeyFile: contractHome(file)
      }

  keys.push(key)
  return key
}

/**
 * Hosts denied any implicit key. Wildcards are not locks, and neither are
 * profile aliases: an alias can legitimately carry `IdentityFile none` when
 * its key was removed, but it is not a canonical host.
 */
function findLockedHosts(blocks: SshHostBlock[], aliases: Set<string>): string[] {
  const locked = new Set<string>()
  for (const block of blocks) {
    if (block.options['identityfile'] !== 'none') continue
    for (const pattern of block.patterns) {
      if (!/[*?]/.test(pattern) && !aliases.has(pattern)) locked.add(pattern)
    }
  }
  return [...locked]
}

async function read(path: string): Promise<string> {
  try {
    return await io().readText(path)
  } catch {
    return ''
  }
}
