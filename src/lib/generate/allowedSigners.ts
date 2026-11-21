import { findKey, type Manifest } from '@shared/manifest'
import { readPublicKey } from '../publicKey'

/**
 * Keys trusted when verifying signatures. Without this a commit still gets
 * signed, but `git log --show-signature` reports an unknown signer.
 *
 * `namespaces="git"` keeps a key from being replayed outside git.
 */
export async function renderAllowedSigners(manifest: Manifest): Promise<string> {
  const lines = [
    '# Generated from ~/.config/chameleon/identities.json.',
    '# Keys accepted when verifying commit signatures.'
  ]

  for (const profile of manifest.profiles) {
    lines.push('', `# ${profile.id}`)

    if (!profile.signing) {
      lines.push('# signing disabled')
      continue
    }
    if (!profile.email) {
      lines.push('# no commit email to attribute a signature to')
      continue
    }

    const material = await readPublicKey(findKey(manifest, profile.key)?.publicKeyFile)
    if (!material) {
      lines.push('# public key not readable')
      continue
    }
    lines.push(`${profile.email} namespaces="git" ${material.type} ${material.blob}`)
  }

  return `${lines.join('\n')}\n`
}
