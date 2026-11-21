import { findKey, type Manifest, type Profile } from '@shared/manifest'
import { contractHome, paths } from '../paths'

/**
 * One Host alias per profile, plus the lock on the canonical hosts.
 *
 * `IdentitiesOnly yes` is on every block and is the point of the design:
 * without it the agent offers every key in turn and the server accepts the
 * first valid one, so on a host with two accounts you land on the wrong one.
 */
export function renderSshConfig(manifest: Manifest): string {
  const blocks = manifest.profiles.map((profile) => renderHost(manifest, profile))
  const locked = renderLocked(manifest.lockedHosts)
  if (locked) blocks.push(locked)
  return blocks.join('\n\n')
}

function renderHost(manifest: Manifest, profile: Profile): string {
  const key = findKey(manifest, profile.key)
  const lines = [
    `# ${profile.id} — ${profile.email || 'no commit email'}`,
    `# ${profile.folders.map(contractHome).join(', ')}`
  ]

  lines.push(`Host ${profile.alias}`)
  if (profile.host) lines.push(`    HostName ${profile.host}`)
  else lines.push('    # HostName not set yet')
  lines.push('    User git')

  if (!key) {
    lines.push('    IdentityFile none', '    IdentitiesOnly yes')
    return lines.join('\n')
  }

  if (key.source === '1password') {
    // IdentityFile points at the public half; the agent supplies the private one.
    lines.push(`    IdentityFile ${contractHome(key.publicKeyFile)}`)
    lines.push('    IdentitiesOnly yes')
    lines.push(`    IdentityAgent "${contractHome(paths.onePasswordAgentSock)}"`)
  } else {
    lines.push(`    IdentityFile ${contractHome(key.privateKeyFile ?? key.publicKeyFile)}`)
    lines.push('    IdentitiesOnly yes')
    lines.push('    IdentityAgent none')
  }

  return lines.join('\n')
}

function renderLocked(hosts: string[]): string {
  if (hosts.length === 0) return ''
  return [
    '# A canonical URL that does not go through an alias above must fail with',
    '# "Permission denied" rather than fall back to whatever key is around.',
    `Host ${hosts.join(' ')}`,
    '    IdentitiesOnly yes',
    '    IdentityFile none'
  ].join('\n')
}
