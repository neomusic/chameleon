import { findKey, resolveProfile, type Manifest, type Profile } from '@shared/manifest'
import type { Check, CheckStatus } from '@shared/types'
import { enabledVaults, readAgentToml } from './agentToml'
import { io } from './io'
import { listAgentKeys, listDiskKeys } from './onepassword'
import { contractHome, expandHome, paths } from './paths'
import { joinPath } from './pathutil'
import { readPublicKeyBlob } from './publicKey'

/**
 * Every check replaces something that otherwise has to be remembered and typed
 * by hand, and each one corresponds to a problem that actually bit here.
 *
 * All read-only.
 */
export async function runChecks(manifest: Manifest): Promise<Check[]> {
  const checks: Check[] = []
  const accounts = new Map<string, string>()

  for (const profile of manifest.profiles) {
    const auth = await checkAlias(manifest, profile)
    checks.push(auth.check)
    if (auth.account) accounts.set(profile.id, auth.account)
    checks.push(await checkSingleKeyOffered(profile))
  }

  for (const host of manifest.lockedHosts) checks.push(await checkHostLocked(host))

  for (const profile of manifest.profiles) {
    const account = accounts.get(profile.id)
    if (account) checks.push(...(await checkKeyRegistered(manifest, profile, account)))
  }

  checks.push(...(await checkAgentServesKeys(manifest)))
  checks.push(...(await checkFolderResolution(manifest)))
  checks.push(await checkTowerProfiles())
  checks.push(await checkPrivateKeysOnDisk())

  return checks
}

function make(
  id: string,
  title: string,
  status: CheckStatus,
  detail: string,
  extra: { fix?: string; profileId?: string } = {}
): Check {
  return {
    id,
    title,
    status,
    detail,
    ...(extra.fix ? { fix: extra.fix } : {}),
    ...(extra.profileId ? { profileId: extra.profileId } : {})
  }
}

async function checkAlias(
  manifest: Manifest,
  profile: Profile
): Promise<{ check: Check; account?: string }> {
  const id = `alias:${profile.id}`
  const title = 'Alias authenticates'

  if (!findKey(manifest, profile.key)) {
    return {
      check: make(id, title, 'warn', 'no key assigned, so nothing can authenticate', {
        profileId: profile.id,
        fix: 'Assign a key, or leave it like this if the account is parked.'
      })
    }
  }
  if (!profile.host) {
    return {
      check: make(id, title, 'warn', 'no hostname set, so the alias cannot resolve', {
        profileId: profile.id,
        fix: 'Set the host for this rule.'
      })
    }
  }

  const result = await io().run('ssh', ['-o', 'ConnectTimeout=10', '-T', `git@${profile.alias}`], {
    timeoutMs: 25_000
  })
  const output = `${result.stdout}\n${result.stderr}`.trim()
  const account = parseAccount(output)

  if (account) {
    return {
      check: make(id, title, 'ok', `authenticated as ${account}`, { profileId: profile.id }),
      account
    }
  }
  if (/Permission denied/i.test(output)) {
    return {
      check: make(id, title, 'fail', 'Permission denied (publickey)', {
        profileId: profile.id,
        fix: 'The key is probably no longer registered on that account.'
      })
    }
  }
  // A killed process leaves nothing behind, so a timeout has to be reported as
  // itself: calling it a failure would blame the config for a flaky network.
  return {
    check: make(
      id,
      title,
      'skip',
      result.timedOut ? 'the server did not answer in time' : 'no output from ssh',
      { profileId: profile.id }
    )
  }
}

/** `IdentitiesOnly` really in force: exactly one key may be offered. */
async function checkSingleKeyOffered(profile: Profile): Promise<Check> {
  const result = await io().run('ssh', ['-G', profile.alias], { timeoutMs: 8_000 })
  const lines = result.stdout.split('\n')
  const files = lines.filter((line) => line.startsWith('identityfile ')).map((l) => l.slice(13))
  const only = lines.find((line) => line.startsWith('identitiesonly '))?.endsWith('yes') ?? false

  const id = `identities-only:${profile.id}`
  const title = 'Offers one key only'

  if (!only) {
    return make(id, title, 'fail', 'IdentitiesOnly is off: the agent will offer every key it has', {
      profileId: profile.id,
      fix: 'Apply the pending changes to regenerate the ssh config.'
    })
  }
  if (files.length !== 1) {
    return make(id, title, 'warn', `${files.length} identity files configured`, {
      profileId: profile.id
    })
  }
  return make(id, title, 'ok', `${files[0] ?? ''}, IdentitiesOnly yes`, { profileId: profile.id })
}

