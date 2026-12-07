import { shake, tryit } from 'radash'
import { SKIP_DIRS } from '@config/diagnostics'
import { SSH_AUTH_CHECK_TIMEOUT_MS, SSH_QUICK_CHECK_TIMEOUT_MS } from '@config/timeouts'
import { findKey, resolveProfile } from '@shared/manifest'
import type { Msg } from '@models/message'
import { KeySource, type Manifest, type Profile } from '@models/manifest'
import { CheckStatus, type Check } from '@models/checks'
import { enabledVaults, readAgentToml } from './agentToml'
import { io } from './io'
import { listAgentKeys, listDiskKeys } from './onepassword'
import { contractHome, expandHome, paths } from './paths'
import { joinPath } from './pathutil'
import { readPublicKeyBlob } from './publicKey'

export const runChecks = async (manifest: Manifest): Promise<Check[]> => {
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

const make = (
  id: string,
  title: Msg,
  status: CheckStatus,
  detail: Msg,
  extra: { fix?: Msg; profileId?: string } = {}
): Check => {
  return shake<'fix' | 'profileId', Check>({
    id,
    title,
    status,
    detail,
    fix: extra.fix,
    profileId: extra.profileId
  })
}

const checkAlias = async (
  manifest: Manifest,
  profile: Profile
): Promise<{ check: Check; account?: string }> => {
  const id = `alias:${profile.id}`
  const title: Msg = { id: 'check.alias.title' }

  if (!findKey(manifest, profile.key)) {
    return {
      check: make(id, title, CheckStatus.Warn, { id: 'check.alias.noKey.detail' }, {
        profileId: profile.id,
        fix: { id: 'check.alias.noKey.fix' }
      })
    }
  }
  if (!profile.host) {
    return {
      check: make(id, title, CheckStatus.Warn, { id: 'check.alias.noHost.detail' }, {
        profileId: profile.id,
        fix: { id: 'check.alias.noHost.fix' }
      })
    }
  }

  const result = await io().run('ssh', ['-o', 'ConnectTimeout=10', '-T', `git@${profile.alias}`], {
    timeoutMs: SSH_AUTH_CHECK_TIMEOUT_MS
  })
  const output = `${result.stdout}\n${result.stderr}`.trim()
  const account = parseAccount(output)

  if (account) {
    return {
      check: make(id, title, CheckStatus.Ok, { id: 'check.alias.authenticated.detail', values: { account } }, {
        profileId: profile.id
      }),
      account
    }
  }
  if (/Permission denied/i.test(output)) {
    return {
      check: make(id, title, CheckStatus.Fail, { id: 'check.permissionDenied.detail' }, {
        profileId: profile.id,
        fix: { id: 'check.alias.permissionDenied.fix' }
      })
    }
  }
  return {
    check: make(
      id,
      title,
      CheckStatus.Skip,
      result.timedOut ? { id: 'check.timeout.detail' } : { id: 'check.alias.noOutput.detail' },
      { profileId: profile.id }
    )
  }
}

const checkSingleKeyOffered = async (profile: Profile): Promise<Check> => {
  const result = await io().run('ssh', ['-G', profile.alias], { timeoutMs: SSH_QUICK_CHECK_TIMEOUT_MS })
  const lines = result.stdout.split('\n')
  const files = lines.filter((line) => line.startsWith('identityfile ')).map((l) => l.slice(13))
  const only = lines.find((line) => line.startsWith('identitiesonly '))?.endsWith('yes') ?? false

  const id = `identities-only:${profile.id}`
  const title: Msg = { id: 'check.identitiesOnly.title' }

  if (!only) {
    return make(id, title, CheckStatus.Fail, { id: 'check.identitiesOnly.off.detail' }, {
      profileId: profile.id,
      fix: { id: 'check.identitiesOnly.off.fix' }
    })
  }
  if (files.length !== 1) {
    return make(
      id,
      title,
      CheckStatus.Warn,
      { id: 'check.identitiesOnly.count.detail', values: { count: files.length } },
      { profileId: profile.id }
    )
  }
  return make(
    id,
    title,
    CheckStatus.Ok,
    { id: 'check.identitiesOnly.ok.detail', values: { file: files[0] ?? '' } },
    { profileId: profile.id }
  )
}

const checkHostLocked = async (host: string): Promise<Check> => {
  const result = await io().run('ssh', ['-o', 'ConnectTimeout=10', '-T', `git@${host}`], {
    timeoutMs: SSH_AUTH_CHECK_TIMEOUT_MS
  })
  const output = `${result.stdout}\n${result.stderr}`
  const id = `locked:${host}`
  const title: Msg = { id: 'check.hostLocked.title', values: { host } }

  if (/Permission denied/i.test(output)) {
    return make(id, title, CheckStatus.Ok, { id: 'check.hostLocked.ok.detail' })
  }
  if (result.timedOut || output.trim() === '') {
    return make(id, title, CheckStatus.Skip, { id: 'check.timeout.detail' })
  }

  const account = parseAccount(output)
  return make(
    id,
    title,
    CheckStatus.Fail,
    account
      ? { id: 'check.hostLocked.stillOffered.detail', values: { account } }
      : { id: 'check.hostLocked.unexpected.detail' },
    { fix: { id: 'check.hostLocked.fail.fix' } }
  )
}

// GitHub keeps authentication and signing keys in two separate lists; a key
// registered only for auth makes signed commits show as Unverified.
const checkKeyRegistered = async (
  manifest: Manifest,
  profile: Profile,
  account: string
): Promise<Check[]> => {
  const blob = await readPublicKeyBlob(findKey(manifest, profile.key)?.publicKeyFile)
  if (!blob || !profile.host.endsWith('github.com')) return []

  const user = account.replace(/^@/, '')
  const authKeys = await io().fetchText(`https://github.com/${user}.keys`)
  const signing = await io().fetchText(`https://api.github.com/users/${user}/ssh_signing_keys`)
  const signingOk = signing?.includes(blob) ?? false

  return [
    make(
      `auth-key:${profile.id}`,
      { id: 'check.authKey.title' },
      authKeys === undefined ? CheckStatus.Skip : authKeys.includes(blob) ? CheckStatus.Ok : CheckStatus.Fail,
      authKeys === undefined
        ? { id: 'check.authKey.unreachable.detail' }
        : authKeys.includes(blob)
          ? { id: 'check.authKey.listed.detail', values: { user } }
          : { id: 'check.authKey.notListed.detail' },
      { profileId: profile.id }
    ),
    make(
      `signing-key:${profile.id}`,
      { id: 'check.signingKey.title' },
      signing === undefined ? CheckStatus.Skip : signingOk ? CheckStatus.Ok : profile.signing ? CheckStatus.Fail : CheckStatus.Warn,
      signing === undefined
        ? { id: 'check.signingKey.unreachable.detail' }
        : signingOk
          ? { id: 'check.signingKey.listed.detail' }
          : { id: 'check.signingKey.notListed.detail' },
      {
        profileId: profile.id,
        ...(signingOk ? {} : { fix: { id: 'check.signingKey.fix' } })
      }
    )
  ]
}

const checkAgentServesKeys = async (manifest: Manifest): Promise<Check[]> => {
  const used = manifest.profiles
    .map((profile) => ({ profile, key: findKey(manifest, profile.key) }))
    .filter((pair) => pair.key?.source === KeySource.OnePassword)
  if (used.length === 0) return []

  const served = new Set((await listAgentKeys()).map((key) => key.blob))
  const vaults = enabledVaults(await readAgentToml())

  const checks: Check[] = []
  for (const { profile, key } of used) {
    const id = `agent-serves:${profile.id}`
    const title: Msg = { id: 'check.agentServes.title' }
    const blob = await readPublicKeyBlob(key?.publicKeyFile)

    if (!blob) {
      checks.push(
        make(
          id,
          title,
          CheckStatus.Fail,
          { id: 'check.agentServes.unreadable.detail', values: { file: key?.publicKeyFile ?? '' } },
          { profileId: profile.id, fix: { id: 'check.agentServes.unreadable.fix' } }
        )
      )
      continue
    }
    checks.push(
      served.has(blob)
        ? make(id, title, CheckStatus.Ok, { id: 'check.agentServes.ok.detail' }, { profileId: profile.id })
        : make(
            id,
            title,
            CheckStatus.Fail,
            {
              id: 'check.agentServes.notOffered.detail',
              values: { vaults: vaults.join(', ') || 'none' }
            },
            {
              profileId: profile.id,
              fix: key?.vault
                ? { id: 'check.agentServes.notOffered.fix.vault', values: { vault: key.vault } }
                : { id: 'check.agentServes.notOffered.fix.generic' }
            }
          )
    )
  }
  return checks
}

const checkFolderResolution = async (manifest: Manifest): Promise<Check[]> => {
  const towerAvailable = await io().exists(paths.towerGit)
  const checks: Check[] = []

  for (const profile of manifest.profiles) {
    const id = `resolve:${profile.id}`
    const title: Msg = { id: 'check.folderResolution.title' }

    // includeIf only applies inside a repository: a plain directory returns
    // nothing from git, which would otherwise look like a broken config.
    const dir = await findProbeRepo(manifest, profile)
    if (!dir) {
      checks.push(
        make(id, title, CheckStatus.Skip, { id: 'check.folderResolution.noRepo.detail' }, {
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
          CheckStatus.Fail,
          {
            id: 'check.folderResolution.mismatch.detail',
            values: { system, dir: contractHome(dir), email: profile.email }
          },
          { profileId: profile.id, fix: { id: 'check.folderResolution.mismatch.fix' } }
        )
      )
      continue
    }

    const tower = towerAvailable ? await gitEmailIn(paths.towerGit, dir) : system
    checks.push(
      tower === system
        ? make(
            id,
            title,
            CheckStatus.Ok,
            { id: 'check.folderResolution.ok.detail', values: { email: system, dir: contractHome(dir) } },
            { profileId: profile.id }
          )
        : make(
            id,
            title,
            CheckStatus.Fail,
            { id: 'check.folderResolution.towerMismatch.detail', values: { system, tower } },
            {
              profileId: profile.id,
              fix: { id: 'check.folderResolution.towerMismatch.fix' }
            }
          )
    )
  }

  return checks
}

const findProbeRepo = async (manifest: Manifest, profile: Profile): Promise<string | undefined> => {
  for (const folder of profile.folders) {
    for (const candidate of await findRepos(expandHome(folder), 3)) {
      if (resolveProfile(manifest, contractHome(candidate))?.id === profile.id) return candidate
    }
  }
  return undefined
}

const findRepos = async (root: string, maxDepth: number): Promise<string[]> => {
  let frontier = [root]

  for (let depth = 0; depth <= maxDepth && frontier.length > 0; depth += 1) {
    const found: string[] = []
    const next: string[] = []

    for (const dir of frontier) {
      if (await io().exists(joinPath(dir, '.git'))) {
        found.push(dir)
        continue
      }
      const [, dirEntries] = await tryit(() => io().readDir(dir))()
      for (const entry of dirEntries ?? []) {
        if (!entry.isDirectory || entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
        next.push(joinPath(dir, entry.name))
      }
    }

    if (found.length > 0) return found
    frontier = next
  }

  return []
}

const checkTowerProfiles = async (): Promise<Check> => {
  const id = 'tower:profiles'
  const title: Msg = { id: 'check.towerProfiles.title' }

  if (!(await io().exists(paths.towerProfiles))) {
    return make(id, title, CheckStatus.Skip, { id: 'check.towerProfiles.notInstalled.detail' })
  }

  const result = await io().run('plutil', ['-convert', 'json', '-o', '-', paths.towerProfiles], {
    timeoutMs: SSH_QUICK_CHECK_TIMEOUT_MS
  })
  if (result.code !== 0) return make(id, title, CheckStatus.Skip, { id: 'check.towerProfiles.unreadable.detail' })

  try {
    const profiles = JSON.parse(result.stdout) as { title?: string; email?: string }[]
    if (profiles.length === 0) return make(id, title, CheckStatus.Ok, { id: 'check.towerProfiles.none.detail' })
    return make(
      id,
      title,
      CheckStatus.Warn,
      {
        id: 'check.towerProfiles.list.detail',
        values: {
          count: profiles.length,
          list: profiles.map((p) => `${p.title ?? '?'} <${p.email ?? '?'}>`).join(', ')
        }
      },
      { fix: { id: 'check.towerProfiles.list.fix' } }
    )
  } catch {
    return make(id, title, CheckStatus.Skip, { id: 'check.towerProfiles.unexpectedFormat.detail' })
  }
}

const checkPrivateKeysOnDisk = async (): Promise<Check> => {
  const id = 'keys:on-disk'
  const title: Msg = { id: 'check.privateKeysOnDisk.title' }
  const privates = (await listDiskKeys()).filter((key) => key.isPrivate)

  if (privates.length === 0) return make(id, title, CheckStatus.Ok, { id: 'check.privateKeysOnDisk.clean.detail' })
  return make(
    id,
    title,
    CheckStatus.Warn,
    { id: 'check.privateKeysOnDisk.list.detail', values: { paths: privates.map((key) => key.path).join(', ') } },
    { fix: { id: 'check.privateKeysOnDisk.fix' } }
  )
}

const parseAccount = (output: string): string | undefined => {
  return (
    /Welcome to GitLab,\s*@?([^!]+)!/i.exec(output)?.[1]?.trim() ??
    /\bHi\s+([^!]+)!/i.exec(output)?.[1]?.trim()
  )
}

const gitEmailIn = async (gitBinary: string, dir: string): Promise<string> => {
  const result = await io().run(gitBinary, ['-C', dir, 'config', 'user.email'], { timeoutMs: SSH_QUICK_CHECK_TIMEOUT_MS })
  return result.stdout.trim()
}
