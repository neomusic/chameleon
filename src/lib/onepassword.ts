import { tryit } from 'radash'
import {
  ONE_PASSWORD_ACCOUNT_LIST_TIMEOUT_MS,
  ONE_PASSWORD_APPROVAL_TIMEOUT_MS,
  SSH_ADD_LIST_TIMEOUT_MS
} from '@config/timeouts'
import { LocalizedError } from '@shared/message'
import { SshKeyAlgorithm, type AgentKey, type CreatedKey, type DiskKey } from '@models/keys'
import { OnePasswordReason, type OnePasswordState } from '@models/onepassword'
import { io } from './io'
import { contractHome, expandHome, paths } from './paths'
import { extname, joinPath } from './pathutil'
import { fingerprintOf, readPublicKeyBlob } from './publicKey'

export const listAgentKeys = async (): Promise<AgentKey[]> => {
  const result = await io().run('ssh-add', ['-L'], {
    timeoutMs: SSH_ADD_LIST_TIMEOUT_MS,
    env: { SSH_AUTH_SOCK: expandHome(paths.onePasswordAgentSock) }
  })
  if (result.code !== 0) return []

  const keys: AgentKey[] = []
  for (const line of result.stdout.split('\n')) {
    const [type, blob, ...rest] = line.trim().split(/\s+/)
    if (!type || !blob) continue
    keys.push({
      type,
      blob,
      comment: rest.join(' ') || '(unnamed)',
      fingerprint: await fingerprintOf(blob)
    })
  }
  return keys
}

export const onePasswordState = async (): Promise<OnePasswordState> => {
  const accounts = await io().run('op', ['account', 'list', '--format=json'], {
    timeoutMs: ONE_PASSWORD_ACCOUNT_LIST_TIMEOUT_MS
  })

  if (accounts.code === null && /ENOENT|not found|No such file/i.test(accounts.stderr)) {
    return {
      available: false,
      reason: OnePasswordReason.NotInstalled,
      hint: { id: 'hint.onePassword.notInstalled' }
    }
  }
  if (accounts.timedOut) {
    return {
      available: false,
      reason: OnePasswordReason.Timeout,
      hint: { id: 'hint.onePassword.timeout' }
    }
  }

  const parsed = parseJson<{ email?: string; url?: string }[]>(accounts.stdout) ?? []
  const first = parsed[0]
  if (accounts.code !== 0 || !first) {
    return {
      available: false,
      reason: OnePasswordReason.NotConfigured,
      hint: { id: 'hint.onePassword.notConfigured' }
    }
  }

  return { available: true, account: first.email ?? first.url ?? 'connected' }
}

export const listVaults = async (): Promise<string[]> => {
  const result = await privileged(['vault', 'list', '--format=json'])
  return (parseJson<{ name: string }[]>(result) ?? []).map((vault) => vault.name)
}

export const createSshKey = async (options: {
  title: string
  vault: string
  type: SshKeyAlgorithm
}): Promise<CreatedKey> => {
  const stdout = await privileged([
    'item',
    'create',
    '--category',
    'SSH Key',
    '--title',
    options.title,
    '--vault',
    options.vault,
    `--ssh-generate-key=${options.type === SshKeyAlgorithm.Ed25519 ? 'ed25519' : 'rsa4096'}`,
    '--format',
    'json'
  ])

  const item = parseJson<{
    title?: string
    vault?: { name?: string }
    fields?: { id?: string; value?: string }[]
  }>(stdout)

  const publicKey = item?.fields?.find((field) => field.id === 'public_key')?.value
  if (!publicKey) {
    throw new LocalizedError(
      { id: 'error.onePassword.noPublicKeyField' },
      'the new item has no public key field'
    )
  }

  const [type, blob] = publicKey.trim().split(/\s+/)
  return {
    title: item?.title ?? options.title,
    vault: item?.vault?.name ?? options.vault,
    publicKey: `${type ?? ''} ${blob ?? ''}`.trim(),
    fingerprint: blob ? await fingerprintOf(blob) : ''
  }
}

export const writePublicKey = async (
  fileName: string,
  publicKey: string,
  comment: string
): Promise<string> => {
  const path = joinPath(paths.sshDir, fileName)
  await io().writeText(path, `${publicKey} ${comment}\n`, 0o644)
  return contractHome(path)
}

export const listDiskKeys = async (): Promise<DiskKey[]> => {
  const [, entries] = await tryit(() => io().readDir(paths.sshDir))()
  if (!entries) return []
  const names = entries.filter((entry) => !entry.isDirectory).map((entry) => entry.name)

  const found: DiskKey[] = []
  for (const name of names) {
    if (name === 'config' || name === 'allowed_signers') continue
    if (name.startsWith('known_hosts') || /\.bak(\.\d+)?$/.test(name)) continue

    const full = joinPath(paths.sshDir, name)

    if (extname(name) === '.pub') {
      const blob = await readPublicKeyBlob(full)
      found.push({
        path: contractHome(full),
        isPrivate: false,
        ...(blob ? { fingerprint: await fingerprintOf(blob) } : {})
      })
      continue
    }

    const head = await readHead(full)
    if (head.includes('PRIVATE KEY')) found.push({ path: contractHome(full), isPrivate: true })
  }

  return found
}

const privileged = async (args: string[]): Promise<string> => {
  const result = await io().run('op', args, { timeoutMs: ONE_PASSWORD_APPROVAL_TIMEOUT_MS })
  if (result.timedOut) {
    throw new LocalizedError(
      { id: 'error.onePassword.approvalTimeout' },
      '1Password did not answer — was the approval prompt left unanswered?'
    )
  }
  if (result.code !== 0) {
    const stderr = result.stderr.trim()
    throw stderr
      ? new LocalizedError({ id: 'error.raw', values: { message: stderr } }, stderr)
      : new LocalizedError(
          { id: 'error.onePassword.commandFailed', values: { command: args[0] ?? '' } },
          `op ${args[0] ?? ''} failed`
        )
  }
  return result.stdout
}

const parseJson = <T>(raw: string): T | undefined => {
  const [, parsed] = tryit(() => JSON.parse(raw) as unknown)()
  return parsed as T | undefined
}

const readHead = async (path: string): Promise<string> => {
  const [, text] = await tryit(() => io().readText(path))()
  return text?.slice(0, 64) ?? ''
}