async function checkHostLocked(host: string): Promise<Check> {
  const result = await io().run('ssh', ['-o', 'ConnectTimeout=10', '-T', `git@${host}`], {
    timeoutMs: 25_000
  })
  const output = `${result.stdout}\n${result.stderr}`
  const id = `locked:${host}`
  const title = `${host} refuses canonical URLs`

  if (/Permission denied/i.test(output)) {
    return make(id, title, 'ok', 'Permission denied (publickey), as intended')
  }
  if (result.timedOut || output.trim() === '') {
    return make(id, title, 'skip', 'the server did not answer in time')
  }

  const account = parseAccount(output)
  return make(
    id,
    title,
    'fail',
    account
      ? `authenticated as ${account}: a key is still being offered implicitly`
      : 'did not refuse as expected',
    { fix: 'Check the lock block has IdentityFile none and IdentitiesOnly yes.' }
  )
}

/**
 * Registered on the server for authentication *and* for signing? Two separate
 * lists on GitHub, and a key registered only for auth makes signed commits
 * show as Unverified — invisible locally.
 */
async function checkKeyRegistered(
  manifest: Manifest,
  profile: Profile,
  account: string
): Promise<Check[]> {
  const blob = await readPublicKeyBlob(findKey(manifest, profile.key)?.publicKeyFile)
  if (!blob || !profile.host.endsWith('github.com')) return []

  const user = account.replace(/^@/, '')
  const authKeys = await io().fetchText(`https://github.com/${user}.keys`)
  const signing = await io().fetchText(`https://api.github.com/users/${user}/ssh_signing_keys`)
  const signingOk = signing?.includes(blob) ?? false

  return [
    make(
      `auth-key:${profile.id}`,
      'Key registered for authentication',
      authKeys === undefined ? 'skip' : authKeys.includes(blob) ? 'ok' : 'fail',
      authKeys === undefined
        ? 'could not reach github.com'
        : authKeys.includes(blob)
          ? `listed on github.com/${user}.keys`
          : 'not listed among the account keys',
      { profileId: profile.id }
    ),
    make(
      `signing-key:${profile.id}`,
      'Key registered for signing',
      signing === undefined ? 'skip' : signingOk ? 'ok' : profile.signing ? 'fail' : 'warn',
      signing === undefined
        ? 'could not reach the GitHub API'
        : signingOk
          ? 'listed among the signing keys'
          : 'not a signing key: signed commits will show as Unverified',
      {
        profileId: profile.id,
        ...(signingOk
          ? {}
          : {
              fix: 'GitHub → Settings → SSH and GPG keys → New SSH key, type "Signing Key". The same key has to be added a second time.'
            })
      }
    )
  ]
}

/**
 * Is each 1Password key actually being served? The agent only serves vaults
 * listed in agent.toml, so a key that exists and is referenced correctly can
 * still never be offered — a failure whose only symptom is an unexplained
 * "Permission denied".
 */
async function checkAgentServesKeys(manifest: Manifest): Promise<Check[]> {
  const used = manifest.profiles
    .map((profile) => ({ profile, key: findKey(manifest, profile.key) }))
    .filter((pair) => pair.key?.source === '1password')
  if (used.length === 0) return []

  const served = new Set((await listAgentKeys()).map((key) => key.blob))
  const vaults = enabledVaults(await readAgentToml())

  const checks: Check[] = []
  for (const { profile, key } of used) {
    const id = `agent-serves:${profile.id}`
    const title = 'Key is served by the agent'
    const blob = await readPublicKeyBlob(key?.publicKeyFile)

    if (!blob) {
      checks.push(
        make(id, title, 'fail', `${key?.publicKeyFile} cannot be read`, {
          profileId: profile.id,
          fix: 'Export the public key from 1Password to that path.'
        })
      )
      continue
    }
    checks.push(
      served.has(blob)
        ? make(id, title, 'ok', 'the agent is offering this key', { profileId: profile.id })
        : make(
            id,
            title,
            'fail',
            `not offered (vaults enabled: ${vaults.join(', ') || 'none'})`,
            {
              profileId: profile.id,
              fix: key?.vault
                ? `Enable the "${key.vault}" vault from the Keys tab.`
                : 'Enable the vault holding this item from the Keys tab.'
            }
          )
    )
  }
  return checks
}

/**
 * What each folder resolves to, asked of system git *and* of the git Tower
 * ships. If they disagree, the GUI is committing as someone else.
 */
