import { findKey, type Manifest, type Profile } from '@shared/manifest'
import { contractHome, paths } from '../paths'

/**
 * A whole ident-<id>.gitconfig. These files belong to the app and are
 * rewritten end to end.
 *
 * The signer is derived, not asked: op-ssh-sign can only sign with keys held
 * in 1Password, so a key on disk has to fall back to ssh-keygen. Getting it
 * wrong makes every commit in those folders fail.
 */
export function renderIdentFile(manifest: Manifest, profile: Profile): string {
  const key = findKey(manifest, profile.key)
  const signingKey =
    key?.source === '1password' ? key.publicKeyFile : (key?.privateKeyFile ?? key?.publicKeyFile)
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
      key?.source === '1password'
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
