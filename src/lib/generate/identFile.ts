import { findKey } from '@shared/manifest'
import { KeySource, type Manifest, type Profile } from '@models/manifest'
import { contractHome, paths } from '../paths'

// The signer is derived, not asked: op-ssh-sign only signs with keys held in
// 1Password, so a key on disk falls back to ssh-keygen.
export const renderIdentFile = (manifest: Manifest, profile: Profile): string => {
  const key = findKey(manifest, profile.key)
  const signingKey =
    key?.source === KeySource.OnePassword ? key.publicKeyFile : (key?.privateKeyFile ?? key?.publicKeyFile)
  const signs = profile.signing && signingKey !== undefined

  const lines = [
    `# ${profile.id} — ${profile.folders.map(contractHome).join(', ')}`,
    '# Generated from ~/.config/chameleon/identities.json. Edit it there.'
  ]

  if (profile.note) lines.push('#', ...profile.note.split('\n').map((line) => `# ${line}`))

  if (!profile.email) {
    lines.push(
      '#',
      '# No commit email. This does not make git refuse to commit when a broader',
      `# rule supplies one — it produces commits authored "${profile.name} <>".`
    )
  }

  lines.push('', '[user]', `\tname = ${profile.name}`, `\temail = ${profile.email}`)
  if (signingKey) lines.push(`\tsigningkey = ${contractHome(signingKey)}`)

  if (signs) {
    lines.push('', '[gpg "ssh"]')
    lines.push(
      key?.source === KeySource.OnePassword
        ? `\tprogram = ${paths.onePasswordSigner}`
        : '\tprogram = ssh-keygen'
    )
  }

  lines.push('', '[commit]', `\tgpgsign = ${signs}`, '', '[tag]', `\tgpgsign = ${signs}`)

  if (profile.rewriteRemotes && profile.host) {
    lines.push(
      '',
      '# Canonical remotes resolve to the alias carrying the right key. https is',
      '# left alone: rewriting it would break npm/go/pip and anonymous fetches.',
      `[url "git@${profile.alias}:"]`,
      `\tinsteadOf = git@${profile.host}:`,
      `\tinsteadOf = ssh://git@${profile.host}/`
    )
  }

  return `${lines.join('\n')}\n`
}