async function checkFolderResolution(manifest: Manifest): Promise<Check[]> {
  const towerAvailable = await io().exists(paths.towerGit)
  const checks: Check[] = []

  for (const profile of manifest.profiles) {
    const id = `resolve:${profile.id}`
    const title = 'Folder resolves to this rule'

    // includeIf only applies inside a repository: asking git in a plain
    // directory returns nothing, which would look like a broken config.
    const dir = await findProbeRepo(manifest, profile)
    if (!dir) {
      checks.push(
        make(id, title, 'skip', 'no repository here yet, nothing to probe', {
          profileId: profile.id
        })
      )
      continue
    }

    const system = await gitEmailIn('git', dir)
    if (system !== profile.email) {
      checks.push(
        make(
          id,
          title,
          'fail',
          `git reports "${system}" in ${contractHome(dir)}, expected "${profile.email}"`,
          { profileId: profile.id, fix: 'Check no later rule also matches this folder.' }
        )
      )
      continue
    }

    const tower = towerAvailable ? await gitEmailIn(paths.towerGit, dir) : system
    checks.push(
      tower === system
        ? make(id, title, 'ok', `${system} in ${contractHome(dir)}`, { profileId: profile.id })
        : make(id, title, 'fail', `git says "${system}" but Tower's git says "${tower}"`, {
            profileId: profile.id,
            fix: "Tower would commit as someone else: check its Git User Profiles."
          })
    )
  }

  return checks
}

/** A repo that really belongs to this rule, to probe how git resolves it. */
async function findProbeRepo(manifest: Manifest, profile: Profile): Promise<string | undefined> {
  for (const folder of profile.folders) {
    for (const candidate of await findRepos(expandHome(folder), 3)) {
      if (resolveProfile(manifest, contractHome(candidate))?.id === profile.id) return candidate
    }
  }
  return undefined
}

const SKIP_DIRS = new Set(['node_modules', 'Library', 'Applications', 'OrbStack', 'vendor'])

async function findRepos(root: string, maxDepth: number): Promise<string[]> {
  let frontier = [root]

  for (let depth = 0; depth <= maxDepth && frontier.length > 0; depth += 1) {
    const found: string[] = []
    const next: string[] = []

    for (const dir of frontier) {
      if (await io().exists(joinPath(dir, '.git'))) {
        found.push(dir)
        continue
      }
      try {
        for (const entry of await io().readDir(dir)) {
          if (!entry.isDirectory || entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
          next.push(joinPath(dir, entry.name))
        }
      } catch {
        continue
      }
    }

    if (found.length > 0) return found
    frontier = next
  }

  return []
}

/** A Tower profile assigned to a repo overrides includeIf entirely. */
async function checkTowerProfiles(): Promise<Check> {
  const id = 'tower:profiles'
  const title = 'No Tower profile overriding git'

  if (!(await io().exists(paths.towerProfiles))) {
    return make(id, title, 'skip', 'Tower is not installed, or has no profiles')
  }

  const result = await io().run('plutil', ['-convert', 'json', '-o', '-', paths.towerProfiles], {
    timeoutMs: 8_000
  })
  if (result.code !== 0) return make(id, title, 'skip', 'could not read the profiles file')

  try {
    const profiles = JSON.parse(result.stdout) as { title?: string; email?: string }[]
    if (profiles.length === 0) return make(id, title, 'ok', 'no user profiles defined')
    return make(
      id,
      title,
      'warn',
      `${profiles.length} profile(s): ${profiles.map((p) => `${p.title ?? '?'} <${p.email ?? '?'}>`).join(', ')}`,
      {
        fix: 'Harmless unless assigned to a repo. In Tower, check each repo uses the repository/global git config.'
      }
    )
  } catch {
    return make(id, title, 'skip', 'unexpected profiles format')
  }
}

async function checkPrivateKeysOnDisk(): Promise<Check> {
  const id = 'keys:on-disk'
  const title = 'No private keys on disk'
  const privates = (await listDiskKeys()).filter((key) => key.isPrivate)

  if (privates.length === 0) return make(id, title, 'ok', '~/.ssh holds public keys only')
  return make(id, title, 'warn', privates.map((key) => key.path).join(', '), {
    fix: 'Import them into 1Password and delete the files. Deleting locally does not revoke them.'
  })
}

/** "Hi neomusic!" / "Welcome to GitLab, @giuseppe.aremare!" */
function parseAccount(output: string): string | undefined {
  return (
    /Welcome to GitLab,\s*@?([^!]+)!/i.exec(output)?.[1]?.trim() ??
    /\bHi\s+([^!]+)!/i.exec(output)?.[1]?.trim()
  )
}

async function gitEmailIn(gitBinary: string, dir: string): Promise<string> {
  const result = await io().run(gitBinary, ['-C', dir, 'config', 'user.email'], { timeoutMs: 8_000 })
  return result.stdout.trim()
}
